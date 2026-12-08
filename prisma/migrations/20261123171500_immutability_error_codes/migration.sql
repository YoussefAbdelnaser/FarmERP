-- Raise immutability violations as plain exceptions (SQLSTATE P0001) so the
-- application receives the readable message instead of a generic foreign-key error.
CREATE OR REPLACE FUNCTION forbid_journal_line_change() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Journal lines are immutable; post a reversal instead';
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION guard_journal_entry_change() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Journal entries are immutable and cannot be deleted; post a reversal instead';
  END IF;
  IF NEW."entryDate" <> OLD."entryDate" OR NEW."sourceType" <> OLD."sourceType"
     OR NEW."sourceId" IS DISTINCT FROM OLD."sourceId" OR NEW."number" <> OLD."number"
     OR NOT (NEW."status" = OLD."status" OR (OLD."status" = 'POSTED' AND NEW."status" = 'REVERSED')) THEN
    RAISE EXCEPTION 'Posted journal entries are immutable';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION forbid_inventory_line_change() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Inventory transaction lines are immutable; post a reversal instead';
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION forbid_audit_change() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Audit log is append-only';
END;
$$ LANGUAGE plpgsql;
