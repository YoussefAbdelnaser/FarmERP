# Farm ERP

Farm and livestock management for a ~228 feddan farm in Nubaria, Egypt: livestock fattening, feed,
inventory, purchasing, sales, finance, payroll, veterinary, land, and reports. English with an Arabic (RTL) switch.

**Status: Phase 1 (Foundation).** Login, roles, the full database, the accounting and inventory engines,
the layout and the dashboard shell are in place. The modules in the sidebar marked "Phase 2–5" are next.

## Install on Windows (no Docker)

You need three normal Windows installers first:

1. **Node.js 22 LTS** (or newer): https://nodejs.org → "LTS" → install with default options.
2. **PostgreSQL 16** (or newer): https://www.postgresql.org/download/windows/ → install with default options.
   Write down the password you choose for the `postgres` user. Port 5432.
3. **Google Drive for Desktop**: https://www.google.com/drive/download/ → sign in. Your Drive appears as a
   drive letter (usually `G:\My Drive`).

Then:

1. Unzip this folder somewhere permanent, for example `C:\FarmERP`.
2. Double-click **`install-windows.cmd`**.
3. When asked, type the `postgres` password from step 2, and confirm the backup folder
   (default `G:\My Drive\Farm ERP Backups`).
4. The installer creates the database, builds the app (a few minutes), and opens http://localhost:3000.
5. On the first screen, create your owner account and the farm profile (records start date: 01/10/2026).

What the installer sets up:

| Scheduled task | When | What |
| --- | --- | --- |
| Farm ERP | When you sign in to Windows | Runs the app at http://localhost:3000 |
| Farm ERP Backup | Every day at 23:00 | Saves a database backup to your Google Drive folder (keeps 30 daily + 12 monthly) |
| Farm ERP Restore Test | Every 4 weeks | Restores the latest backup into a temporary database to prove it works |

Logs are in the `logs` folder (`backup.log` shows every backup and restore test).

Keep the `.env` file private: it holds the database password.

### Updating to a new phase

Copy the new files over the app folder (keep `.env`, `storage` and `logs`), then run:

```
powershell -ExecutionPolicy Bypass -File scripts\windows\update.ps1
```

It takes a backup first, then updates the database tables and rebuilds.

### Restoring a backup by hand

```
"C:\Program Files\PostgreSQL\16\bin\pg_restore.exe" -U farm_app -h localhost -d farm_erp --clean --no-owner "G:\My Drive\Farm ERP Backups\farm_erp_YYYY-MM-DD_HHMM.dump"
```

## For developers

```
npm ci
cp .env.example .env        # set DATABASE_URL
npx prisma migrate deploy
npm run dev
npm run test:unit           # financial calculations
npm run test:integration    # needs a farm_erp_test database (TEST_DATABASE_URL)
npm run typecheck && npm run lint
```

- Architecture and folder layout: [docs/architecture.md](docs/architecture.md)
- Accounting and data-integrity rules: [docs/business-rules.md](docs/business-rules.md)
