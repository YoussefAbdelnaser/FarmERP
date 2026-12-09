# Farm ERP: handover for the VS Code coding agent

Written 07/12/2026, updated 08/12/2026 (reports framework and feed report). Read this whole file before changing code. It lives in the repo at
`docs/HANDOVER.md`.

## 1. Who and what

- **Owner and only user:** the farm owner. Works in English, switches the app to Arabic. Prefers to be asked
  rather than have things assumed. Discusses requirements in a separate chat; you (the VS Code agent) implement.
- **Farm:** about 228 feddans in Nubaria, Egypt. 110 feddans are rented OUT until 2028 (owner receives
  2,000,000 EGP a year, paid yearly). The rest grows wheat, beets and clover. Livestock is purely fattening
  (buffalo and cattle), no breeding, no milk. No machinery owned (rented), but fixed assets with depreciation
  must be supported later. Records were on paper; data starts 01/10/2026. Fiscal year Jan to Dec.
- **Goal:** a production-ready farm ERP: livestock, feed, inventory, purchasing, sales, finance (double-entry),
  payroll, veterinary, land, reports. EGP only. Not a registered company: no VAT or tax.

## 2. Where the code lives and how it runs

| Thing | Value |
| --- | --- |
| App folder | `E:\FarmERP` on the owner's Windows PC. **This folder is the source of truth.** |
| Git | The owner is putting `E:\FarmERP` on a **private GitHub repo** (`GITHUB-SETUP.md`). Before that there was no git. |
| Who codes | **Claude Code in a cloud session** on that repo (decided 08/12/2026). The cloud session cannot reach the PC, `E:\FarmERP` or the live database. |
| URL | http://localhost:3000, bound to 127.0.0.1 only. Used only on this computer, never phone. |
| Runtime | Native Node.js 22+ and PostgreSQL 16+ on Windows. **No Docker, ever.** |
| Database | `farm_erp` (user `farm_app`), tests use `farm_erp_test`. Connection in `.env` (never commit `.env`). |
| Auto start | Scheduled task **"Farm ERP"** at Windows sign-in runs `scripts\windows\start.ps1` (`next start`). |
| Backups | Scheduled task **"Farm ERP Backup"** daily 23:00, `pg_dump` to `G:\My Drive\FarmErpBackups` (Google Drive for Desktop), keeps 30 daily + 12 monthly. Check `BACKUP_DIR` in `.env` for the exact path. |
| Restore test | Scheduled task **"Farm ERP Restore Test"** every 4 weeks restores the latest dump into a temp database. |
| Logs | `E:\FarmERP\logs` (`backup.log`, app logs). |
| Dev server | `.claude\launch.json` runs `next dev -p 3001 -H 127.0.0.1` so it does not clash with the live app on 3000. Use port 3001 for dev. |

**The owner sometimes edits `E:\FarmERP` directly** with other AI sessions (Claude Code). Before every task,
check `git status` for changes you did not make, and never overwrite them. Commit them separately first,
with a message like "Owner's local edits".

### Working from a cloud session

- Work on a branch per feature and open a pull request. The owner merges it, then on the PC runs `git pull` and
  `scripts\windows\update.ps1` (see `GITHUB-SETUP.md`). Say in the PR whether it has a migration.
- For tests you need PostgreSQL inside the cloud environment: install it in the environment's setup script
  (e.g. `apt-get install -y postgresql`), create `farm_erp_test` and a dev database, put both URLs in a local `.env`
  (never committed). `npm run test:integration` runs `migrate deploy` itself.
- You have no real farm data. Seed a dev database with realistic made-up data (2 buffalo batches, 1 cattle batch,
  phased plans, a month of feeding, a transfer) for screenshots, and never commit it as real data.
- If `graphify-out/` is in the repo use it; otherwise install graphify in the session (`pip install graphifyy`)
  and run `graphify extract . --code-only`.
- The owner may also edit on the PC and push. Pull before starting, and never force-push `main`.

### Applying changes to the live app (on the PC, by the owner)

The live app runs a production build. After changing code:

1. Take a backup: `powershell -ExecutionPolicy Bypass -File scripts\windows\backup.ps1`
2. Stop the app: `scripts\windows\stop.ps1`
3. `npm ci` only if `package-lock.json` changed
4. `npx prisma migrate deploy` (**never** `migrate reset`, never `db push` on `farm_erp`; the database holds real data)
5. `npm run build`
6. Start: `Start-ScheduledTask -TaskName 'Farm ERP'`, then check http://localhost:3000/login answers.

`scripts\windows\update.ps1` does all of this, but it has been killed mid-run when launched from an agent's tool
shell (exit code 4 after the build, the start step never ran). Run the steps one by one in the foreground, or ask
the owner to run `update.ps1` in their own PowerShell window. Do not run `next dev` and `update.ps1` in the same
folder at the same time.

