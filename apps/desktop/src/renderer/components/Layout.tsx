import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  FileText,
  Gauge,
  Loader2,
  Landmark,
  LogOut,
  Menu,
  Printer,
  Search,
  Settings,
  Shield,
  Truck,
  Users,
  Wrench
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import type { PermissionCode } from "@ready-mix/domain";
import { cn } from "../lib/cn";
import { useAuth } from "../lib/auth";
import { invokeApi } from "../lib/api";
import type { GlobalSearchResult } from "../lib/types";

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
  | "vehicle-report"
  | "pump-report"
  | "rental-report"
  | "economic-feasibility"
  | "cement-report"
  | "maintenance"
  | "leased-out"
  | "templates"
  | "pump-types"
  | "delegates"
  | "cast-elements"
  | "users"
  | "settings"
  | "legacy-import";

export interface SearchNavigationTarget {
  page: PageKey;
  route: string;
  entityType: string;
  entityId: string;
  title: string;
  subtitle: string;
  metadata: Record<string, unknown>;
  nonce: number;
}

interface NavItem {
  type: "item";
  key: PageKey;
  label: string;
  icon: typeof Gauge;
  permission?: PermissionCode;
}

interface NavGroup {
  type: "group";
  groupKey: string;
  label: string;
  icon: typeof Gauge;
  permission?: PermissionCode;
  items: NavItem[];
}

type NavEntry = NavItem | NavGroup;

const navEntries: NavEntry[] = [
  { type: "item", key: "dashboard", label: "الرئيسية", icon: Gauge, permission: "orders.view" },
  { type: "item", key: "orders", label: "الطلبيات والإيصالات", icon: ClipboardList, permission: "orders.view" },
  { type: "item", key: "cement", label: "الإسمنت", icon: Landmark, permission: "cement.view" },
  { type: "item", key: "maintenance", label: "الصيانة والزيت", icon: Wrench, permission: "maintenance.view" },
  { type: "item", key: "leased-out", label: "تأجير الآليات للغير", icon: Truck, permission: "vehicles.view" },
  {
    type: "group",
    groupKey: "definitions",
    label: "البيانات الأساسية",
    icon: Users,
    items: [
      { type: "item", key: "customers", label: "الزبائن", icon: Users, permission: "orders.view" },
      { type: "item", key: "projects", label: "المشاريع", icon: Landmark, permission: "orders.view" },
      { type: "item", key: "vehicles", label: "السيارات", icon: Truck, permission: "vehicles.view" },
      { type: "item", key: "drivers", label: "السائقون", icon: Users, permission: "vehicles.view" },
      { type: "item", key: "grades", label: "العيارات", icon: BarChart3, permission: "orders.view" },
      { type: "item", key: "mixtures", label: "الخلطات", icon: ClipboardList, permission: "orders.view" }
    ]
  },
  {
    type: "group",
    groupKey: "reports",
    label: "التقارير والإحصائيات",
    icon: BarChart3,
    items: [
      { type: "item", key: "accountant", label: "تقرير المحاسب", icon: FileText, permission: "reports.view" },
      { type: "item", key: "vehicle-report", label: "تقرير السيارات", icon: Truck, permission: "vehicles.reports" },
      { type: "item", key: "pump-report", label: "تقرير المضخات", icon: BarChart3, permission: "reports.view" },
      { type: "item", key: "rental-report", label: "تقرير المستأجرات", icon: FileText, permission: "reports.view" },
      { type: "item", key: "economic-feasibility", label: "صرفيات / الجدوى", icon: BarChart3, permission: "reports.view" },
      { type: "item", key: "cement-report", label: "تقرير الإسمنت", icon: Landmark, permission: "cement.view_balance" }
    ]
  },
  {
    type: "group",
    groupKey: "settings",
    label: "الإعدادات والنظام",
    icon: Settings,
    items: [
      { type: "item", key: "templates", label: "قوالب الطباعة", icon: Printer, permission: "templates.view" },
      { type: "item", key: "pump-types", label: "أنواع الصب", icon: Landmark, permission: "settings.edit" },
      { type: "item", key: "delegates", label: "المعتمدون/المندوبون", icon: Users, permission: "settings.edit" },
      { type: "item", key: "cast-elements", label: "العناصر المصبوبة", icon: Landmark, permission: "settings.edit" },
      { type: "item", key: "users", label: "المستخدمون والصلاحيات", icon: Shield, permission: "users.view" },
      { type: "item", key: "legacy-import", label: "استيراد البيانات", icon: ClipboardList, permission: "settings.edit" },
      { type: "item", key: "settings", label: "إعدادات النظام", icon: Settings, permission: "settings.edit" }
    ]
  }
];

