import {
  BarChart3,
  Boxes,
  Calculator,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  FileText,
  Gauge,
  History,
  Loader2,
  Landmark,
  Keyboard,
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
import defaultBrandLogoUrl from "../assets/ready-mix-logo.png?inline";
import type { PermissionCode } from "@ready-mix/domain";
import { cn } from "../lib/cn";
import { useAuth } from "../lib/auth";
import { canAccessPage, type PageKey } from "../lib/pageAccess";
import { invokeApi, apiClient } from "../lib/api";
import { getSharedLanClient, type ConnectionStatus, type ConnectionState } from "../services/lanClient";
import type { GlobalSearchResult, RuntimeState } from "../lib/types";
import type { FleetAlert } from "../pages/fleet/types";
import { Modal } from "./ui";
import { APP_SHORTCUT_EVENT, isEditableShortcutTarget, resolveAppShortcut } from "../lib/keyboardShortcuts";

export type { PageKey } from "../lib/pageAccess";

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
  anyPermissions?: PermissionCode[];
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
  { type: "item", key: "dashboard", label: "الرئيسية", icon: Gauge, permission: "ui.dashboard" },
  { type: "item", key: "orders", label: "التشغيل اليومي", icon: ClipboardList, permission: "ui.orders" },
  { type: "item", key: "cement", label: "حركة الإسمنت", icon: Landmark, permission: "ui.cement" },
  { type: "item", key: "maintenance", label: "الصيانة والزيت", icon: Wrench, permission: "ui.maintenance" },
  { type: "item", key: "fleet-assets", label: "أصول وأسطول الشركة", icon: Boxes, permission: "ui.fleet_assets" },
  { type: "item", key: "leased-out", label: "تأجير الآليات للغير", icon: Truck, permission: "ui.leased_out" },
  {
    type: "group",
    groupKey: "definitions",
    label: "البيانات الأساسية",
    icon: Users,
    items: [
      { type: "item", key: "customers", label: "الزبائن", icon: Users, permission: "ui.customers" },
      { type: "item", key: "projects", label: "المشاريع", icon: Landmark, permission: "ui.projects" },
      { type: "item", key: "vehicles", label: "السيارات", icon: Truck, permission: "ui.vehicles" },
      { type: "item", key: "drivers", label: "السائقون", icon: Users, permission: "ui.drivers" },
      { type: "item", key: "grades", label: "العيارات", icon: BarChart3, permission: "ui.grades" },
      { type: "item", key: "mixtures", label: "الخلطات", icon: ClipboardList, permission: "ui.mixtures" }
    ]
  },
  {
    type: "group",
    groupKey: "reports",
    label: "تقارير الإنتاج",
    icon: BarChart3,
    items: [
      { type: "item", key: "accountant", label: "تقرير الإنتاج المرحّل", icon: FileText, permission: "ui.accountant_report" },
      { type: "item", key: "delegate-report", label: "تقرير المندوبين", icon: Users, permission: "ui.delegate_report" },
      { type: "item", key: "vehicle-report", label: "تقرير السيارات", icon: Truck, permission: "ui.vehicle_report" },
      { type: "item", key: "pump-report", label: "تقرير المضخات", icon: BarChart3, permission: "ui.pump_report" },
      { type: "item", key: "rental-report", label: "تقرير المستأجرات", icon: FileText, permission: "ui.rental_report" },
      { type: "item", key: "cement-report", label: "تقرير الإسمنت", icon: Landmark, permission: "ui.cement_report" },
      { type: "item", key: "orders-report", label: "تقرير الطلبيات", icon: ClipboardList, permission: "ui.orders_report" },
      { type: "item", key: "tickets-report", label: "تقرير الإيصالات", icon: FileText, permission: "ui.tickets_report" },
      { type: "item", key: "economic-feasibility", label: "الجدوى الاقتصادية الشهرية", icon: Calculator, permission: "ui.economic_feasibility" }
    ]
  },
  {
    type: "group",
    groupKey: "settings",
    label: "الإعدادات والنظام",
    icon: Settings,
    items: [
      { type: "item", key: "templates", label: "قوالب الطباعة", icon: Printer, permission: "ui.print_templates" },
      { type: "item", key: "pump-types", label: "أنواع الصب", icon: Landmark, permission: "ui.pump_types" },
      { type: "item", key: "delegates", label: "المعتمدون/المندوبون", icon: Users, permission: "ui.delegates" },
      { type: "item", key: "cast-elements", label: "العناصر المصبوبة", icon: Landmark, permission: "ui.cast_elements" },
      { type: "item", key: "users", label: "المستخدمون والصلاحيات", icon: Shield, permission: "ui.users_roles" },
      { type: "item", key: "legacy-import", label: "استيراد البيانات", icon: ClipboardList, permission: "ui.legacy_import" },
      { type: "item", key: "network", label: "الشبكة والأجهزة", icon: Settings, permission: "ui.network" },
      { type: "item", key: "deletion-log", label: "سجل المحذوفات", icon: History, permission: "ui.deletion_log" },
      { type: "item", key: "settings", label: "إعدادات النظام", icon: Settings, permission: "ui.settings" }
    ]
  }
];

