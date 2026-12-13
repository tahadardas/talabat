import type { PermissionCode } from "@ready-mix/domain";

export type PageKey =
  | "dashboard"
  | "orders"
  | "customers"
  | "projects"
  | "vehicles"
  | "drivers"
  | "grades"
  | "mixtures"
  | "cement"
  | "accountant"
  | "delegate-report"
  | "vehicle-report"
  | "pump-report"
  | "rental-report"
  | "cement-report"
  | "orders-report"
  | "tickets-report"
  | "economic-feasibility"
  | "maintenance"
  | "fleet-assets"
  | "leased-out"
  | "templates"
  | "pump-types"
  | "delegates"
  | "cast-elements"
  | "users"
  | "settings"
  | "legacy-import"
  | "network"
  | "deletion-log";

export const pagePermissionByKey: Readonly<Record<PageKey, PermissionCode>> = {
  dashboard: "ui.dashboard",
  orders: "ui.orders",
  customers: "ui.customers",
  projects: "ui.projects",
  vehicles: "ui.vehicles",
  drivers: "ui.drivers",
  grades: "ui.grades",
  mixtures: "ui.mixtures",
  cement: "ui.cement",
  accountant: "ui.accountant_report",
  "delegate-report": "ui.delegate_report",
  "vehicle-report": "ui.vehicle_report",
  "pump-report": "ui.pump_report",
  "rental-report": "ui.rental_report",
  "cement-report": "ui.cement_report",
  "orders-report": "ui.orders_report",
  "tickets-report": "ui.tickets_report",
  "economic-feasibility": "ui.economic_feasibility",
  maintenance: "ui.maintenance",
  "fleet-assets": "ui.fleet_assets",
  "leased-out": "ui.leased_out",
  templates: "ui.print_templates",
  "pump-types": "ui.pump_types",
  delegates: "ui.delegates",
  "cast-elements": "ui.cast_elements",
  users: "ui.users_roles",
  settings: "ui.settings",
  "legacy-import": "ui.legacy_import",
  network: "ui.network",
  "deletion-log": "ui.deletion_log"
};

export const pageOrder = Object.keys(pagePermissionByKey) as PageKey[];

export function canAccessPage(
  permissions: readonly PermissionCode[],
  page: PageKey,
  isAdmin = false
): boolean {
  return isAdmin || permissions.includes(pagePermissionByKey[page]);
}

export function firstAccessiblePage(
  permissions: readonly PermissionCode[],
  isAdmin = false
): PageKey | null {
  return pageOrder.find((page) => canAccessPage(permissions, page, isAdmin)) ?? null;
}