export function Layout({
  page,
  onPageChange,
  children
}: {
  page: PageKey;
  onPageChange(page: PageKey, target?: SearchNavigationTarget): void;
  children: ReactNode;
}): JSX.Element {
  const auth = useAuth();
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(true);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    definitions: false,
    reports: false,
    settings: false
  });

  // Automatically expand the group containing the active page
  useEffect(() => {
    navEntries.forEach((entry) => {
      if (entry.type === "group") {
        const containsActive = entry.items.some((item) => item.key === page);
        if (containsActive) {
          setOpenGroups((prev) => ({ ...prev, [entry.groupKey]: true }));
        }
      }
    });
  }, [page]);


  return (
    <div className="flex h-screen bg-panel text-ink">
      <aside
        className={cn(
          "relative flex shrink-0 flex-col border-l border-line bg-white transition-all duration-300",
          !isMenuOpen ? "w-0 overflow-hidden border-l-0" : isCollapsed ? "w-20" : "w-72"
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-line px-4">
          {!isCollapsed && (
            <div className="overflow-hidden whitespace-nowrap">
              <div className="text-lg font-black">إدارة الخرسانة</div>
              <div className="text-[10px] text-slate-500">Windows ERP</div>
            </div>
          )}
          <button
            type="button"
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="flex h-8 w-8 items-center justify-center rounded-md hover:bg-slate-100"
            title={isCollapsed ? "توسيع" : "تصغير"}
          >
            {isCollapsed ? <ChevronLeft size={18} /> : <ChevronRight size={18} />}
          </button>
        </div>

        {!isCollapsed && auth.has("search.global") && <GlobalSearchBox onNavigate={onPageChange} />}

        <nav className="flex-1 overflow-x-hidden overflow-y-auto p-2">
          {navEntries.map((entry) => {
            if (entry.type === "item") {
              if (entry.permission && !auth.has(entry.permission)) return null;
              const Icon = entry.icon;
              const isActive = page === entry.key;
              return (
                <button
                  key={entry.key}
                  type="button"
                  onClick={() => onPageChange(entry.key)}
                  className={cn(
                    "mb-1.5 flex w-full items-center gap-3 rounded-lg py-2.5 transition-all duration-200 active:scale-[0.98]",
                    isCollapsed ? "justify-center px-0" : "px-4 text-right",
                    isActive ? "bg-accent text-white shadow-md shadow-blue-500/20" : "text-slate-600 hover:bg-slate-100"
                  )}
                  title={isCollapsed ? entry.label : undefined}
                >
                  <Icon size={isCollapsed ? 22 : 18} className={cn("shrink-0", isActive ? "text-white" : "text-slate-400")} />
                  {!isCollapsed && <span className="text-sm font-bold whitespace-nowrap">{entry.label}</span>}
                </button>
              );
            } else {
              // Group type
              const visibleItems = entry.items.filter((item) => !item.permission || auth.has(item.permission));
              if (visibleItems.length === 0) return null;

              const Icon = entry.icon;
              const isOpen = openGroups[entry.groupKey];
              const hasActiveChild = entry.items.some((item) => item.key === page);

              return (
                <div key={entry.groupKey} className="mb-1.5">
                  {/* Group Header */}
                  <button
                    type="button"
                    onClick={() => {
                      if (isCollapsed) {
                        setIsCollapsed(false);
                        setOpenGroups((prev) => ({ ...prev, [entry.groupKey]: true }));
                      } else {
                        setOpenGroups((prev) => ({ ...prev, [entry.groupKey]: !isOpen }));
                      }
                    }}
                    className={cn(
                      "flex w-full items-center justify-between rounded-lg py-2.5 transition-all duration-200 hover:bg-slate-50",
                      isCollapsed ? "justify-center px-0" : "px-4",
                      hasActiveChild && !isOpen ? "bg-slate-100/70 text-slate-800" : "text-slate-500"
                    )}
                    title={isCollapsed ? entry.label : undefined}
                  >
                    <div className="flex items-center gap-3">
                      <Icon size={isCollapsed ? 22 : 18} className={cn("shrink-0 text-slate-400", hasActiveChild && "text-accent")} />
                      {!isCollapsed && (
                        <span className={cn("text-sm font-black whitespace-nowrap", hasActiveChild && "text-slate-800")}>
                          {entry.label}
                        </span>
                      )}
                    </div>
                    {!isCollapsed && (
                      isOpen ? <ChevronUp size={16} className="text-slate-400" /> : <ChevronDown size={16} className="text-slate-400" />
                    )}
                  </button>

                  {/* Collapsible Items Container */}
                  {isOpen && !isCollapsed && (
                    <div className="mr-4 mt-1 border-r border-slate-200 pr-2 space-y-1 animate-fade-in">
                      {visibleItems.map((item) => {
                        const SubIcon = item.icon;
                        const isSubActive = page === item.key;
                        return (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => onPageChange(item.key)}
                            className={cn(
                              "flex w-full items-center gap-3 rounded-lg py-2 px-3 transition-all duration-200 text-right active:scale-[0.98]",
                              isSubActive
                                ? "bg-accent/10 text-accent font-bold"
                                : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                            )}
                          >
                            <SubIcon size={15} className={cn("shrink-0", isSubActive ? "text-accent" : "text-slate-400")} />
                            <span className="text-[12.5px] font-bold whitespace-nowrap">{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            }
          })}
        </nav>

        <div className="border-t border-line p-4">
          {!isCollapsed && (
            <div className="mb-4 rounded-xl bg-slate-50/50 border border-line p-4 text-sm animate-fade-in">
              <div className="font-black truncate text-ink">{auth.user?.displayName}</div>
              <div className="text-[10px] uppercase font-bold text-slate-400 truncate tracking-tight">{auth.user?.username}</div>
            </div>
          )}
          <button
            type="button"
            onClick={auth.logout}
            className={cn(
              "flex w-full items-center gap-2 rounded-lg border border-line bg-white py-2.5 text-sm font-bold hover:bg-red-50 hover:text-red-600 hover:border-red-100 transition-all duration-200",
              isCollapsed ? "justify-center px-0" : "justify-center px-3"
            )}
            title={isCollapsed ? "تسجيل خروج" : undefined}
          >
            <LogOut size={18} className="shrink-0" />
            {!isCollapsed && <span className="whitespace-nowrap">تسجيل خروج</span>}
          </button>
        </div>
      </aside>
      <main className="min-w-0 flex-1 overflow-auto p-6 bg-slate-50/30">
        <div className="mb-4 flex items-center gap-3">
          <button
            type="button"
            onClick={() => setIsMenuOpen(!isMenuOpen)}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-white text-slate-600 shadow-sm hover:bg-slate-50 hover:text-ink transition active:scale-95 shrink-0"
            title={isMenuOpen ? "إخفاء القائمة الجانبية" : "إظهار القائمة الجانبية"}
          >
            <Menu size={18} />
          </button>
          {!isMenuOpen && (
            <span className="text-xs font-black text-slate-500 animate-fade-in">إظهار القائمة الجانبية</span>
          )}
        </div>
        <div className="animate-fade-in">
          {children}
        </div>
      </main>
    </div>
  );
}

function GlobalSearchBox({ onNavigate }: { onNavigate(page: PageKey, target?: SearchNavigationTarget): void }): JSX.Element {
  const auth = useAuth();
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  const search = useQuery({
    queryKey: ["global-search", debouncedQuery],
    queryFn: () => invokeApi<GlobalSearchResult[]>("search.global", auth.token ?? undefined, { query: debouncedQuery }),
    enabled: auth.has("search.global") && debouncedQuery.length >= 2
  });

  const hasSearchText = query.trim().length >= 2;
  const results = search.data ?? [];

  return (
    <section className="border-b border-line bg-white p-3">
      <div className="relative">
        <Search size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="h-10 w-full rounded-lg border border-line bg-slate-50 pr-9 pl-3 text-sm font-semibold outline-none transition focus:border-accent focus:bg-white focus:ring-2 focus:ring-blue-100"
          placeholder="بحث عام"
          aria-label="بحث عام"
        />
        {search.isFetching && hasSearchText && (
          <Loader2 size={15} className="absolute left-3 top-1/2 -translate-y-1/2 animate-spin text-slate-400" />
        )}
      </div>

      {hasSearchText && (
        <div className="mt-2 max-h-72 overflow-auto rounded-lg border border-line bg-white shadow-sm">
          {search.isError && (
            <div className="px-3 py-2 text-xs font-bold text-red-600">تعذر تنفيذ البحث.</div>
          )}
          {!search.isFetching && !search.isError && results.length === 0 && (
            <div className="px-3 py-2 text-xs font-bold text-slate-500">لا توجد نتائج.</div>
          )}
          {results.map((result) => (
            <button
              key={result.id}
              type="button"
              className="block w-full border-b border-line px-3 py-2 text-right transition last:border-b-0 hover:bg-slate-50"
              onClick={() => {
                const target = buildSearchNavigationTarget(result);
                onNavigate(target.page, target);
                setQuery("");
              }}
            >
              <span className="block truncate text-sm font-black text-ink">{result.title}</span>
              {result.subtitle && <span className="mt-0.5 block truncate text-xs font-semibold text-slate-500">{result.subtitle}</span>}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

function buildSearchNavigationTarget(result: GlobalSearchResult): SearchNavigationTarget {
  return {
    page: resolveSearchRoute(result.route, result.entityType),
    route: result.route,
    entityType: result.entityType,
    entityId: result.entityId,
    title: result.title,
    subtitle: result.subtitle,
    metadata: result.metadata,
    nonce: Date.now()
  };
}

function resolveSearchRoute(route: string, entityType: string): PageKey {
  const knownRoutes = new Set<PageKey>([
    "dashboard",
    "orders",
    "customers",
    "projects",
    "vehicles",
    "drivers",
    "grades",
    "mixtures",
    "cement",
    "accountant",
    "vehicle-report",
    "pump-report",
    "rental-report",
    "economic-feasibility",
    "cement-report",
    "maintenance",
    "leased-out",
    "templates",
    "pump-types",
    "delegates",
    "cast-elements",
    "users",
    "settings",
    "legacy-import"
  ]);
  if (knownRoutes.has(route as PageKey)) {
    return route as PageKey;
  }

  const entityRoutes: Record<string, PageKey> = {
    orders: "orders",
    delivery_tickets: "orders",
    customers: "customers",
    projects: "projects",
    vehicles: "vehicles",
    drivers: "drivers",
    cement_stock_movements: "cement",
    cement_purchases: "cement",
    print_templates: "templates"
  };
  return entityRoutes[entityType] ?? "dashboard";
}