import { ConnectionStatusBar } from "./ConnectionStatusBar";
import { NetworkActivityIndicator } from "./NetworkActivityIndicator";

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
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    definitions: false,
    reports: false,
    settings: false
  });

  const [isConnected, setIsConnected] = useState(true);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>("CONNECTED");
  const [serverName, setServerName] = useState("");
  const mode = apiClient.getMode();

  const fleetAlerts = useQuery({
    queryKey: ["fleet-alerts", "default"],
    queryFn: () => invokeApi<FleetAlert[]>("fleet.alerts", auth.token ?? undefined, {}),
    enabled: auth.has("fleet.assets.view"),
    staleTime: 60_000
  });
  const fleetAlertCount = fleetAlerts.data?.length ?? 0;

  useEffect(() => {
    if (mode !== "CLIENT") {
      setIsConnected(true);
      setConnectionStatus("CONNECTED");
      setServerName("");
      return;
    }

    const client = getSharedLanClient();
    const updateFromState = (state: ConnectionState) => {
      setConnectionStatus(state.status);
      setIsConnected(
        state.status === "CONNECTED" ||
        state.status === "MAINTENANCE" ||
        state.status === "CONNECTING" ||
        state.status === "RECONNECTING"
      );
      setServerName(state.server?.serverName || "");
    };

    updateFromState(client.getState());
    const unsubscribe = client.subscribe(updateFromState);
    const interval = setInterval(() => {
      void client.refreshConnectionState();
    }, 12000);

    return () => {
      unsubscribe();
      clearInterval(interval);
    };
  }, [mode]);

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

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent): void => {
      const command = resolveAppShortcut({
        key: event.key,
        code: event.code,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        shiftKey: event.shiftKey,
        altKey: event.altKey,
        repeat: event.repeat,
        isEditing: isEditableShortcutTarget(event.target),
        hasOpenDialog: Boolean(document.querySelector('[role="dialog"][aria-modal="true"]'))
      });
      if (!command) return;

      if (command.type === "navigate") {
        if (!canAccessPage(auth.user?.permissions ?? [], command.page, auth.isAdmin)) return;
        event.preventDefault();
        onPageChange(command.page);
        return;
      }
      if (command.type === "focus-search") {
        if (!auth.has("search.global")) return;
        event.preventDefault();
        setIsMenuOpen(true);
        setIsCollapsed(false);
        window.setTimeout(() => document.querySelector<HTMLInputElement>('[data-global-search="true"]')?.focus(), 0);
        return;
      }
      if (command.type === "create-record") {
        event.preventDefault();
        window.dispatchEvent(new CustomEvent(APP_SHORTCUT_EVENT));
        return;
      }

      event.preventDefault();
      setShortcutsOpen(true);
    };

    document.addEventListener("keydown", handleShortcut);
    return () => document.removeEventListener("keydown", handleShortcut);
  }, [auth, onPageChange]);

  const modeLabels: Record<string, string> = {
    LOCAL: "تشغيل محلي مستقل",
    SERVER: "وضع السيرفر الرئيسي",
    CLIENT: "وضع العميل المتصل",
    UNSET: "غير محدد"
  };

  const modeBadgeColors: Record<string, string> = {
    LOCAL: "bg-slate-100 text-slate-700 border-slate-200",
    SERVER: "bg-blue-50 text-blue-700 border-blue-200",
    CLIENT: "bg-emerald-50 text-emerald-700 border-emerald-200",
    UNSET: "bg-amber-50 text-amber-700 border-amber-200"
  };

  return (
    <div className="flex h-screen bg-transparent text-ink">
      <aside
        className={cn(
          "relative z-30 flex shrink-0 flex-col border-l border-slate-200/80 bg-white/95 shadow-[-12px_0_35px_-30px_rgba(15,23,42,0.5)] backdrop-blur-xl transition-[width] duration-300",
          !isMenuOpen ? "w-0 overflow-hidden border-l-0" : isCollapsed ? "w-[76px]" : "w-[272px]"
        )}
      >
        <div className="flex h-[72px] items-center justify-between border-b border-slate-200/80 px-3">
          <div className="flex min-w-0 items-center gap-2 overflow-hidden">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-50 to-amber-50 ring-1 ring-blue-100">
              <img src={defaultBrandLogoUrl} alt="شعار Talabat Ready Mix" className="h-10 w-10 object-contain" />
            </div>
            {!isCollapsed && (
              <div className="overflow-hidden whitespace-nowrap">
                <div className="text-[15px] font-black tracking-tight text-slate-950">إدارة الخرسانة</div>
                <div className="text-[10px] font-extrabold tracking-wide text-blue-700">TALABAT READY MIX</div>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            title={isCollapsed ? "توسيع" : "تصغير"}
            aria-label={isCollapsed ? "توسيع القائمة الجانبية" : "تصغير القائمة الجانبية"}
          >
            {isCollapsed ? <ChevronLeft size={18} /> : <ChevronRight size={18} />}
          </button>
        </div>

        {!isCollapsed && auth.has("search.global") && <GlobalSearchBox onNavigate={onPageChange} />}

        <nav className="flex flex-1 flex-col justify-start overflow-x-hidden overflow-y-auto p-2.5" aria-label="التنقل الرئيسي">
          {navEntries.map((entry) => {
            if (entry.type === "item") {
              if (!canAccessPage(auth.user?.permissions ?? [], entry.key, auth.isAdmin)) return null;
              if (entry.anyPermissions && !entry.anyPermissions.some((permission) => auth.has(permission))) return null;
              const Icon = entry.icon;
              const isActive = page === entry.key;
              return (
                <button
                  key={entry.key}
                  type="button"
                  onClick={() => onPageChange(entry.key)}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "relative flex w-full items-center gap-3 rounded-xl transition-[transform,background-color,color,box-shadow] duration-150 active:translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1",
                    isCollapsed ? "mb-0.5 min-h-10 justify-center px-0" : "mb-1 min-h-11 px-4 text-right",
                    isActive ? "bg-gradient-to-l from-blue-700 to-blue-600 text-white shadow-md shadow-blue-900/15" : "text-slate-600 hover:bg-slate-100 hover:text-slate-950"
                  )}
                  title={isCollapsed ? entry.label : undefined}
                >
                  <Icon size={isCollapsed ? 20 : 18} className={cn("shrink-0", isActive ? "text-white" : "text-slate-400")} />
                  {!isCollapsed && <span className="text-sm font-bold whitespace-nowrap">{entry.label}</span>}
                  {entry.key === "fleet-assets" && fleetAlertCount > 0 && (
                    isCollapsed
                      ? <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-amber-500" aria-label={`${fleetAlertCount} تنبيه أسطول`} />
                      : <span className={cn("mr-auto inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-black", isActive ? "bg-white text-blue-700" : "bg-amber-100 text-amber-800")}>{fleetAlertCount}</span>
                  )}
                </button>
              );
            } else {
              // Group type
              const visibleItems = entry.items.filter(
                (item) => canAccessPage(auth.user?.permissions ?? [], item.key, auth.isAdmin)
              );
              if (visibleItems.length === 0) return null;

              const Icon = entry.icon;
              const isOpen = openGroups[entry.groupKey];
              const hasActiveChild = entry.items.some((item) => item.key === page);

              return (
                <div key={entry.groupKey} className={isCollapsed ? "mb-0.5" : "mb-1.5"}>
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
                    aria-expanded={isOpen}
                    aria-controls={`nav-group-${entry.groupKey}`}
                    className={cn(
                      "flex w-full items-center justify-between rounded-xl transition-[background-color,color] duration-150 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                      isCollapsed ? "min-h-10 justify-center px-0" : "min-h-11 px-4",
                      hasActiveChild && !isOpen ? "bg-slate-100/70 text-slate-800" : "text-slate-500"
                    )}
                    title={isCollapsed ? entry.label : undefined}
                  >
                    <div className="flex items-center gap-3">
                      <Icon size={isCollapsed ? 20 : 18} className={cn("shrink-0 text-slate-400", hasActiveChild && "text-accent")} />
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
                    <div id={`nav-group-${entry.groupKey}`} className="mr-5 mt-1 space-y-1 border-r border-blue-100 pr-2 animate-fade-in">
                      {visibleItems.map((item) => {
                        const SubIcon = item.icon;
                        const isSubActive = page === item.key;
                        return (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => onPageChange(item.key)}
                            aria-current={isSubActive ? "page" : undefined}
                            className={cn(
                              "flex min-h-10 w-full items-center gap-3 rounded-lg px-3 py-2 text-right transition-all duration-150 active:translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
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

        <div className="border-t border-slate-200/80 p-3">
          {!isCollapsed && (
            <div className="mb-3 rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-50 to-blue-50/60 p-3.5 text-sm animate-fade-in">
              <div className="font-black truncate text-ink">{auth.user?.displayName}</div>
              <div className="text-[10px] uppercase font-bold text-slate-400 truncate tracking-tight">{auth.user?.username}</div>
            </div>
          )}
          <button
            type="button"
            onClick={auth.logout}
            className={cn(
              "flex min-h-11 w-full items-center gap-2 rounded-xl border border-slate-200 bg-white text-sm font-bold transition hover:border-red-200 hover:bg-red-50 hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500",
              isCollapsed ? "justify-center px-0" : "justify-center px-3"
            )}
            title={isCollapsed ? "تسجيل خروج" : undefined}
          >
            <LogOut size={18} className="shrink-0" />
            {!isCollapsed && <span className="whitespace-nowrap">تسجيل خروج</span>}
          </button>
        </div>
      </aside>

      <main className="flex h-screen min-w-0 flex-1 flex-col overflow-hidden bg-transparent">
        <ConnectionStatusBar />
        <NetworkActivityIndicator />
        <header className="flex h-[72px] shrink-0 items-center justify-between border-b border-slate-200/80 bg-white/85 px-5 shadow-sm backdrop-blur-xl">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setIsMenuOpen(!isMenuOpen)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:border-blue-200 hover:bg-blue-50 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              title={isMenuOpen ? "إخفاء القائمة الجانبية" : "إظهار القائمة الجانبية"}
              aria-label={isMenuOpen ? "إخفاء القائمة الجانبية" : "إظهار القائمة الجانبية"}
            >
              <Menu size={18} />
            </button>
            <div>
              <div className="text-[10px] font-extrabold tracking-wider text-slate-400">مساحة العمل</div>
              <h1 className="text-base font-black tracking-tight text-slate-950">
                {navEntries.flatMap(entry => entry.type === "group" ? entry.items : [entry]).find(item => item.key === page)?.label || "الرئيسية"}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setShortcutsOpen(true)}
              className="flex h-9 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs font-black text-slate-600 shadow-sm transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              title="اختصارات لوحة المفاتيح (F1)"
              aria-label="عرض اختصارات لوحة المفاتيح"
            >
              <Keyboard size={16} />
              <span className="hidden xl:inline">الاختصارات</span>
              <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px]">F1</kbd>
            </button>

            {/* Mode badge */}
            <div className={`flex min-h-8 items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold ${modeBadgeColors[mode] ?? modeBadgeColors.UNSET}`}>
              <span className={`h-2 w-2 rounded-full ${
                mode === "CLIENT"
                  ? connectionStatus === "CONNECTED"
                    ? "bg-emerald-500 animate-pulse"
                    : connectionStatus === "CONNECTING" || connectionStatus === "RECONNECTING"
                    ? "bg-amber-500 animate-spin"
                    : "bg-red-500"
                  : "bg-blue-500"
              }`} />
              <span>{modeLabels[mode] || mode}</span>
            </div>

            {/* Connection Status */}
            {mode === "CLIENT" && (
              <span className={`text-[11px] font-bold ${
                connectionStatus === "CONNECTED"
                  ? "text-emerald-600"
                  : connectionStatus === "CONNECTING" || connectionStatus === "RECONNECTING"
                  ? "text-amber-600"
                  : "text-red-600"
              }`}>
                {connectionStatus === "CONNECTED"
                  ? "متصل بالشبكة"
                  : connectionStatus === "CONNECTING" || connectionStatus === "RECONNECTING"
                  ? "جاري استعادة الاتصال..."
                  : "منقطع عن السيرفر"}
              </span>
            )}
            {mode === "SERVER" && (
              <span className="text-[11px] font-bold text-blue-600">
                السيرفر نشط
              </span>
            )}
            {mode === "LOCAL" && (
              <span className="text-[11px] font-bold text-slate-500">
                قاعدة بيانات محلية
              </span>
            )}

            <div className="h-4 w-px bg-slate-200" />

            {/* Current user chip */}
            <div className="flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-100 to-slate-100 text-xs font-black text-blue-800 ring-1 ring-blue-200/70">
                {auth.user?.displayName?.charAt(0) || "م"}
              </div>
              <div className="hidden md:block text-right">
                <div className="text-xs font-black text-slate-800 leading-none">{auth.user?.displayName}</div>
                <span className="text-[10px] font-bold text-slate-400 leading-none">{auth.user?.username}</span>
              </div>
            </div>
          </div>
        </header>

        <div className="flex-1 overflow-auto p-4 lg:p-6">
          <div className="mx-auto w-full max-w-[1680px] border-0 animate-fade-in">
            {children}
          </div>
        </div>
      </main>

      <Modal title="اختصارات لوحة المفاتيح" open={shortcutsOpen} onClose={() => setShortcutsOpen(false)}>
        <div className="space-y-5 text-sm" dir="rtl">
          <p className="font-semibold text-slate-600">تعمل الاختصارات داخل نافذة البرنامج فقط، وتحترم صلاحيات الواجهات المحددة للمستخدم.</p>
          <ShortcutSection
            title="الأوامر السريعة"
            items={[
              ["Ctrl + K", "الانتقال إلى البحث العام"],
              ["Ctrl + N", "إضافة سجل جديد في الصفحة الحالية (الطلبيات والبيانات الأساسية)"],
              ["F1 أو Ctrl + /", "عرض دليل الاختصارات"],
              ["Ctrl + ,", "فتح إعدادات النظام"],
              ["Ctrl + Shift + U", "فتح المستخدمين والصلاحيات"]
            ]}
          />
          <ShortcutSection
            title="التنقل السريع"
            items={[
              ["Ctrl + 1", "الرئيسية"],
              ["Ctrl + 2", "التشغيل اليومي"],
              ["Ctrl + 3", "الزبائن"],
              ["Ctrl + 4", "المشاريع"],
              ["Ctrl + 5", "السيارات"],
              ["Ctrl + 6", "حركة الإسمنت"],
              ["Ctrl + 7", "الصيانة والزيت"],
              ["Ctrl + 8", "أصول وأسطول الشركة"],
              ["Ctrl + 9", "تقرير الإنتاج المرحّل"]
            ]}
          />
        </div>
      </Modal>
    </div>
  );
}

function ShortcutSection({ title, items }: { title: string; items: Array<[string, string]> }): JSX.Element {
  return (
    <section>
      <h3 className="mb-2 font-black text-slate-900">{title}</h3>
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {items.map(([keys, label]) => (
          <div key={keys} className="flex items-center justify-between gap-4 border-b border-slate-100 px-4 py-3 last:border-b-0">
            <span className="font-semibold text-slate-600">{label}</span>
            <kbd className="shrink-0 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 font-mono text-xs font-black text-slate-800 shadow-sm">{keys}</kbd>
          </div>
        ))}
      </div>
    </section>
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
    <section className="relative border-b border-slate-200/80 bg-white p-3">
      <div className="relative">
        <Search size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          data-global-search="true"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="min-h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pr-9 pl-3 text-sm font-semibold shadow-inner outline-none transition focus:border-accent focus:bg-white focus:ring-2 focus:ring-blue-100"
          placeholder="بحث عام"
          aria-label="بحث عام"
        />
        {search.isFetching && hasSearchText && (
          <Loader2 size={15} className="absolute left-3 top-1/2 -translate-y-1/2 animate-spin text-slate-400" />
        )}
      </div>

      {hasSearchText && (
        <div className="absolute inset-x-3 top-[calc(100%-4px)] z-50 mt-1 max-h-72 overflow-auto rounded-xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10">
          {search.isError && (
            <div className="px-3 py-2 text-xs font-bold text-red-600">تعذر تنفيذ البحث.</div>
          )}
          {!search.isFetching && !search.isError && results.length === 0 && (
            <div className="px-3 py-2 text-xs font-bold text-slate-500">لا توجد نتائج.</div>
          )}
          {results.filter((result) => canAccessPage(auth.user?.permissions ?? [], resolveSearchRoute(result.route, result.entityType), auth.isAdmin)).map((result) => (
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
    "cement-report",
    "orders-report",
    "tickets-report",
    "maintenance",
    "fleet-assets",
    "leased-out",
    "templates",
    "pump-types",
    "delegates",
    "cast-elements",
    "users",
    "settings",
    "legacy-import",
    "network",
    "deletion-log"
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
