import { resolvePeriod, type ReportPeriod } from "@/core/calc/report-period";

/** Report filters from URL search params (bookmarkable). Unknown or malformed values are ignored. */
export type SearchParams = Record<string, string | string[] | undefined>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const id = (v: string | string[] | undefined) => { const s = one(v); return s && UUID.test(s) ? s : null; };

export interface FeedFilters {
  period: ReportPeriod;
  speciesId: string | null;
  groupId: string | null;
  compare: boolean;
  showPlanned: boolean;
}

export function parseFeedFilters(sp: SearchParams, today: Date): FeedFilters {
  return {
    period: resolvePeriod({ period: one(sp.period), from: one(sp.from), to: one(sp.to) }, today),
    speciesId: id(sp.species),
    groupId: id(sp.batch),
    compare: one(sp.compare) === "1",
    showPlanned: one(sp.planned) === "1",
  };
}

/** Query string for the same filters (for export links). */
export function feedFilterQuery(f: FeedFilters, extra: Record<string, string> = {}): string {
  const q = new URLSearchParams();
  q.set("period", f.period.preset);
  if (f.period.preset === "custom") {
    q.set("from", f.period.from.toISOString().slice(0, 10));
    q.set("to", f.period.to.toISOString().slice(0, 10));
  }
  if (f.speciesId) q.set("species", f.speciesId);
  if (f.groupId) q.set("batch", f.groupId);
  if (f.compare) q.set("compare", "1");
  if (f.showPlanned) q.set("planned", "1");
  for (const [k, v] of Object.entries(extra)) q.set(k, v);
  return q.toString();
}