New migrations: create them with `npx prisma migrate dev --create-only` against a **scratch** database (or
`farm_erp_test`), review the SQL, then apply to `farm_erp` with `migrate deploy` after a backup.

## 3. Stack (actual versions in package.json)

- **Next.js 16.4** App Router, React 19.3. This is newer than most training data: read
  `node_modules/next/dist/docs/` before using an API you are unsure of (see `AGENTS.md`). `src/proxy.ts`
  replaces `middleware.ts`. Cache Components are OFF; every page is dynamic.
- **Prisma 7.10** with `prisma.config.ts` and `@prisma/adapter-pg`. Client is generated to `src/generated/prisma`
  (not committed; `npm ci` runs `prisma generate`).
- **next-intl 4**: locale in a cookie, no URL prefix. Strings in `messages/en.json` and `messages/ar.json`.
  Every new string needs both. Arabic is RTL: use logical classes (`ms-`, `me-`, `text-start`, `text-end`), and
  `dir="ltr"` on numbers and codes.
- **Tailwind 4**, small own UI kit in `src/components/ui`, Recharts for charts, lucide icons.
- **Auth:** own sessions (Argon2id via `@node-rs/argon2`, hashed tokens in `sessions` table), roles and
  permissions in `src/core/auth/permissions.ts`. Every page calls `requirePermission(...)`; money is hidden
  as "•••" without `finance.view_amounts`.
- **Money:** `decimal.js` everywhere (`src/core/money.ts`). Never use JS floats for money or quantities.
  Money 2 dp, unit costs 4 dp, quantities 3 dp. Half-up rounding.
- **Dates:** calendar dates in Africa/Cairo, shown DD/MM/YYYY (`src/core/dates.ts`).
- **Tests:** Vitest 5 with two projects (`server-only` is aliased to an empty module so read models can be tested): `npm run test:unit` and `npm run test:integration` (needs
  `TEST_DATABASE_URL` pointing at `farm_erp_test`; it runs `migrate deploy` there). Also `npm run typecheck`
  (runs `next typegen` first, so it works on a fresh clone), `npm run lint`.

## 4. Architecture

```
UI (src/app, src/components)     pages and forms; no direct DB writes
   │ server actions (src/app/actions/*)
Domain services (src/modules/*)  one workflow per function, one SERIALIZABLE transaction each
   │
Core engines (src/core)          ledger posting, weighted-average inventory, numbering, audit, idempotency
   │
Pure calculations (src/core/calc) ADG, ROI, break-even
   │
PostgreSQL (prisma/)             schema + migrations incl. integrity triggers
```

- `prisma/schema.prisma` already holds tables for every module (crops, vet, payroll, fixed assets, scenarios...),
  most not yet used by any screen.
- Migrations so far: `init`, `integrity_constraints`, `immutability_error_codes`, `animal_transfer_source`.
- Read models live in `src/modules/<module>/queries.ts`; writes in `service.ts`.
- `docs/architecture.md` and `docs/business-rules.md` are the detailed rules. Keep them updated when you change behaviour.

## 5. Accounting and data rules (do not break these)

- Double-entry ledger. Every business event posts one balanced journal entry with `sourceType` + `sourceId`.
  Users never type journal entries for normal work. **DB triggers** reject unbalanced entries and any
  update/delete of journal lines and inventory movement lines. Corrections = reversal + new entry.
- Closed months reject postings. Historical data entered from paper can be UNVERIFIED and is excluded from
  official figures until verified (`data.verify`).
