# Graph Report - FarmERP  (2026-12-08)

## Corpus Check
- 249 files · ~112,095 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 29 file(s) not represented in the graph (top: (none) 24, .example 1, .cmd 1)

## Summary
- 1272 nodes · 4269 edges · 129 communities (52 shown, 77 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 87 edges (avg confidence: 0.86)
- Token usage: unavailable (the agent tool did not report per-agent totals)

## Community Hubs (Navigation)
- FarmERP App Framework
- Authentication and Setup
- Application Actions and Validation
- Livestock and Feed Calculations
- Database Schema and Migrations
- Prisma CLI Safety Guidance
- MongoDB Upgrade Guidance
- Core Utilities and Tests
- Livestock Purchasing UI
- Package Dependencies
- App Layout and Preferences
- Setup and Login UI
- Cost Center Schema
- App Configuration and Actions
- Build Tool Dependencies
- Project Architecture Guidance
- Domain Error Handling
- Animal Group Schema
- Livestock Server Actions
- Feed Planning Actions
- TypeScript Compiler Configuration
- Journal Line Schema
- Finance and Livestock Forms
- Audit and Database Core
- Inventory Server Actions
- Feed and Livestock Services
- Prisma Accelerate Setup
- Finance and Purchase Schema
- Feed Planning Schema
- Sales Workflow
- Prisma Composer Setup
- Sales Lease Schema
- Inventory Transaction Schema
- Compute Setup Guides
- Project Scripts
- Inventory Item Schema
- Windows Database Scripts
- Livestock and Group Forms
- Expense Purchase Schema
- Prisma Client Query Guide
- Prisma Adapter Guidance
- Prisma Environment Setup
- Accounting Schema
- Depreciation Journal Schema
- Transactions and Raw SQL
- ESLint Configuration
- Query Filter Patterns
- Compute Runtime Configuration
- Compute Management API
- Prisma Database Guides
- Package Manifest Dependencies
- Animal Transfer Workflow
- Request Proxy Routing
- MongoDB Migration Lifecycle
- Theme Provider Setup
- Client Extensions
- Relation Query Filters
- Relation Counts
- Framework Build Outputs
- Preview Deployments
- Prisma Setup Compatibility Alias
- SQLite and SQL Server Setup
- Prisma Postgres Operations
- Prisma 7 Breaking Changes
- Client Extensions
- Query Events
- Type-Safe Query Fragments
- Accelerate Extension
- Prisma Client Singleton
- Query Logging
- Query Plan Cache
- SQL Driver Adapter
- Array and JSON Filters
- Full-Text Search
- Logical Filters
- Aggregation Operations
- Bulk Operations
- Unique Record Queries
- Cursor Pagination
- Distinct Results
- Sorting and Pagination
- Database Result Mapping
- Unsafe Raw SQL
- Relation Reads
- Sequential Transactions
- Transaction Lifecycle
- Client Methods
- Filter Operators
- Model Query Methods
- Prisma Client
- Query Options
- Raw SQL Safety
- Relation Queries
- Transactions
- Composer Configuration
- Compute Service
- Deployment Region
- Service Dependencies
- Bundled Dependencies
- Dynamic Next.js Routes
- Composer App Templates
- Scaffold Deployment Modes
- Deprecated Compute SDK
- Consent Tokens
- JSON CLI Envelope
- Deploy Failure Codes
- Build and Deploy
- Stage Teardown
- Compute Database Client Binding
- GitHub OIDC Connection
- Custom Domains
- Postgres and Buckets
- Service Logs
- Service Versions
- Compute Platform Limits
- First Byte Deadline
- Instance Sleep
- Composer App Model
- Compute Automation
- Compute Deployment
- Compute Operations
- Compute Runtime
- Prisma 8 Compute CLI
- Prisma SQL Driver Adapter Implementation

## God Nodes (most connected - your core abstractions)
1. `d()` - 90 edges
2. `requirePermission()` - 83 edges
3. `next-intl` - 70 edges
4. `Card()` - 70 edges
5. `PageHeader()` - 61 edges
6. `Button()` - 51 edges
7. `formatMoney()` - 49 edges
8. `DomainError` - 48 edges
9. `formatDate()` - 45 edges
10. `next` - 41 edges

## Surprising Connections (you probably didn't know these)
- `Document File Icon` --semantically_similar_to--> `Farm ERP`  [INFERRED] [semantically similar]
  public/file.svg → README.md
- `Globe Icon` --semantically_similar_to--> `Farm ERP`  [INFERRED] [semantically similar]
  public/globe.svg → README.md
- `Window Frame Icon` --semantically_similar_to--> `Windows Installation`  [INFERRED] [semantically similar]
  public/window.svg → README.md
- `Next.js Wordmark` --semantically_similar_to--> `Modular Monolith Architecture`  [INFERRED] [semantically similar]
  public/next.svg → docs/architecture.md
- `Graphify Navigation Instructions` --semantically_similar_to--> `Modular Monolith Architecture`  [INFERRED] [semantically similar]
  .github/copilot-instructions.md → docs/architecture.md

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Prisma migration command lifecycle** — _agents_skills_prisma_cli_skill_prisma_orm_7_cli_reference, _agents_skills_prisma_cli_references_migrate_dev_development_migration, _agents_skills_prisma_cli_references_migrate_diff_migration_schema_diff, _agents_skills_prisma_cli_references_migrate_deploy_production_migration_deployment, _agents_skills_prisma_cli_references_migrate_status_migration_status_check, _agents_skills_prisma_cli_references_migrate_resolve_migration_state_resolution, _agents_skills_prisma_cli_references_migrate_reset_migration_reset [EXTRACTED 1.00]
- **Explicit post-migration seed workflow** — _agents_skills_prisma_cli_references_migrate_dev_development_migration, _agents_skills_prisma_cli_references_generate_prisma_client_generation, _agents_skills_prisma_cli_references_db_seed_configured_seed_script [EXTRACTED 1.00]
- **Prisma Client Query Lifecycle** — agents_skills_prisma_client_api_skill_model_query_methods, agents_skills_prisma_client_api_references_model_queries_crud_operations, agents_skills_prisma_client_api_references_query_options_projection_and_inclusion, agents_skills_prisma_client_api_references_filters_scalar_filters, agents_skills_prisma_client_api_references_relations_relation_reads, agents_skills_prisma_client_api_references_transactions_sequential_transactions, agents_skills_prisma_client_api_references_raw_queries_parameterized_raw_sql [EXTRACTED 1.00]
- **Composer-Based Compute Deployment** — agents_skills_prisma_compute_references_app_composer_setup_composer_module, agents_skills_prisma_compute_references_app_framework_builds_composer_build_adapters, agents_skills_prisma_compute_references_deploy_cli_and_ci_prisma_deploy_workflow, agents_skills_prisma_compute_references_deploy_on_push_prisma_github_deploy_action, agents_skills_prisma_compute_references_ops_services_and_config_compute_service_operations [EXTRACTED 1.00]
- **SQL Adapter Transaction Contract** — agents_skills_prisma_driver_adapter_implementation_skill_sql_driver_adapter_contract, agents_skills_prisma_driver_adapter_implementation_skill_transaction_protocol, agents_skills_prisma_driver_adapter_implementation_skill_savepoint_hooks, agents_skills_prisma_driver_adapter_implementation_skill_driver_error_mapping, agents_skills_prisma_driver_adapter_implementation_skill_pool_ownership [EXTRACTED 1.00]
- **MongoDB Migration Safety Flow** — agents_skills_prisma_mongodb_upgrade_references_decision_stay_or_migrate_mongodb_decision, agents_skills_prisma_mongodb_upgrade_references_schema_contract_mapping_prisma_8_contract, agents_skills_prisma_mongodb_upgrade_references_verify_cutover_checklist_no_data_moves, agents_skills_prisma_mongodb_upgrade_references_verify_cutover_checklist_mongo_preflight [EXTRACTED 1.00]
- **PostgreSQL Prisma 8 Upgrade Flow** — agents_skills_prisma_postgres_upgrade_skill_prisma_postgres_upgrade_bridge, agents_skills_prisma_postgres_upgrade_references_adopt_schema_and_migrations_prisma7_schema_contract, agents_skills_prisma_postgres_upgrade_references_client_api_mapping_prisma_8_postgres_client, agents_skills_prisma_postgres_upgrade_references_verify_upgrade_checklist_before_and_after_verification [EXTRACTED 1.00]
- **Prisma Database Setup Paths** — agents_skills_prisma_orm_setup_skill_orm_setup_controller, agents_skills_prisma_postgres_setup_skill_prisma_postgres_setup_controller, agents_skills_prisma_postgres_setup_references_provisioning_persistent_postgres_provisioning, agents_skills_prisma_postgres_setup_references_vercel_marketplace_vercel_prisma_postgres_integration [EXTRACTED 1.00]
- **Prisma 7 Migration Pattern** — _agents_skills_prisma_upgrade_v7_references_schema_changes_prisma_client_generator, _agents_skills_prisma_upgrade_v7_references_driver_adapters_driver_adapter, prisma_config, _agents_skills_prisma_upgrade_v7_references_env_variables_explicit_env_loading, _agents_skills_prisma_upgrade_v7_references_esm_support_esm_first [EXTRACTED 1.00]
- **Farm ERP Integrity Model** — docs_business_rules_exact_decimal_accounting, docs_business_rules_double_entry_ledger, docs_business_rules_weighted_average_inventory, docs_business_rules_transaction_integrity, docs_business_rules_permissions [EXTRACTED 1.00]
- **Farm ERP Architecture Stack** — docs_architecture_modular_monolith, docs_architecture_domain_services, docs_architecture_core_engines, docs_architecture_own_session_auth, docs_architecture_single_farm [EXTRACTED 1.00]

## Communities (129 total, 77 thin omitted)

### Community 0 - "FarmERP App Framework"
Cohesion: 0.06
Nodes (106): next-intl, server-only, Page(), Page(), FeedPage(), Page(), Page(), FinancePage() (+98 more)

### Community 1 - "Authentication and Setup"
Cohesion: 0.06
Nodes (50): completeSetup(), FormState, login(), LoginSchema, logout(), SetupSchema, PATHS, plannedFeedingAction() (+42 more)

### Community 2 - "Application Actions and Validation"
Cohesion: 0.12
Nodes (44): zod, PATHS, PATHS, todayCairo(), claimIdempotencyKey(), completeIdempotencyKey(), money(), nextNumber() (+36 more)

### Community 3 - "Livestock and Feed Calculations"
Cohesion: 0.10
Nodes (41): averageDailyGain(), BatchCosts, dailyFeedRequirement(), FeedPlanLine, HoldLongerInput, holdLongerScenario(), Profitability, profitability() (+33 more)

### Community 4 - "Database Schema and Migrations"
Cohesion: 0.07
Nodes (47): "attachments", attachments_entityType_entityId_idx, "attendance", attendance_employeeId_workDate_key, "audit_logs", audit_logs_createdAt_idx, audit_logs_entityType_entityId_idx, "employees" (+39 more)

### Community 5 - "Prisma CLI Safety Guidance"
Cohesion: 0.07
Nodes (35): Shell Completion Script, Configured Datasource, Raw SQL Execution, Database Introspection, Introspected Prisma Schema, Direct Schema Push, Configured Seed Script, Prisma Environment Diagnostics (+27 more)

### Community 6 - "MongoDB Upgrade Guidance"
Cohesion: 0.07
Nodes (24): MongoDB Driver Session Transactions, MongoDB Raw Query and Pipeline Lane, Prisma 8 Mongo Client API, MongoDB Transaction Blocker, MongoDB Collection Name Addressing, Prisma 8 MongoDB Contract, Prisma v6 MongoDB Schema, MongoDB Index and Validator Parity (+16 more)

### Community 7 - "Core Utilities and Tests"
Cohesion: 0.13
Nodes (23): vitest, ALL_PERMISSIONS, NegativeStockError, accountBalance(), BalanceFilter, Client, costCenterTotal(), customerBalance() (+15 more)

### Community 8 - "Livestock Purchasing UI"
Cohesion: 0.16
Nodes (24): purchaseAction(), Field(), newKey(), todayText(), emptyHeader(), headerPayload(), HeaderState, PurchaseHeader() (+16 more)

### Community 9 - "Package Dependencies"
Cohesion: 0.07
Nodes (29): dependencies, class-variance-authority@^0.7.1, clsx@^2.1.1, decimal.js@^10.6.0, lucide-react@^1.78.0, next@16.4.6, next-intl@^4.16.0, @node-rs/argon2@^2.2.2 (+21 more)

### Community 10 - "App Layout and Preferences"
Cohesion: 0.14
Nodes (16): lucide-react, setLocale(), AppLayout(), AuthLayout(), LoginPage(), RootLayout(), LocaleSwitch(), ThemeToggle() (+8 more)

### Community 11 - "Setup and Login UI"
Cohesion: 0.22
Nodes (13): react, SetupPage(), Result, LoginForm(), FIELDS, LABEL, SetupForm(), Sidebar() (+5 more)

### Community 12 - "Cost Center Schema"
Cohesion: 0.10
Nodes (25): "cost_centers", cost_centers_animalId_key, cost_centers_code_key, cost_centers_cropSeasonId_key, cost_centers_groupId_key, cost_centers_plotId_key, cost_centers_treePlantationId_key, "crop_seasons" (+17 more)

### Community 13 - "App Configuration and Actions"
Cohesion: 0.13
Nodes (14): nextConfig, next, deleteItemAction(), verifyPurchaseAction(), leaseAction(), paymentAction(), PaymentForm(), submit() (+6 more)

### Community 14 - "Build Tool Dependencies"
Cohesion: 0.11
Nodes (23): devDependencies, tailwindcss@4.3.3, @tailwindcss/turbopack@4.3.3, tsx@^4.23.15, @types/node@^22.20.5, @types/pg@^8.23.1, @types/react@^19, @types/react-dom@^19 (+15 more)

### Community 15 - "Project Architecture Guidance"
Cohesion: 0.12
Nodes (12): Graphify Navigation Instructions, Next.js Breaking-Change Guidance, Core Engines, Domain Services, Document File Icon, Globe Icon, Next.js Wordmark, Vercel Triangle Logo (+4 more)

### Community 16 - "Domain Error Handling"
Cohesion: 0.20
Nodes (13): DomainError, PeriodClosedError, PermissionError, UnbalancedEntryError, assertPeriodOpen(), PostEntryInput, postJournalEntry(), resolveAccounts() (+5 more)

### Community 17 - "Animal Group Schema"
Cohesion: 0.12
Nodes (20): "animal_group_memberships", animal_group_memberships_animalId_idx, animal_group_memberships_groupId_fromDate_idx, "animal_groups", animal_groups_code_key, "animal_status_events", animal_status_events_animalId_idx, "animal_weights" (+12 more)

### Community 18 - "Livestock Server Actions"
Cohesion: 0.22
Nodes (18): addBreedAction(), PATHS, writeAudit(), cost(), AnimalUpdateInput, GroupInput, MarketPriceInput, recordWeighIn() (+10 more)

### Community 19 - "Feed Planning Actions"
Cohesion: 0.14
Nodes (15): backfillAction(), feedingRunAction(), savePlanAction(), BackfillForm(), blankItem(), blankPhase(), DailyFeedingForm(), submit() (+7 more)

### Community 20 - "TypeScript Compiler Configuration"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 21 - "Journal Line Schema"
Cohesion: 0.15
Nodes (15): "journal_lines", journal_lines_accountId_idx, journal_lines_costCenterId_idx, journal_lines_customerId_idx, journal_lines_entryId_idx, journal_lines_supplierId_idx, animals_tag_species_live_key, check_journal_entry_balanced() (+7 more)

### Community 22 - "Finance and Livestock Forms"
Cohesion: 0.19
Nodes (13): expenseAction(), moneyMoveAction(), weighInAction(), billRentAction(), Cash, ExpenseForm(), MoneyMoveForm(), daysBetween() (+5 more)

### Community 23 - "Audit and Database Core"
Cohesion: 0.18
Nodes (10): AuditInput, toJson(), createClient(), getPrisma(), globalForPrisma, Tx, allocatedGroupCosts(), animalTotalCosts() (+2 more)

### Community 24 - "Inventory Server Actions"
Cohesion: 0.16
Nodes (13): issueStockAction(), openingStockAction(), PATHS, saveItemAction(), stockCountAction(), runService(), ItemForm(), ItemValues (+5 more)

### Community 25 - "Feed and Livestock Services"
Cohesion: 0.24
Nodes (14): qty(), kgPerUnit(), backfillFeedingByPlan(), headCountOn(), plannedFeeding(), postFeedingRun(), savePlan(), deleteItem() (+6 more)

### Community 26 - "Prisma Accelerate Setup"
Cohesion: 0.16
Nodes (6): Prisma Accelerate Extension, Prisma Accelerate URL, Prisma Driver Adapter, Generated Prisma Entrypoints, Prisma Client Generator, Prisma ORM 7 Upgrade

### Community 27 - "Finance and Purchase Schema"
Cohesion: 0.15
Nodes (14): "cash_accounts", cash_accounts_accountId_key, "expenses", expenses_expenseDate_idx, expenses_idempotencyKey_key, expenses_journalEntryId_key, expenses_number_key, "payments" (+6 more)

### Community 28 - "Feed Planning Schema"
Cohesion: 0.15
Nodes (14): "feed_ingredients", feed_ingredients_itemId_key, "feeding_plan_phase_items", feeding_plan_phase_items_phaseId_ingredientId_key, "feeding_plan_phases", feeding_plan_phases_planId_sequence_key, "feeding_plans", feeding_plans_groupId_idx (+6 more)

### Community 29 - "Sales Workflow"
Cohesion: 0.16
Nodes (9): saleAction(), ALine, OLine, SaleForm(), addAnimal(), opt(), submit(), SaleOptions (+1 more)

### Community 30 - "Prisma Composer Setup"
Cohesion: 0.19
Nodes (13): Composer Module, Compute Database Provisioning, Composer Build Adapters, create-prisma Scaffolding, Composer Control API, Prisma 8 CLI, Compute Deployment Diagnostics, Runtime Failure Modes (+5 more)

### Community 31 - "Sales Lease Schema"
Cohesion: 0.15
Nodes (13): "customers", customers_code_key, "land_lease_plots", "land_leases", land_leases_code_key, "payment_allocations", "sale_lines", sale_lines_saleId_idx (+5 more)

### Community 32 - "Inventory Transaction Schema"
Cohesion: 0.15
Nodes (13): "inventory_transactions", inventory_transactions_number_key, inventory_transactions_reversalOfId_key, inventory_transactions_sourceType_sourceId_idx, inventory_transactions_txnDate_idx, "medications", medications_itemId_key, "vet_event_animals" (+5 more)

### Community 33 - "Compute Setup Guides"
Cohesion: 0.17
Nodes (12): Composer App Setup, Composer Framework Builds, create-prisma Automation, Compute REST and Control APIs, Prisma Compute CLI Command Map, Compute Deployment Debugging, Compute Deploy and CI, Deploy Existing TypeScript Apps (+4 more)

### Community 34 - "Project Scripts"
Cohesion: 0.17
Nodes (12): scripts, build, db:generate, db:migrate, dev, lint, postinstall, start (+4 more)

### Community 35 - "Inventory Item Schema"
Cohesion: 0.21
Nodes (12): "inventory_items", inventory_items_categoryId_idx, inventory_items_sku_key, "inventory_lots", inventory_lots_expiryDate_idx, inventory_lots_itemId_locationId_lotNumber_key, "inventory_transaction_lines", inventory_transaction_lines_itemId_locationId_idx (+4 more)

### Community 36 - "Windows Database Scripts"
Cohesion: 0.38
Nodes (5): Find-PgBin(), Get-DbSettings(), Read-EnvFile(), Write-Step(), Write-Warn()

### Community 37 - "Livestock and Group Forms"
Cohesion: 0.27
Nodes (8): marketPriceAction(), saveGroupAction(), updateAnimalAction(), nm(), AnimalEditForm(), GroupForm(), MarketPriceForm(), Species

### Community 38 - "Expense Purchase Schema"
Cohesion: 0.20
Nodes (10): "expense_categories", expense_categories_key_key, "purchase_lines", purchase_lines_purchaseId_idx, "purchases", purchases_idempotencyKey_key, purchases_journalEntryId_key, purchases_number_key (+2 more)

### Community 39 - "Prisma Client Query Guide"
Cohesion: 0.22
Nodes (9): Prisma Client Methods, PrismaClient Constructor, Prisma Query Filters, Prisma Model Queries, Prisma Query Options, Prisma Raw Queries, Prisma Relation Queries, Prisma Transactions (+1 more)

### Community 40 - "Prisma Adapter Guidance"
Cohesion: 0.22
Nodes (9): Adapter Query Mapping, Adapter Verification Checklist, Driver Error Mapping, Pool Ownership, Prisma Driver Adapter Interfaces, Savepoint Hooks, Shadow Database Isolation, SQL Driver Adapter Contract (+1 more)

### Community 41 - "Prisma Environment Setup"
Cohesion: 0.25
Nodes (6): Prisma env Helper, Migration Configuration, dotenv@^18.0.10, prisma@^7.10.1, dotenv, prisma

### Community 42 - "Accounting Schema"
Cohesion: 0.25
Nodes (8): "accounts", accounts_code_key, accounts_systemKey_key, accounts_type_idx, "fixed_assets", fixed_assets_code_key, "inventory_categories", inventory_categories_key_key

### Community 43 - "Depreciation Journal Schema"
Cohesion: 0.25
Nodes (8): "depreciation_entries", depreciation_entries_assetId_year_month_key, depreciation_entries_journalEntryId_key, "journal_entries", journal_entries_entryDate_idx, journal_entries_number_key, journal_entries_reversalOfId_key, journal_entries_sourceType_sourceId_idx

### Community 44 - "Transactions and Raw SQL"
Cohesion: 0.29
Nodes (7): Client Lifecycle Methods, Transaction Options, Parameterized Raw SQL, Raw Query Transactions, SQL Injection Prevention, Interactive Transactions, Transaction Isolation

### Community 45 - "ESLint Configuration"
Cohesion: 0.33
Nodes (5): eslintConfig, eslint@^9, eslint-config-next@16.4.6, eslint, eslint-config-next

### Community 46 - "Query Filter Patterns"
Cohesion: 0.40
Nodes (5): Scalar Filters, CRUD Operations, Projection and Inclusion, Nested Writes, Nested Writes

### Community 47 - "Compute Runtime Configuration"
Cohesion: 0.40
Nodes (5): Service Inputs, Runtime Host and Port, Service Input Secrets, Environment Variable Scopes, KeepAwakeGuard and waitUntil

### Community 49 - "Compute Management API"
Cohesion: 0.50
Nodes (4): Compute Management REST API, Command Targeting, Deployment Credentials, Compute Service Operations

### Community 50 - "Prisma Database Guides"
Cohesion: 0.50
Nodes (4): Prisma 7 SQL Client Setup, CockroachDB Prisma 7 Setup, MySQL and MariaDB Prisma 7 Setup, PostgreSQL Prisma 7 Setup

### Community 51 - "Package Manifest Dependencies"
Cohesion: 0.33
Nodes (4): @prisma/client@^7.10.1, @radix-ui/react-dropdown-menu@^2.2.1, @prisma/client, @radix-ui/react-dropdown-menu

### Community 52 - "Animal Transfer Workflow"
Cohesion: 0.50
Nodes (3): transferAction(), TransferForm(), submit()

## Ambiguous Edges - Review These
- `Next.js Breaking-Change Guidance` → `Next.js Wordmark`  [AMBIGUOUS]
  AGENTS.md · relation: references

## Knowledge Gaps
- **160 isolated node(s):** `Shell Completion Script`, `Configured Datasource`, `Prisma Environment Diagnostics`, `Local Database Instance Lifecycle`, `Prisma Schema Formatting` (+155 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 385 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **77 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `d()` connect `Livestock and Feed Calculations` to `FarmERP App Framework`, `Authentication and Setup`, `Application Actions and Validation`, `Core Utilities and Tests`, `Domain Error Handling`, `Livestock Server Actions`, `Audit and Database Core`, `Feed and Livestock Services`?**
  _High betweenness centrality (0.044) - this node is a cross-community bridge._
- **What connects `Shell Completion Script`, `Configured Datasource`, `Prisma Environment Diagnostics` to the rest of the system?**
  _160 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `FarmERP App Framework` be split into smaller, more focused modules?**
  _Cohesion score 0.0560563519038471 - nodes in this community are weakly interconnected._
- **Why does `next-intl` connect `FarmERP App Framework` to `Livestock and Group Forms`, `Livestock Purchasing UI`, `Package Dependencies`, `App Layout and Preferences`, `Setup and Login UI`, `App Configuration and Actions`, `Build Tool Dependencies`, `Feed Planning Actions`, `Finance and Livestock Forms`, `Inventory Server Actions`, `Sales Workflow`?**
  _High betweenness centrality (0.041) - this node is a cross-community bridge._
- **Should `Authentication and Setup` be split into smaller, more focused modules?**
  _Cohesion score 0.055299539170506916 - nodes in this community are weakly interconnected._
- **Why does `next` connect `App Configuration and Actions` to `FarmERP App Framework`, `Authentication and Setup`, `Livestock and Group Forms`, `Livestock Purchasing UI`, `Package Dependencies`, `App Layout and Preferences`, `Setup and Login UI`, `Build Tool Dependencies`, `Feed Planning Actions`, `Request Proxy Routing`, `Finance and Livestock Forms`, `Inventory Server Actions`, `Sales Workflow`?**
  _High betweenness centrality (0.030) - this node is a cross-community bridge._

### Low-confidence Hints
_AMBIGUOUS edges — the extractor was unsure. Verify before acting on these._

- **What is the exact relationship between `Next.js Breaking-Change Guidance` and `Next.js Wordmark`?**
  _Edge tagged AMBIGUOUS (relation: references) - confidence is low._