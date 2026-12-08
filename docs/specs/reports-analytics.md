# Spec: Reports & Analytics section (first report: feed by batch and species)

Status: **agreed with the owner 08/12/2026**, except where marked *Confirm*. Based on the code as of 25/11/2026
(Phase 3 + owner's edits); re-check the files named here before starting.

## 1. Owner's request, in their words

- "It's about time we built" the Reports & Analytics section (`/reports`, currently a "Phase 5" placeholder).
- Feed types are tracked but don't appear in reports. "Every category I add has full info about their feed plan
  throughout the month."
- Answers (08/12/2026): show **both** each batch (group) **and** each species, all in the report; the
  information runs **day by day** through the month, because animals are fed daily; export to **Excel**
  (the owner handles PDF themselves, so a clean print layout is enough).

## 2. Delivery order

1. **Report framework** (section 3) + **Feed report** (section 4). This is the first deliverable. Ship it, then stop
   and show the owner.
2. Then the other reports in section 5, one at a time, in the order the owner picks.

## 3. Report framework (applies to every report)

- `/reports` becomes a reports centre: a list of report cards grouped by Livestock, Feed & inventory, Money.
  Each report has its own route `/reports/<key>`.
- **Filters in the URL** (search params) so a view can be bookmarked: date range (presets: this month, last
  month, this year, custom; default = current calendar month), species, batch (group), and others per report.
- **Period comparison** where it makes sense: "compare with previous period" adds a column with the change.
- **Excel export** (`.xlsx`) of exactly what is on screen, one sheet per table, with a header block (farm name,
  report name, filters, generated date). Numbers stored as numbers (not text) with proper formats; money in EGP 2 dp,
  kg 3 dp. Arabic locale: sheet set right-to-left and Arabic headers. Use a maintained library (e.g. exceljs);
  check its current version and advisories before adding it. Generate on the server in a route handler that
  re-checks permissions.
- **CSV export** of each table (cheap to add alongside Excel).
- **Print layout:** A4 landscape print stylesheet (hide sidebar and filters, repeat table headers, page breaks
  between batches) so the owner can "Print → Save as PDF".
- Money hidden as "•••" (and left out of exports) without `finance.view_amounts`; page needs `reports.view`.
- Official figures use VERIFIED data only, like the rest of the app; show a note when unverified data exists in the
  period.
- Values are labelled Actual / Estimated / Projected as elsewhere.
- Query code in `src/modules/reports/<key>.ts` (server-only), pure aggregation in `src/core/calc` with unit tests.

## 4. Report 1: Feed by batch and species (`/reports/feed`)

### 4.1 What exists today (the gap)

| Table | Holds |
| --- | --- |
| `feeding_plans` → `feeding_plan_phases` → `feeding_plan_phase_items` | Plan per group: phases with dates, kg per head per day per ingredient, feedings per day |
| `feeding_runs` | One per group, date and session: `headCount`, `phaseId` |
| `feeding_run_lines` | Per ingredient: `plannedQty`, `actualQty` (kg, whole group that day), `unitCost` (EGP/kg), `totalCost` |
| `inventory_transaction_lines` | Stock movements: type FEEDING (from runs) or CONSUMPTION ("Issue stock", with the group's `costCenterId`), in the item's own unit |
| `journal_lines` | Feeding posts one debit to `LIVESTOCK` per run, **with no ingredient split** |

Feed types are only visible today as text in the last-30 "Recent feeding" list on `/feed`. `/livestock` shows one
total cost per group; `/livestock/groups` shows no feed; the animal page shows one "operating cost" lump;
there is no group detail page. All the data needed is already stored; **no schema change should be needed**
(if one seems needed, stop and ask).

Code to read: `src/modules/feed/service.ts` (`plannedFeeding`, `postFeedingRun`, `backfillFeedingByPlan`,
`headCountOn`), `src/modules/feed/queries.ts`, `src/modules/livestock/costs.ts`, `src/modules/livestock/queries.ts`,
`src/modules/inventory/service.ts` (`issueStock`), `src/core/units.ts` (`kgPerUnit`).

### 4.2 Filters

Month (default current) or custom date range; species (all / Buffalo / Cattle / ...); batch (all or one).

### 4.3 Layout

**A. Farm summary** (top): total feed kg and cost for the period, per ingredient, with species subtotals.

**B. One section per species**, containing its batches, then a species subtotal block with the same columns.

**C. For each batch:**

1. **Plan in force:** each phase overlapping the period with its dates, feedings per day, kg/head/day per
   ingredient. A phase change mid-month shows as two rows with dates.
2. **Per ingredient summary** (one row per feed type + total): planned kg, actual kg, variance kg and %, actual
   kg/head/day (actual ÷ head-days), average cost EGP/kg, total cost EGP, share of the batch's feed cost %.
3. **Daily grid** (every day of the period): date, head count, one column per ingredient (actual kg; planned kg
   on hover or in a toggle), day cost. Days with no feeding recorded are shown as "Not recorded", which is
   different from 0 kg. Days that differ from plan are highlighted. Sessions on the same day are summed.
4. **Period totals:** head-days, days recorded / days in period, total kg, total cost, feed cost per head per day;
   if the batch has weigh-ins at both ends of the period (the farm weighs on the 1st), kg gained, feed cost per kg
   gained, and kg of feed per kg gained.
5. **Other costs charged to the batch in the period** (vet, expenses, stock issues; see 4.4), then a reconciliation
   line: feed from daily feeding + other capitalised costs + transfers in − transfers out = the batch's
   `LIVESTOCK` movement on its cost centre for the period. **Decided 08/12/2026:** full roll-forward, i.e. cost at
   start of period + animals bought + feed + other + transfers in − transfers out − cost released on sales and deaths
   = cost at end of period per the ledger (purchases and sales also move the batch's livestock cost).

**D. Excel:** sheet "Summary" (A + species subtotals), one sheet per batch (C1 to C5), sheet "Daily" with all
batches in long format (date, species, batch, ingredient, planned kg, actual kg, cost) for pivoting.

### 4.4 Feed that does not come through daily feeding

Owner confirmed 08/12/2026: **all feed is recorded through the feeding plan and Daily feeding**, and animals eat
everything they are given (no leftovers carried to the next day). So the report's feed figures come from feeding
runs only. Do not build a separate "Other feed" section. Keep only the reconciliation in 4.3 C5 as a safety net:
if any stock issue or expense was ever charged to the batch, it shows there as an "other capitalised cost" line so the
batch still balances to the ledger.

### 4.5 Rules

- Quantities from `feeding_run_lines` (kg). Stock issues are in the item's unit: convert with `kgPerUnit`.
- Never derive feed types from journal lines.
- Head-days: sum of `headCount` on recorded days; for unrecorded days use memberships as `headCountOn` does.
- Transfers between batches (`ANIMAL_TRANSFER`) move cost that is not split by ingredient: show as their own lines.
- Batches that ended or sold out in the period still appear for the days they had animals.
- Decimal maths only (`d()` from `src/core/money.ts`).

### 4.6 Also

- New **batch detail page** `/livestock/groups/[id]` with the same feed section for the current month, linking to
  the full report. Link batch codes in `/livestock` and `/livestock/groups` to it.
- Animal page: split "operating cost" into feed (by ingredient) and other, using the equal share per head per
  day rule from `allocatedGroupCosts`.

### 4.7 Acceptance

- For any batch and period, per-ingredient actual kg and cost = sum of its `feeding_run_lines`.
- Reconciliation line in 4.3 C5 balances to the ledger to the piastre.
- Species and farm totals = sum of their batches.
- A mid-month phase change, a transfer, a day with no feeding, and a batch that sold out mid-month all display
  correctly (cover with an integration test).
- Excel opens in Excel with numbers as numbers, RTL in Arabic; print preview fits A4 landscape.
- Works in Arabic (RTL); money hidden without `finance.view_amounts`.
- typecheck, lint, unit and integration tests pass.

## 5. Next reports (from the owner's original brief), each its own small spec later

| Report | Main data | Ready? |
| --- | --- | --- |
| Batch profitability and ROI (with scenario: sell at X EGP/kg, keep N more days) | `costs.ts`, weights, market prices, `Scenario` table | Yes |
| Livestock weight development / individual animal performance | `animal_weights`, ADG calc | Yes |
| Profit and loss (monthly, yearly, compare periods) | ledger balances by account type | Yes |
| Cash flow | money accounts' journal lines | Yes |
| Monthly expenses / revenue vs expenses / expense breakdown | ledger + expense categories | Yes |
| Inventory valuation (now and over time) | stock balances, movement lines | Yes |
| Outstanding payments, supplier and customer history/balances | purchases, sales, payments, allocations | Yes |
| Agricultural plot profitability | land/crop module | After Phase 4 land |
| Labour cost allocation | payroll | After Phase 4 payroll |

*Confirm with owner:* order of these after the feed report.
