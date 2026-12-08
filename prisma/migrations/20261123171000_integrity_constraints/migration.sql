-- Integrity rules that Prisma's schema language cannot express.
-- See docs/business-rules.md.

-- Journal lines: amounts are non-negative and exactly one side is used.
ALTER TABLE "journal_lines"
  ADD CONSTRAINT "journal_lines_amounts_chk"
  CHECK ("debit" >= 0 AND "credit" >= 0 AND (("debit" > 0) <> ("credit" > 0)));

-- Every journal entry must balance (debits = credits) and have at least two lines.
-- Deferred to commit so lines can be inserted one by one inside a transaction.
CREATE OR REPLACE FUNCTION check_journal_entry_balanced() RETURNS trigger AS $$
DECLARE
  v_entry uuid;
  v_debit numeric;
  v_credit numeric;
  v_count int;
BEGIN
  v_entry := COALESCE(NEW."entryId", OLD."entryId");
  SELECT COALESCE(SUM("debit"),0), COALESCE(SUM("credit"),0), COUNT(*)
    INTO v_debit, v_credit, v_count
    FROM "journal_lines" WHERE "entryId" = v_entry;
  IF v_count < 2 OR v_debit <> v_credit THEN
    RAISE EXCEPTION 'Journal entry % is not balanced (debit %, credit %, lines %)', v_entry, v_debit, v_credit, v_count
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE CONSTRAINT TRIGGER "journal_entry_balanced"
  AFTER INSERT OR UPDATE ON "journal_lines"
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION check_journal_entry_balanced();

-- Posted ledger history is immutable: lines can never be updated or deleted,
-- entries can only change status from POSTED to REVERSED.
CREATE OR REPLACE FUNCTION forbid_journal_line_change() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Journal lines are immutable; post a reversal instead' USING ERRCODE = 'restrict_violation';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "journal_lines_immutable"
  BEFORE UPDATE OR DELETE ON "journal_lines"
  FOR EACH ROW EXECUTE FUNCTION forbid_journal_line_change();

CREATE OR REPLACE FUNCTION guard_journal_entry_change() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Journal entries cannot be deleted; post a reversal instead' USING ERRCODE = 'restrict_violation';
  END IF;
  IF NEW."entryDate" <> OLD."entryDate" OR NEW."sourceType" <> OLD."sourceType"
     OR NEW."sourceId" IS DISTINCT FROM OLD."sourceId" OR NEW."number" <> OLD."number"
     OR NOT (NEW."status" = OLD."status" OR (OLD."status" = 'POSTED' AND NEW."status" = 'REVERSED')) THEN
    RAISE EXCEPTION 'Posted journal entries cannot be modified' USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "journal_entries_guard"
  BEFORE UPDATE OR DELETE ON "journal_entries"
  FOR EACH ROW EXECUTE FUNCTION guard_journal_entry_change();

-- Inventory movement history is immutable as well.
CREATE OR REPLACE FUNCTION forbid_inventory_line_change() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Inventory transaction lines are immutable; post a reversal instead' USING ERRCODE = 'restrict_violation';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "inventory_lines_immutable"
  BEFORE UPDATE OR DELETE ON "inventory_transaction_lines"
  FOR EACH ROW EXECUTE FUNCTION forbid_inventory_line_change();

ALTER TABLE "inventory_transaction_lines"
  ADD CONSTRAINT "inventory_lines_qty_nonzero_chk" CHECK ("quantity" <> 0),
  ADD CONSTRAINT "inventory_lines_unit_cost_chk" CHECK ("unitCost" >= 0);

-- Audit log is append-only.
CREATE OR REPLACE FUNCTION forbid_audit_change() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Audit log is append-only' USING ERRCODE = 'restrict_violation';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "audit_logs_append_only"
  BEFORE UPDATE OR DELETE ON "audit_logs"
  FOR EACH ROW EXECUTE FUNCTION forbid_audit_change();

-- Sanity checks on quantities and amounts.
ALTER TABLE "animal_weights" ADD CONSTRAINT "animal_weights_positive_chk" CHECK ("weightKg" > 0);
ALTER TABLE "payments" ADD CONSTRAINT "payments_amount_positive_chk" CHECK ("amount" > 0);
ALTER TABLE "payment_allocations" ADD CONSTRAINT "payment_allocations_positive_chk" CHECK ("amount" > 0);
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_amount_positive_chk" CHECK ("amount" > 0);
ALTER TABLE "purchase_lines" ADD CONSTRAINT "purchase_lines_qty_positive_chk" CHECK ("quantity" > 0 AND "unitPrice" >= 0);
ALTER TABLE "sale_lines" ADD CONSTRAINT "sale_lines_qty_positive_chk" CHECK ("quantity" > 0);
ALTER TABLE "feeding_run_lines" ADD CONSTRAINT "feeding_run_lines_qty_chk" CHECK ("plannedQty" >= 0 AND "actualQty" >= 0);
ALTER TABLE "labor_allocation_rules" ADD CONSTRAINT "labor_rules_percent_chk" CHECK ("percent" > 0 AND "percent" <= 100);
ALTER TABLE "fiscal_periods" ADD CONSTRAINT "fiscal_periods_month_chk" CHECK ("month" BETWEEN 1 AND 12);

-- An ear tag is unique among animals that have not been soft-deleted, per species.
CREATE UNIQUE INDEX "animals_tag_species_live_key" ON "animals" ("speciesId", "tag") WHERE "deletedAt" IS NULL;

-- Only one open group membership per animal.
CREATE UNIQUE INDEX "animal_memberships_one_open_key" ON "animal_group_memberships" ("animalId") WHERE "toDate" IS NULL;

-- Payment party consistency.
ALTER TABLE "payments" ADD CONSTRAINT "payments_party_chk" CHECK (
  ("partyType" = 'SUPPLIER' AND "supplierId" IS NOT NULL) OR
  ("partyType" = 'CUSTOMER' AND "customerId" IS NOT NULL) OR
  ("partyType" = 'EMPLOYEE' AND "employeeId" IS NOT NULL) OR
  ("partyType" IN ('OWNER','OTHER'))
);
