import { useState } from "react";
import { Layout, type PageKey, type SearchNavigationTarget } from "./components/Layout";
import { OilChangeToastNotifier } from "./components/OilChangeToastNotifier";
import { useAuth } from "./lib/auth";
import { AccountantReportPage } from "./pages/AccountantReportPage";
import { CementReportPage } from "./pages/CementReportPage";
import { CementStockPage } from "./pages/CementStockPage";
import { ConcreteGradesPage } from "./pages/ConcreteGradesPage";
import { MixturesPage } from "./pages/MixturesPage";
import { CastElementsPage } from "./pages/CastElementsPage";
import { CustomersPage } from "./pages/CustomersPage";
import { DashboardPage } from "./pages/DashboardPage";
import { DelegatesPage } from "./pages/DelegatesPage";
import { DriversPage } from "./pages/DriversPage";
import { LoginPage } from "./pages/LoginPage";
import { StartupModePage } from "./pages/StartupModePage";
import { MaintenancePage } from "./pages/MaintenancePage";
import { OrdersPage } from "./pages/OrdersPage";
import { PrintTemplatesPage } from "./pages/PrintTemplatesPage";
import { ProjectsPage } from "./pages/ProjectsPage";
import { PumpTypesPage } from "./pages/PumpTypesPage";
import { PumpReportPage } from "./pages/PumpReportPage";
import { RentalReportPage } from "./pages/RentalReportPage";
import { EconomicFeasibilityPage } from "./pages/EconomicFeasibilityPage";
import { SettingsPage } from "./pages/SettingsPage";
import { UsersRolesPage } from "./pages/UsersRolesPage";
import { VehiclesPage } from "./pages/VehiclesPage";
import { VehicleReportPage } from "./pages/VehicleReportPage";
import { LegacyImportPage } from "./pages/LegacyImportPage";
import { VehicleRentalsPage } from "./pages/VehicleRentalsPage";

export function App(): JSX.Element {
  const auth = useAuth();
  const [runtimeReady, setRuntimeReady] = useState(false);
  const [page, setPage] = useState<PageKey>("dashboard");
  const [searchNavigationTarget, setSearchNavigationTarget] = useState<SearchNavigationTarget | null>(null);

  const handlePageChange = (nextPage: PageKey, target?: SearchNavigationTarget): void => {
    setPage(nextPage);
    setSearchNavigationTarget(target ?? null);
  };

  if (!runtimeReady) {
    return <StartupModePage onReady={() => setRuntimeReady(true)} />;
  }

  if (!auth.token) {
    return <LoginPage />;
  }

  return (
    <>
      <Layout page={page} onPageChange={handlePageChange}>
        {page === "dashboard" && <DashboardPage />}
        {page === "orders" && <OrdersPage navigationTarget={searchNavigationTarget} />}
        {page === "customers" && <CustomersPage />}
        {page === "projects" && <ProjectsPage />}
        {page === "vehicles" && <VehiclesPage />}
        {page === "drivers" && <DriversPage />}
        {page === "grades" && <ConcreteGradesPage />}
        {page === "mixtures" && <MixturesPage />}
        {page === "cement" && <CementStockPage />}
        {page === "pump-types" && <PumpTypesPage />}
        {page === "delegates" && <DelegatesPage />}
        {page === "cast-elements" && <CastElementsPage />}
        {page === "accountant" && <AccountantReportPage />}
        {page === "vehicle-report" && <VehicleReportPage />}
        {page === "pump-report" && <PumpReportPage />}
        {page === "rental-report" && <RentalReportPage />}
        {page === "economic-feasibility" && <EconomicFeasibilityPage />}
        {page === "cement-report" && <CementReportPage />}
        {page === "maintenance" && <MaintenancePage />}
        {page === "leased-out" && <VehicleRentalsPage />}
        {page === "templates" && <PrintTemplatesPage />}
        {page === "users" && <UsersRolesPage />}
        {page === "settings" && <SettingsPage />}
        {page === "legacy-import" && <div className="p-8"><div className="text-2xl font-bold mb-4">استيراد البيانات القديمة</div><LegacyImportPage /></div>}
      </Layout>
      <OilChangeToastNotifier />
    </>
  );
}
