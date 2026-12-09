# Business rules

These rules are enforced in code (`src/core`) and, where marked **DB**, again by the database itself.

## Money and units

- Money is EGP with 2 decimals; unit costs and prices 4 decimals; quantities and weights 3 decimals (kg).
  All arithmetic uses exact decimals (`decimal.js`), never floating point. Rounding is half-up.
- Areas are stored in m². 1 feddan = 24 qirat = 4,200.833 m². Weights in kg; 1 ton = 1,000 kg.
- Dates are calendar dates in Africa/Cairo, shown as DD/MM/YYYY. Numbers use Latin digits in both languages.

## Double-entry ledger

- Every business event posts one journal entry whose debits equal credits. **DB:** a deferred trigger rejects
  any unbalanced entry at commit; a check constraint forbids negative or two-sided lines.
- Users never type journal entries for normal work; purchases, feeding, sales, payments etc. post them.
- Every entry stores `sourceType` + `sourceId`, so each pound traces back to the document that caused it.
- Posted entries are immutable. **DB:** journal lines cannot be updated or deleted; an entry can only change
  from POSTED to REVERSED. Corrections are made by posting a reversal (mirror image) and a new entry.
- Closed months reject postings (`fiscal_periods.closedAt`).
- Historical or imported data can be posted as UNVERIFIED. Unverified entries are excluded from dashboards
  and official reports until approved (`data.verify` permission).

## What is an expense, and when

