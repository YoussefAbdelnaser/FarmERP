import type { Tx } from "../db";
import { DEFAULT_CHART, DEFAULT_EXPENSE_CATEGORIES, DEFAULT_INVENTORY_CATEGORIES, DEFAULT_SPECIES } from "../ledger/chart";
import { DEFAULT_ROLES, PERMISSIONS } from "../auth/permissions";

/**
 * Seeds reference data only (chart of accounts, categories, species, roles, one storage
 * location, the four money accounts). Never creates operational records. Safe to re-run.
 */
export async function seedReferenceData(tx: Tx): Promise<void> {
  // Chart of accounts (parents first: the list is ordered).
  const idByCode = new Map<string, string>();
  for (const a of DEFAULT_CHART) {
    const row = await tx.account.upsert({
      where: { code: a.code },
      create: {
        code: a.code, name: a.name, nameAr: a.nameAr, type: a.type,
        isPostable: !a.header, systemKey: a.systemKey ?? null,
        parentId: a.parent ? idByCode.get(a.parent) : null,
      },
      update: {},
    });
    idByCode.set(a.code, row.id);
  }
  const accounts = await tx.account.findMany({ where: { systemKey: { not: null } }, select: { id: true, systemKey: true } });
  const byKey = new Map(accounts.map((a) => [a.systemKey!, a.id]));
  const acc = (key: string) => {
    const id = byKey.get(key);
    if (!id) throw new Error(`Missing system account ${key}`);
    return id;
  };

  for (const c of DEFAULT_EXPENSE_CATEGORIES) {
    await tx.expenseCategory.upsert({
      where: { key: c.key },
      create: { key: c.key, name: c.name, nameAr: c.nameAr, accountId: acc(c.account), isSystem: true },
      update: {},
    });
  }

  for (const c of DEFAULT_INVENTORY_CATEGORIES) {
    await tx.inventoryCategory.upsert({
      where: { key: c.key },
      create: {
        key: c.key, name: c.name, nameAr: c.nameAr,
        inventoryAccountId: acc(c.account),
        consumptionAccountId: c.consumption ? acc(c.consumption) : null,
        isFeed: !!c.isFeed, isMedicine: !!c.isMedicine,
      },
      update: {},
    });
  }

  for (const s of DEFAULT_SPECIES) {
    await tx.species.upsert({ where: { key: s.key }, create: s, update: {} });
  }

  for (const [key, description] of Object.entries(PERMISSIONS)) {
    await tx.permission.upsert({
      where: { key },
      create: { key, description, module: key.split(".")[0] },
      update: { description },
    });
  }
  const perms = await tx.permission.findMany();
  const permId = new Map(perms.map((p) => [p.key, p.id]));
  for (const r of DEFAULT_ROLES) {
    const role = await tx.role.upsert({
      where: { key: r.key },
      create: { key: r.key, name: r.name, description: r.description, isSystem: true },
      update: {},
    });
    await tx.rolePermission.createMany({
      data: r.permissions.map((p) => ({ roleId: role.id, permissionId: permId.get(p)! })),
      skipDuplicates: true,
    });
  }

  const hasLocation = await tx.storageLocation.count();
  if (hasLocation === 0) {
    await tx.storageLocation.create({ data: { code: "MAIN", name: "Main store", isDefault: true } });
  }

  const cashAccounts: { key: string; name: string; kind: "CASH" | "BANK" | "INSTAPAY" | "MOBILE_WALLET" }[] = [
    { key: "CASH_BOX", name: "Cash box", kind: "CASH" },
    { key: "BANK", name: "Bank account", kind: "BANK" },
    { key: "INSTAPAY", name: "InstaPay", kind: "INSTAPAY" },
    { key: "VODAFONE_CASH", name: "Vodafone Cash", kind: "MOBILE_WALLET" },
  ];
  for (const c of cashAccounts) {
    const accountId = acc(c.key);
    const existing = await tx.cashAccount.findUnique({ where: { accountId } });
    if (!existing) await tx.cashAccount.create({ data: { name: c.name, kind: c.kind, accountId } });
  }

  const rules = ["low_stock", "expiry", "vaccination_due", "weight_overdue", "supplier_payment_due",
    "customer_payment_overdue", "feeding_phase_change", "feed_depletion", "sale_target", "inventory_discrepancy"];
  for (const type of rules) {
    await tx.notificationRule.upsert({ where: { type }, create: { type }, update: {} });
  }
}
