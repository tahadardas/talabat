import { lazy, Suspense, useState } from "react";
import { Layout, type PageKey, type SearchNavigationTarget } from "./components/Layout";
import { OilChangeToastNotifier } from "./components/OilChangeToastNotifier";
import { PairingRequestNotifier } from "./components/PairingRequestNotifier";
import { useAuth } from "./lib/auth";
import { LoginPage } from "./pages/LoginPage";
import { StartupModePage } from "./pages/StartupModePage";
import { ForceChangePasswordPage } from "./pages/ForceChangePasswordPage";
import { canAccessPage, firstAccessiblePage } from "./lib/pageAccess";
import { Shield } from "lucide-react";

const AccountantReportPage = lazy(() => import("./pages/AccountantReportPage").then((module) => ({ default: module.AccountantReportPage })));
const DelegateReportPage = lazy(() => import("./pages/DelegateReportPage").then((module) => ({ default: module.DelegateReportPage })));
const CementReportPage = lazy(() => import("./pages/CementReportPage").then((module) => ({ default: module.CementReportPage })));
const CementStockPage = lazy(() => import("./pages/CementStockPage").then((module) => ({ default: module.CementStockPage })));
const ConcreteGradesPage = lazy(() => import("./pages/ConcreteGradesPage").then((module) => ({ default: module.ConcreteGradesPage })));
const MixturesPage = lazy(() => import("./pages/MixturesPage").then((module) => ({ default: module.MixturesPage })));
const CastElementsPage = lazy(() => import("./pages/CastElementsPage").then((module) => ({ default: module.CastElementsPage })));
const CustomersPage = lazy(() => import("./pages/CustomersPage").then((module) => ({ default: module.CustomersPage })));
const DashboardPage = lazy(() => import("./pages/DashboardPage").then((module) => ({ default: module.DashboardPage })));
const DelegatesPage = lazy(() => import("./pages/DelegatesPage").then((module) => ({ default: module.DelegatesPage })));
const DriversPage = lazy(() => import("./pages/DriversPage").then((module) => ({ default: module.DriversPage })));
const MaintenancePage = lazy(() => import("./pages/MaintenancePage").then((module) => ({ default: module.MaintenancePage })));
const OrdersPage = lazy(() => import("./pages/OrdersPage").then((module) => ({ default: module.OrdersPage })));
const PrintTemplatesPage = lazy(() => import("./pages/PrintTemplatesPage").then((module) => ({ default: module.PrintTemplatesPage })));
const ProjectsPage = lazy(() => import("./pages/ProjectsPage").then((module) => ({ default: module.ProjectsPage })));
const PumpTypesPage = lazy(() => import("./pages/PumpTypesPage").then((module) => ({ default: module.PumpTypesPage })));
const PumpReportPage = lazy(() => import("./pages/PumpReportPage").then((module) => ({ default: module.PumpReportPage })));
const RentalReportPage = lazy(() => import("./pages/RentalReportPage").then((module) => ({ default: module.RentalReportPage })));
const OrdersReportPage = lazy(() => import("./pages/OrdersReportPage").then((module) => ({ default: module.OrdersReportPage })));
const TicketsReportPage = lazy(() => import("./pages/TicketsReportPage").then((module) => ({ default: module.TicketsReportPage })));
const SettingsPage = lazy(() => import("./pages/SettingsPage").then((module) => ({ default: module.SettingsPage })));
const UsersRolesPage = lazy(() => import("./pages/UsersRolesPage").then((module) => ({ default: module.UsersRolesPage })));
const NetworkSettingsPage = lazy(() => import("./pages/NetworkSettingsPage").then((module) => ({ default: module.NetworkSettingsPage })));
const VehiclesPage = lazy(() => import("./pages/VehiclesPage").then((module) => ({ default: module.VehiclesPage })));
const VehicleReportPage = lazy(() => import("./pages/VehicleReportPage").then((module) => ({ default: module.VehicleReportPage })));
const LegacyImportPage = lazy(() => import("./pages/LegacyImportPage").then((module) => ({ default: module.LegacyImportPage })));
const VehicleRentalsPage = lazy(() => import("./pages/VehicleRentalsPage").then((module) => ({ default: module.VehicleRentalsPage })));
const FleetAssetsPage = lazy(() => import("./pages/FleetAssetsPage").then((module) => ({ default: module.FleetAssetsPage })));
const EconomicFeasibilityPage = lazy(() => import("./pages/EconomicFeasibilityPage").then((module) => ({ default: module.EconomicFeasibilityPage })));
const DeletionLogPage = lazy(() => import("./pages/DeletionLogPage").then((module) => ({ default: module.DeletionLogPage })));