| Event | Debit | Credit |
| --- | --- | --- |
| Buy feed or supplies | Inventory (by category) | Payable or cash |
| Pay a supplier | Payable | Cash / bank / InstaPay / Vodafone Cash |
| Feed a livestock group | Livestock asset, tagged with the group's cost centre | Feed inventory at weighted-average cost |
| Buy livestock | Livestock asset (new group's cost centre) | Payable or cash |
| Vet services and medicines for a group | Livestock asset (group cost centre) | Cash / payable / medicine inventory |
| Sell animals | Receivable or cash; Cost of livestock sold | Livestock sales; Livestock asset (accumulated cost of those animals) |
| Land rent invoiced to the tenant | Receivable (tenant) | Land rent income |
| General running costs (electricity, admin) | Expense category | Cash or payable |

- **Decision (23/11/2026):** feed, vet and other direct costs of fattening animals are *capitalised* into the
  batch (livestock asset) and become an expense (cost of livestock sold) only when the animals are sold.
  Monthly feed spending is still reported as operational information.
- Buying feed or livestock is never an expense on its own, so nothing is counted twice.

## Inventory valuation: weighted average cost

- Receipt: new average = (old value + receipt value) ÷ (old qty + receipt qty). Transport and other purchase
  costs are added to the receipt value (landed cost), split across lines by value.
- Issue: cost = qty × current average; the average does not change. Issuing the last unit takes the exact
  remaining value, so no rounding residue is left.
- The cost is frozen on each movement line, so later price changes never rewrite history.
- **Negative stock is blocked.** Only a user with `stock.override_negative` can proceed, with a written reason;
  the override is written to the audit log. A later receipt into negative stock is valued at the receipt cost
  and the difference is posted to *Inventory losses and adjustments*.
- **DB:** inventory movement lines cannot be updated or deleted.

## Livestock

- Each animal keeps its full history (weights, groups, treatments, status changes) after sale or death.
- Group membership has from/to dates; transfers close one membership and open another. **DB:** only one open
  membership per animal; ear tags are unique per species among non-deleted animals.
- ADG = (current weight − previous weight) ÷ days between the two weigh-ins.
- Weights record their method (scale or estimate); the farm weighs by scale on arrival and on the 1st of each month.
- Animals can be priced per head, per kg of arrival live weight (price = weight × price/kg, e.g. buffalo at
  185 EGP/kg), or as one lot price. A lot bought for one total price is split equally per head unless individual prices are entered
  (cattle: 9 head at 42,000 EGP each, 378,000 EGP). All animals arrived after records start (01/10/2026),
  so they are entered as purchases, not opening balances.
- Market value per kg is entered manually per species (word of mouth) and is always labelled *Estimated*.
- Profitability: total investment = purchase cost + accumulated costs; net profit = revenue − all attributable
  costs; ROI = net profit ÷ total investment × 100; break-even price/kg = total attributable costs ÷ expected
  selling weight. Scenario results are labelled *Projected* and never posted.
- **Cost per animal (Phase 2)** is derived, never stored: purchase price + every group cost posted to the
  livestock account (feeding, stock issued to the group, later vet and labour) split equally among the animals
  present in the group on that cost's date. Transfers move an animal's accumulated cost (as of the day before)
  from the old group's cost centre to the new one with an `ANIMAL_TRANSFER` journal entry, so group totals
  always equal the sum of their animals.
- Purchases of animals and stock are recorded through one purchase service (pulled forward from Phase 3):
  Dr livestock / inventory, Cr accounts payable; transport and discount are spread over lines by value
  (landed cost). Purchases entered from paper can be marked *historical*: they stay out of official figures
  until verified on the Purchasing page.

## Feeding (Phase 2)

- A group has one active phased plan (kg per head per day per ingredient). Phases cannot overlap; only the last
  may be open-ended. Editing a plan never changes recorded feeding.
- A feeding run (group, date, session) stores planned and actual quantities, deducts actual stock at weighted
  average cost and capitalises the cost into the group. One run per group, date and session; no future dates;
  stock may not go negative unless a permitted user gives a logged reason.
- "Fill past days" records days fed exactly as planned (actual = planned) and skips days already recorded.
- Days of stock left = quantity on hand ÷ average daily use over the last 30 days.

## Sales, payments and money (Phase 3)

- **Sale of animals:** priced per kg of sale weight or per head. Each sold animal's cost so far (purchase price
  plus its equal daily share of the group's feed, vet and other capitalised costs, up to the day before the sale)
  is released: Dr Cost of animals sold / Cr Livestock at the group's cost centre. The animal becomes SOLD, leaves
  its group and cannot be sold again. Animals from unverified purchases must be verified before they can be sold.
- **Sale of stock items** (e.g. silage) leaves the store at weighted average cost (Dr Cost of goods sold / Cr stock).
  Crops not kept in stock are income only. A discount is spread across the lines by value.
- **Payments** in or out use cash, bank, InstaPay or Vodafone Cash. A payment can be matched to one or more open
  invoices; it may not exceed what is still owed on each. Any unmatched part stays on the customer's or supplier's
  balance. Paying a purchase that is still awaiting verification stays unverified with it until it is verified.
- **Expenses** (land or machinery rent, fuel, utilities...) go to their expense account, or, when a livestock group is
  chosen, into that group's cost (capitalised, released when the animals are sold). Paid now or owed to a supplier.
- **Money moves:** opening balances (against opening equity), transfers between money accounts, owner capital
  and owner drawings.
- **Land leases:** a lease records the tenant, feddans, yearly rent and dates. Billing rent creates a sale to the
  tenant as land rent income (2,000,000 EGP a year for the 110 rented-out feddans), optionally with the receipt.

## Reports (Phase 5, from 08/12/2026)

- Every report has its own page under `/reports/<key>` and needs `reports.view`. Filters (period, species, batch...)
  are kept in the URL. Periods: this month (default), last month, this year or a custom range of up to 400 days.
  Figures run to today; days after today are not shown.
- **Comparison with the previous period** is like for like: a finished month is compared with the whole month before;
  a month still in progress with the same days of the month before; a year with the same dates a year earlier; a custom
  range of whole months with the same number of months before it; any other custom range with the same number of
  days just before it.
- Ledger figures in reports use VERIFIED entries only; when unverified entries exist in the period a note says how many.
- Without `finance.view_amounts`, money is shown as "•••" on screen and money columns are left out of Excel and CSV
  files completely. Exports are checked for permission again on the server.
- Excel files store numbers as numbers (money 2 dp, kg 3 dp, unit costs 4 dp); Arabic files have right-to-left sheets
  and Arabic headers. CSV files are UTF-8 with a byte-order mark so Excel shows Arabic.

### Feed by batch and species (`/reports/feed`)

- Feed figures come only from feeding runs (Daily feeding and "Fill past days"), never from journal lines. All feed is
  recorded through Daily feeding and animals eat everything they are given (owner, 08/12/2026).
- Several sessions on the same day are added together. A day with no feeding run is **Not recorded**, which is different
  from a day fed 0 kg. A day where any feed's actual differs from its planned kg is highlighted.
- **Planned kg** is what each feeding run stored as planned, so not-recorded days have no planned figure and the variance
  shows how feeding differed from plan, not how many days are missing.
- **Head-days** count every day the batch had animals: the run's head count on recorded days, the group membership count
  on other days. **Per head per day** figures (kg, cost) divide by head-days on recorded days only, so a missing record is
  never read as "ate nothing".
- Batches appear for the days they had animals or feeding in the period (a batch sold out or transferred away mid-month
  stops on its last day with animals). Species and farm totals are the sums of their batches.
- **Plan in force:** phases of the batch's active plan that overlap the period, plus any older phase a feeding run in the
  period used.
- **Kg gained** per batch: for each animal, its last minus its first weigh-in while in the batch during the period (up to
  the day after the period, i.e. the weigh-in on the 1st). Feed cost and kg of feed per kg gained are shown only when every
  animal in the batch had weigh-ins at both ends, so feed and gain cover the same animals.
- **Charts** (owner, 09/12/2026, kept minimal): per batch, kg per head per day fed against planned, where a not-recorded
  day is a gap in the line, never 0; on the summary, feed by ingredient and feed per head per day by batch, both ranked
  largest first and in cost, or in kg for users without `finance.view_amounts`. Charts only display figures the report
  already worked out; nothing is added up from chart values. In Arabic, charts run right to left like every chart in the app.
- **Batch cost reconciliation** (owner, 08/12/2026, full roll-forward): cost at the start of the period + animals bought
  + feed from daily feeding + other costs charged to the batch (vet, expenses, stock issued) + transfers in − transfers
  out − cost released on sales and deaths = cost at the end of the period, which must equal the batch's livestock
  account on its cost centre in the ledger to the piastre. Transfers move cost that is not split by feed type and are
  listed as their own lines.
- The batch page (`/livestock/groups/[id]`) shows the same feed section for the current month. The animal page splits
  the animal's operating cost into feed by ingredient and other group costs, using the same equal share per head per day
  as the cost per animal.

## Integrity and safety

- Each workflow (purchase, feeding, sale, payment, payroll, import) runs in one SERIALIZABLE database
  transaction; if any step fails, nothing is saved.
- Duplicate submissions are blocked with idempotency keys; supplier invoice numbers are unique per supplier;
  a group can have one feeding run per date and session.
- Master data (suppliers, items, animals…) is soft-deleted; financial and livestock history is never deleted.
- **DB:** the audit log is append-only.
- Permissions are checked on the server for every page and action. Users without `finance.view_amounts`
  see "•••" instead of money figures.