- **Feed, vet and other direct costs are capitalised into the batch** (Dr Livestock asset, tagged with the
  group's cost centre) and only become an expense (cost of animals sold) when animals are sold. They are not
  monthly expenses. Monthly feed spending is still shown as operational information.
- Inventory uses **weighted average cost**; cost is frozen on each movement line. Negative stock is blocked
  unless the user has `stock.override_negative` and gives a reason (audited).
- Cost per animal is derived, never stored: purchase price + each group cost split equally among animals
  present in the group that day (`src/modules/livestock/costs.ts`). Transfers move accumulated cost between groups
  with an `ANIMAL_TRANSFER` entry.
- Each workflow is one transaction; duplicate submits blocked by idempotency keys. Master data is soft-deleted;
  financial and livestock history is never deleted. Audit log is append-only.
- Payment methods (money accounts): cash, bank, InstaPay, Vodafone Cash only.

## 6. Domain facts

- **Buffalo:** 14 head in 2 batches. 6 arrived 14/10/2026, 8 arrived 21/10/2026, bought at 185 EGP per kg of
  arrival weight.
- **Cattle:** 9 head (not 10) arrived 14/11/2026 at 42,000 EGP per head flat (378,000 EGP).
- Purchase form supports per-head price, price per kg of arrival weight, or one lot price. Ear-tag prefix optional.
  Age is optional.
- Weighing: by scale on arrival, then on the 1st of each month. ADG = weight gained ÷ days between weigh-ins.
- Market price per kg is by word of mouth, entered manually per species, always labelled *Estimated*.
- **Feeding:** a group (batch) has one active phased plan, quantities in **kg per head per day** per ingredient.
  Daily feeding runs store planned and actual kg per ingredient and deduct stock (items may be stocked in tons;
  `kgPerUnit` converts). "Fill past days" records days fed exactly as planned.
- Opening feed stock (Drees Hegazy 1.5 t, silage 1 t, watnya 2.4 t, from supplier Ashraf Khalawy) was already
  paid for: it is not owed.
- **Land:** 110 feddans leased out, rent billed yearly as a sale to the tenant (land rent income).
- **Payroll (not built yet):** mixed. Some workers on a monthly salary, others paid a daily wage by attendance.
  No salary advances. Needs `Employee.payType` MONTHLY/DAILY + `dailyRate`, and `PayrollLine.daysWorked`.
- One storage location. Single farm per install (no farm id columns). Single user now, multi-user later
  (roles already exist).

## 7. What is built

| Phase | Status | Contents |
| --- | --- | --- |
| 1 Foundation | Done, live | Login/setup, roles, full schema, ledger and inventory engines, layout, dashboard shell, Windows scripts |
| 2 Core operations | Done, live | Purchases (livestock and stock, landed cost, historical + verify), inventory (items, receive, issue, count, opening stock, movements, edit/delete/price), livestock (register, animal profile with weight chart/ADG/cost/estimated value, bulk weigh-in, transfers, groups, market prices), feeding (phased plans, daily planned-vs-actual, backfill, days of stock left), dashboard herd and feed figures |
| 3 Money | Done, live | Sales of animals/stock/crops, payments in and out with invoice matching, pay supplier, expenses (or capitalised to a group), money moves, land leases and rent billing, customer/supplier statements |
| Owner's own edits (24-25/11) | Live | Optional age, simpler feed names, inventory edit/delete/price, nutrition fields removed from the item form, kg-to-ton feeding, pay-supplier page |
| 4 Payroll, vet, land/crops | Not started | Pages are placeholders |
| 5 Reports, notifications, imports | Started 08/12/2026 | Report framework (reports centre, URL filters, period comparison, Excel/CSV export, A4 print) and Report 1: feed by batch and species (`/reports/feed`) with three charts (09/12/2026); batch detail page `/livestock/groups/[id]`; animal cost split into feed by ingredient and other. Other reports listed as "Planned" |

Placeholder pages as of 08/12/2026: `/payroll`, `/veterinary`, `/land`, `/notifications` (land leases live under Sales). Check before starting.
68 tests passed at the end of Phase 3; 93 after the feed report (37 unit, 56 integration); 98 after the feed charts (42 unit, 56 integration). Anything after 25/11/2026 was done by the owner on the PC and is not
recorded here: inspect the code.

## 8. Open work

1. **Reports & Analytics section** (`docs/specs/reports-analytics.md`): framework and Report 1 (feed by batch and
   species) built 08/12/2026 and live; charts added 09/12/2026 (`src/core/calc/feed-charts.ts`,
   `src/components/reports/feed-charts.tsx`). The weight chart's dates are now to scale. Next: the other reports in spec section 5, in the order
   the owner picks. Code: `src/modules/reports/` (queries and export tables), `src/core/calc/feed-report.ts` and
   `report-period.ts` (pure, unit-tested), `src/components/reports/`, pages under `src/app/(app)/reports/`.
   Excel uses `write-excel-file` (chosen over exceljs, which is unmaintained with open high-severity advisories).
2. Phase 4 (payroll, vet, land/crops) and the rest of Phase 5 will be agreed in the chat and handed over as specs.

## 9. How to work

- Start of each session: pull `main`; read any spec named in the task.
- Before coding, read the relevant module plus `docs/business-rules.md`. Use the graphify graph
  (`graphify-out/`) to find code; prefer `graphify query "..."` over reading whole folders.
- Ask the owner when a rule is unclear. Do not assume business rules.
- Small commits, one feature per branch. Run `npm run typecheck`, `npm run lint`, `npm run test:unit`,
  and the integration tests for what you touched, before saying something is done.
- Add both English and Arabic strings. Check both layouts (RTL).
- Never: Docker, `prisma migrate reset` or `db push` on `farm_erp`, deleting financial history, editing posted
  journal or inventory lines, committing `.env`, exposing the app beyond 127.0.0.1 without being asked.
- Take a backup before any migration on the live database.
