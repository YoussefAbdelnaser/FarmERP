"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { z } from "zod";
import { prisma, withTransaction } from "@/core/db";
import { hashPassword, passwordProblems, verifyPassword } from "@/core/auth/password";
import { createSession, destroySession } from "@/core/auth/session";
import { clearFailures, isLocked, recordFailure } from "@/core/auth/rate-limit";
import { writeAudit } from "@/core/audit";
import { parseDate } from "@/core/dates";
import { feddanQiratToM2 } from "@/core/units";
import { money } from "@/core/money";
import { seedReferenceData } from "@/core/setup/reference-data";

export type FormState = { error?: string; fieldErrors?: Record<string, string> } | undefined;

const LoginSchema = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1) });

export async function login(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = LoginSchema.safeParse({ email: form.get("email"), password: form.get("password") });
  if (!parsed.success) return { error: "invalid" };
  const { email, password } = parsed.data;
  if (isLocked(email)) return { error: "locked" };

  const user = await prisma.user.findUnique({ where: { email } });
  const ok = !!user && user.isActive && !user.deletedAt && (await verifyPassword(user.passwordHash, password));
  const ip = (await headers()).get("x-forwarded-for") ?? null;
  if (!ok) {
    recordFailure(email);
    await prisma.auditLog.create({ data: { action: "login_failed", entityType: "User", entityId: user?.id ?? null, ip, after: { email } } });
    return { error: "invalid" };
  }
  clearFailures(email);
  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } }),
    prisma.auditLog.create({ data: { userId: user.id, action: "login", entityType: "User", entityId: user.id, ip } }),
  ]);
  await createSession(user.id);
  redirect("/");
}

export async function logout(): Promise<void> {
  await destroySession();
  redirect("/login");
}

const SetupSchema = z.object({
  farmName: z.string().trim().min(2).max(120),
  location: z.string().trim().max(200).optional(),
  totalAreaFeddan: z.coerce.number().positive().max(100000).optional(),
  recordsStart: z.string().refine((s) => parseDate(s) !== null, "date"),
  ownerName: z.string().trim().min(2).max(120),
  ownerEmail: z.string().trim().toLowerCase().email(),
  password: z.string().refine((p) => passwordProblems(p).length === 0, "weak"),
});

/** First-run setup: creates the owner account, the farm profile and reference data. Only works once. */
export async function completeSetup(_prev: FormState, form: FormData): Promise<FormState> {
  if ((await prisma.user.count()) > 0) return { error: "alreadyDone" };
  const raw = Object.fromEntries(["farmName", "location", "totalAreaFeddan", "recordsStart", "ownerName", "ownerEmail", "password"]
    .map((k) => [k, (form.get(k) as string | null) || undefined]));
  const parsed = SetupSchema.safeParse(raw);
  if (!parsed.success) {
    return { fieldErrors: Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])) };
  }
  const v = parsed.data;
  const passwordHash = await hashPassword(v.password);

  const user = await withTransaction(async (tx) => {
    if ((await tx.user.count()) > 0) throw new Error("Setup already completed");
    await seedReferenceData(tx);
    await tx.farm.create({
      data: {
        name: v.farmName, location: v.location ?? null,
        totalAreaM2: v.totalAreaFeddan ? money(feddanQiratToM2(v.totalAreaFeddan)) : null,
        recordsStartDate: parseDate(v.recordsStart)!,
      },
    });
    const owner = await tx.role.findUniqueOrThrow({ where: { key: "owner" } });
    const created = await tx.user.create({
      data: { email: v.ownerEmail, name: v.ownerName, passwordHash, roles: { create: { roleId: owner.id } } },
    });
    await writeAudit(tx, { userId: created.id, action: "setup", entityType: "Farm", after: { farmName: v.farmName } });
    return created;
  });
  await createSession(user.id);
  redirect("/");
}
