# Implementation Notes

## Source of requirements

- `srs.md` contains the detailed Arabic SRS v2.0 for the ready-mix operations system.
- The implementation follows the SRS phase plan incrementally.

## Phase plan

1. Create the pnpm monorepo structure for Electron, domain, database, and shared packages.
2. Build SQLite/Drizzle schema, migration runner, seed data, and repositories.
3. Implement business rules in `packages/domain` with Vitest coverage for critical behavior.
4. Implement the Electron IPC boundary and React RTL MVP screens.
5. Run type checks and tests, then update `README.md`.

## Architecture decisions

- Business rules live in `packages/domain` and are reusable outside React.
- SQLite access lives in `packages/db` repositories.
- React components call Electron preload APIs only; they do not directly query the database.
- Sensitive actions such as posting, unposting, cancellation, printing, and permission changes are audit logged.
- Arabic text is stored as UTF-8 strings in SQLite and rendered through RTL React views.

## Implemented MVP scope

- Phase 1: monorepo, Electron/Vite/React/Tailwind structure, shared utilities, README, environment example.
- Phase 2: SQLite schema, migration runner, initial migration, Drizzle schema, repositories, seed data.
- Phase 3: domain rules for counters, ticket distance snapshots, posting/unposting, accountant report, oil report, printing, and permissions.
- Phase 4: Electron IPC service layer with JWT login, RBAC enforcement, audit logging, printing, PDF, and Excel export.
- Phase 5: Arabic RTL renderer pages for dashboard, orders, tickets, customers, projects, vehicles, drivers, grades, cement stock, accountant report, maintenance, templates, users/roles, and settings.
- Orders screen updated as a daily operations screen: single selected date, refresh-to-today behavior, day totals, upper orders table, lower selected-order tickets table, quick action buttons, and visual status badges.
- Accountant report updated to match the legacy paper layout: company/date header, posted-order table, cement purchases box, totals boxes, landscape PDF/print styling, and Excel sheets for orders/purchases/totals.
- Phase 2 search update: `search_index` migration/schema, global search repository, IPC channel, RBAC permission `search.global`, and a sidebar global search box that routes users to the relevant module.
- Orders daily screen filters now cover in-page search, posting status, customer, project, pump/cast type, and grade/mixture with repository-side SQL filtering.
- Shared CRUD pages now include Arabic-normalized in-page search, status filtering, clear filters, refresh, and visible result counts.
- Cement stock and oil maintenance pages now include Arabic-normalized in-page search, date filters, status/type filters, refresh controls, and visible result counts.
- Vehicle report added with repository-side filters for date, vehicle, driver, customer, project, order status, and ticket status; the service returns detailed trip rows plus active-ticket totals and per-vehicle totals under `vehicles.reports`.
- Migration `0010_repair_order_foreign_keys.sql` repairs child-table foreign keys after the earlier nullable-grade order-table rebuild, preserving delivery tickets and cement movements.
- Pump/type-of-cast report added with repository-side filters for date, pump type, customer, project, grade/mixture, and posted-only/all status mode; the service returns detail rows, overall totals, and percentage summaries by pump type.
- Accountant report now applies repository-side filters for customer, project, pump type, concrete grade, and mixture; the same filter payload is used for screen view, Excel, PDF, and print.
- Cement report added with period opening balance, inbound, outbound, net movement, closing balance, current balance, and movement source details for purchases, order posting/unposting, and adjustments.
- Delivery tickets now store `vehicle_ownership` with default `owned`; the rental report lists rented vehicle trips from tickets and rented pump orders from order pump ownership.

## Verification

- `pnpm typecheck` passes.
- `pnpm test` passes with 16 tests.
- `pnpm build` passes and copies DB migrations into the Electron output.
- `pnpm seed` passes after native `better-sqlite3` binding installation.
