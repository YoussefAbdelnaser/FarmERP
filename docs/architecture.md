# Architecture

One Next.js application (modular monolith) on PostgreSQL, running on the farm owner's Windows computer.

```
UI (app/, components/)          pages, forms, tables, charts — no database writes
   │ server actions
Domain services (modules/*)     one workflow per function, one DB transaction each   ← Phase 2+
   │
Core engines (core/)            ledger posting, weighted-average inventory, numbering, audit, idempotency
   │
Calculation library (core/calc) pure formulas: ADG, ROI, break-even, scenarios, feed requirements
   │
PostgreSQL (prisma/)            schema, migrations, integrity triggers
```

| Folder | Contents |
| --- | --- |
| `prisma/schema.prisma` | All tables for every module (identity, land, inventory, feed, livestock, vet, purchasing, sales, finance, payroll, platform) |
| `prisma/migrations` | Versioned migrations, including the integrity triggers (balanced entries, immutability, append-only audit) |
| `src/core/money.ts`, `units.ts`, `dates.ts` | Exact decimals, feddan/qirat/m², DD/MM/YYYY |
| `src/core/ledger` | Chart of accounts, posting, reversal, balances, trial balance |
| `src/core/inventory` | Weighted-average cost (pure) and the stock movement engine |
| `src/core/calc` | Livestock performance and profitability formulas |
| `src/core/auth` | Argon2 passwords, database sessions, permissions and default roles |
| `src/core/setup` | Reference data seeded at first setup (never operational data) |
| `src/modules/*` | Read models and (from Phase 2) domain services per module |
| `src/i18n`, `messages/` | English (default) and Arabic translations |
| `scripts/windows` | Install, auto-start, backup to Google Drive, restore test, update |
| `tests/unit`, `tests/integration` | Calculation tests; database tests against a real Postgres |

Decisions:

- **Single farm per installation.** The `farms` table holds the profile; operational tables don't carry a farm id.
- **No Cache Components.** Every page is dynamic, per user, live data.
- **Own session auth** (Argon2id + hashed session tokens in the database) instead of Auth.js: no external
  service, works offline, simple to audit.
- **Listens on 127.0.0.1 only.** Phone access on the farm Wi-Fi can be enabled later in `scripts/windows/start.ps1`.