export function App(): JSX.Element {
  const auth = useAuth();
  const [runtimeReady, setRuntimeReady] = useState(false);
  const [runtimeSetupRequested, setRuntimeSetupRequested] = useState(false);
  const [page, setPage] = useState<PageKey>("dashboard");
  const [searchNavigationTarget, setSearchNavigationTarget] = useState<SearchNavigationTarget | null>(null);

  const handlePageChange = (nextPage: PageKey, target?: SearchNavigationTarget): void => {
    if (!canAccessPage(auth.user?.permissions ?? [], nextPage, auth.isAdmin)) return;
    setPage(nextPage);
    setSearchNavigationTarget(target ?? null);
  };

  if (!runtimeReady) {
    return (
      <StartupModePage
        forceSetup={runtimeSetupRequested}
        onReady={() => {
          setRuntimeSetupRequested(false);
          setRuntimeReady(true);
        }}
      />
    );
  }

  if (!auth.token) {
    return (
      <LoginPage
        onChangeConnection={() => {
          setRuntimeSetupRequested(true);
          setRuntimeReady(false);
        }}
      />
    );
  }

  if (auth.user?.mustChangePassword) {
    return <ForceChangePasswordPage />;
  }

  const accessiblePage = canAccessPage(auth.user?.permissions ?? [], page, auth.isAdmin)
    ? page
    : firstAccessiblePage(auth.user?.permissions ?? [], auth.isAdmin);

  if (!accessiblePage) {
    return (
      <main className="flex h-full items-center justify-center bg-slate-100 p-6" dir="rtl">
        <section className="max-w-lg rounded-3xl border border-amber-200 bg-white p-8 text-center shadow-xl">
          <Shield className="mx-auto text-amber-500" size={42} />
          <h1 className="mt-4 text-xl font-black text-slate-950">لم تُحدَّد واجهات لهذا الحساب</h1>
          <p className="mt-2 text-sm font-semibold text-slate-600">اطلب من مدير النظام تحديد الواجهات المسموح لك برؤيتها، ثم أعد تسجيل الدخول.</p>
          <button type="button" onClick={auth.logout} className="mt-5 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-black text-white">تسجيل الخروج</button>
        </section>
      </main>
    );
  }

  return (
    <>
      <Suspense fallback={<div className="flex min-h-screen items-center justify-center text-sm font-semibold text-slate-600">جارٍ تحميل الصفحة…</div>}>
        <Layout page={accessiblePage} onPageChange={handlePageChange}>
          {accessiblePage === "dashboard" && <DashboardPage />}
          {accessiblePage === "orders" && <OrdersPage navigationTarget={searchNavigationTarget} />}
          {accessiblePage === "customers" && <CustomersPage />}
          {accessiblePage === "projects" && <ProjectsPage />}
          {accessiblePage === "vehicles" && <VehiclesPage />}
          {accessiblePage === "drivers" && <DriversPage />}
          {accessiblePage === "grades" && <ConcreteGradesPage />}
          {accessiblePage === "mixtures" && <MixturesPage />}
          {accessiblePage === "cement" && <CementStockPage />}
          {accessiblePage === "pump-types" && <PumpTypesPage />}
          {accessiblePage === "delegates" && <DelegatesPage />}
          {accessiblePage === "cast-elements" && <CastElementsPage />}
          {accessiblePage === "accountant" && <AccountantReportPage />}
          {accessiblePage === "delegate-report" && <DelegateReportPage />}
          {accessiblePage === "vehicle-report" && <VehicleReportPage />}
          {accessiblePage === "pump-report" && <PumpReportPage />}
          {accessiblePage === "rental-report" && <RentalReportPage />}
          {accessiblePage === "cement-report" && <CementReportPage />}
          {accessiblePage === "orders-report" && <OrdersReportPage />}
          {accessiblePage === "tickets-report" && <TicketsReportPage />}
          {accessiblePage === "maintenance" && <MaintenancePage />}
          {accessiblePage === "fleet-assets" && <FleetAssetsPage />}
          {accessiblePage === "economic-feasibility" && <EconomicFeasibilityPage />}
          {accessiblePage === "leased-out" && <VehicleRentalsPage />}
          {accessiblePage === "templates" && <PrintTemplatesPage />}
          {accessiblePage === "users" && <UsersRolesPage />}
          {accessiblePage === "settings" && <SettingsPage />}
          {accessiblePage === "network" && <NetworkSettingsPage />}
          {accessiblePage === "deletion-log" && <DeletionLogPage />}
          {accessiblePage === "legacy-import" && <div className="p-8"><div className="text-2xl font-bold mb-4">استيراد البيانات القديمة</div><LegacyImportPage /></div>}
        </Layout>
      </Suspense>
      <OilChangeToastNotifier />
      <PairingRequestNotifier onOpenNetwork={() => handlePageChange("network")} />
    </>
  );
}
