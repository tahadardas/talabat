import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Download, FileText, Printer, RefreshCw, X } from "lucide-react";
import { FilterPanel } from "../components/FilterPanel";
import { Button, Field, Input, PageTitle, Select } from "../components/ui";
import { invokeApi } from "../lib/api";
import { useAuth } from "../lib/auth";
import { cn } from "../lib/cn";
import type { AccountantReport, ConcreteGrade, Customer, Mixture, Project, PumpType } from "../lib/types";

const today = new Date().toISOString().slice(0, 10);

interface AccountantReportFilterData {
  customers: Customer[];
  projects: Project[];
  pumpTypes: PumpType[];
  concreteGrades: ConcreteGrade[];
  mixtures: Mixture[];
}

interface AccountantReportFilters {
  fromDate: string;
  toDate: string;
  customerId: string;
  projectId: string;
  pumpTypeId: string;
  materialKey: string;
}

export function AccountantReportPage(): JSX.Element {
  const auth = useAuth();
  const [orientation, setOrientation] = useState<"portrait" | "landscape">("portrait");
  const [filters, setFilters] = useState<AccountantReportFilters>({
    fromDate: today,
    toDate: today,
    customerId: "",
    projectId: "",
    pumpTypeId: "",
    materialKey: ""
  });
  const [actionError, setActionError] = useState<string | null>(null);

  const filterData = useQuery({
    queryKey: ["accountant-report-filters"],
    queryFn: () => invokeApi<AccountantReportFilterData>("reports.accountantFilters", auth.token ?? undefined),
    enabled: auth.has("reports.view")
  });

  const report = useQuery({
    queryKey: ["accountant-report", filters],
    queryFn: () => invokeApi<AccountantReport>("reports.accountant", auth.token ?? undefined, buildReportFilters(filters, orientation)),
    enabled: auth.has("reports.view")
  });

  const exportExcel = useMutation({
    mutationFn: () => invokeApi<string | null>("reports.exportExcel", auth.token ?? undefined, buildReportFilters(filters, orientation)),
    onMutate: () => setActionError(null),
    onSuccess: () => setActionError(null),
    onError: (mutationError) => setActionError((mutationError as Error).message)
  });
  const exportPdf = useMutation({
    mutationFn: () => invokeApi<string | null>("reports.exportPdf", auth.token ?? undefined, buildReportFilters(filters, orientation)),
    onMutate: () => setActionError(null),
    onSuccess: () => setActionError(null),
    onError: (mutationError) => setActionError((mutationError as Error).message)
  });
  const print = useMutation({
    mutationFn: () => invokeApi<boolean>("reports.print", auth.token ?? undefined, buildReportFilters(filters, orientation)),
    onMutate: () => setActionError(null),
    onSuccess: () => setActionError(null),
    onError: (mutationError) => setActionError((mutationError as Error).message)
  });

  const projects = useMemo(() => {
    const rows = filterData.data?.projects ?? [];
    return filters.customerId ? rows.filter((project) => project.customerId === filters.customerId) : rows;
  }, [filterData.data?.projects, filters.customerId]);

  const clearFilters = (): void => {
    setFilters({
      fromDate: today,
      toDate: today,
      customerId: "",
      projectId: "",
      pumpTypeId: "",
      materialKey: ""
    });
  };

  const data = report.data;

  return (
    <section>
      <PageTitle
        title="تقرير الإنتاج المرحّل"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-52">
              <Select
                value={orientation}
                onChange={(event) => setOrientation(event.target.value as "portrait" | "landscape")}
                className="h-9 text-xs font-bold"
                title="اتجاه صفحة الطباعة والمعاينة"
              >
                <option value="portrait">صفحة عامودية (A4)</option>
                <option value="landscape">صفحة أفقية (A4)</option>
              </Select>
            </div>
            <Button type="button" variant="secondary" loading={report.isFetching} onClick={() => void report.refetch()}>
              <RefreshCw size={16} className={report.isFetching ? "animate-spin" : ""} />
              تحديث
            </Button>
            {auth.has("reports.export_excel") && (
              <Button type="button" variant="secondary" loading={exportExcel.isPending} onClick={() => exportExcel.mutate()}>
                <Download size={16} />
                Excel
              </Button>
            )}
            {auth.has("reports.export_pdf") && (
              <Button type="button" variant="secondary" loading={exportPdf.isPending} onClick={() => exportPdf.mutate()}>
                <FileText size={16} />
                PDF
              </Button>
            )}
            {auth.has("reports.print") && (
              <Button type="button" loading={print.isPending} onClick={() => print.mutate()}>
                <Printer size={16} />
                طباعة
              </Button>
            )}
          </div>
        }
      />

      {actionError && <div className="mb-3 rounded-md bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{actionError}</div>}

      <FilterPanel
        className="section-panel mb-4"
        filtersActive={Boolean(
          filters.customerId || filters.projectId || filters.pumpTypeId || filters.materialKey || filters.fromDate !== today || filters.toDate !== today
        )}
      >
        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 xl:grid-cols-[repeat(4,minmax(170px,1fr))_auto]">
          <Field label="من تاريخ">
            <Input type="date" value={filters.fromDate} onChange={(event) => setFilters({ ...filters, fromDate: event.target.value })} />
          </Field>
          <Field label="إلى تاريخ">
            <Input type="date" value={filters.toDate} onChange={(event) => setFilters({ ...filters, toDate: event.target.value })} />
          </Field>
          <Field label="الزبون">
            <Select
              value={filters.customerId}
              onChange={(event) => setFilters({ ...filters, customerId: event.target.value, projectId: "" })}
            >
              <option value="">كل الزبائن</option>
              {(filterData.data?.customers ?? []).map((customer) => (
                <option key={customer.id} value={customer.id}>
                  {customer.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="المشروع">
            <Select value={filters.projectId} onChange={(event) => setFilters({ ...filters, projectId: event.target.value })}>
              <option value="">كل المشاريع</option>
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </Select>
          </Field>
          <Button type="button" variant="secondary" onClick={clearFilters}>
            <X size={16} />
            مسح
          </Button>
          <Field label="نوع الصب">
            <Select value={filters.pumpTypeId} onChange={(event) => setFilters({ ...filters, pumpTypeId: event.target.value })}>
              <option value="">كل الأنواع</option>
              {(filterData.data?.pumpTypes ?? []).map((pumpType) => (
                <option key={pumpType.id} value={pumpType.id}>
                  {pumpType.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="العيار/الخلطة">
            <Select value={filters.materialKey} onChange={(event) => setFilters({ ...filters, materialKey: event.target.value })}>
              <option value="">كل العيارات والخلطات</option>
              {(filterData.data?.concreteGrades ?? []).map((grade) => (
                <option key={grade.id} value={`grade:${grade.id}`}>
                  عيار {grade.name}
                </option>
              ))}
              {(filterData.data?.mixtures ?? []).map((mixture) => (
                <option key={mixture.id} value={`mixture:${mixture.id}`}>
                  خلطة {mixture.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="mt-3 text-xs font-semibold text-slate-500">الطلبيات المرحلة المعروضة: {data?.orders.length ?? 0}</div>
      </FilterPanel>

      <div className="overflow-auto rounded-lg border border-line bg-slate-100 p-4">
        <div
          className={cn(
            "mx-auto bg-white p-8 text-black shadow-sm transition-all",
            orientation === "portrait" ? "max-w-[850px]" : "min-w-[1120px] max-w-[1180px]"
          )}
          dir="rtl"
        >
          <ReportPaper report={data} fromDate={filters.fromDate} toDate={filters.toDate} orientation={orientation} />
        </div>
      </div>
    </section>
  );
}

function buildReportFilters(filters: AccountantReportFilters, orientation?: "portrait" | "landscape"): Record<string, string> {
  const payload: Record<string, string> = {
    fromDate: filters.fromDate,
    toDate: filters.toDate
  };
  if (orientation) payload.orientation = orientation;
  if (filters.customerId) payload.customerId = filters.customerId;
  if (filters.projectId) payload.projectId = filters.projectId;
  if (filters.pumpTypeId) payload.pumpTypeId = filters.pumpTypeId;
  if (filters.materialKey.startsWith("grade:")) payload.concreteGradeId = filters.materialKey.slice("grade:".length);
  if (filters.materialKey.startsWith("mixture:")) payload.mixtureId = filters.materialKey.slice("mixture:".length);
  return payload;
}

function ReportPaper({
  report,
  fromDate,
  toDate,
  orientation = "portrait"
}: {
  report?: AccountantReport;
  fromDate: string;
  toDate: string;
  orientation?: "portrait" | "landscape";
}): JSX.Element {
  const orders = report?.orders ?? [];
  const purchases = report?.cementPurchases ?? [];
  const reportDate = fromDate === toDate ? fromDate : `${fromDate} - ${toDate}`;
  const isPortrait = orientation === "portrait";

  return (
    <div className={cn("font-sans flex flex-col justify-between", isPortrait ? "min-h-[850px]" : "min-h-[620px]")}>
      <div>
        <header className="mb-4 grid grid-cols-[1fr_auto_1fr] items-center border-b-2 border-slate-900 pb-3">
          <div className="text-right text-sm leading-6">
            <div className="text-base font-black text-blue-900">{report?.companyNameAr ?? "شركة درياس للبيتون المجبول ومواد البناء"}</div>
            <div className="text-xs font-bold text-slate-500">إدارة وتشغيل الخرسانة الجاهزة</div>
          </div>
          <div className="text-center">
            <h2 className="text-xl font-black text-slate-900">تقرير الإنتاج المرحّل</h2>
            <div className="mt-1 inline-block rounded border border-slate-300 bg-slate-100 px-3 py-0.5 text-xs font-bold text-slate-700">{reportDate}</div>
          </div>
          <div className="text-left text-xs font-bold text-slate-500">
            <span className="rounded bg-slate-100 px-2.5 py-1">{isPortrait ? "صفحة عامودية (A4)" : "صفحة أفقية (A4)"}</span>
          </div>
        </header>

        <table className="w-full table-fixed border-collapse text-center text-xs md:text-sm">
          <thead>
            <tr className="bg-slate-100 text-slate-900">
              <ReportTh width={isPortrait ? "5%" : "4%"}>الرقم</ReportTh>
              <ReportTh width={isPortrait ? "20%" : "21%"}>اسم الزبون</ReportTh>
              <ReportTh width={isPortrait ? "9%" : "8%"}>الكمية م3</ReportTh>
              <ReportTh width="12%">العيار</ReportTh>
              <ReportTh width="10%">نوع الصب</ReportTh>
              <ReportTh width={isPortrait ? "16%" : "18%"}>المشروع</ReportTh>
              <ReportTh width={isPortrait ? "12%" : "13%"}>العنوان</ReportTh>
              <ReportTh width={isPortrait ? "8%" : "7%"}>المندوب</ReportTh>
              <ReportTh width={isPortrait ? "8%" : "7%"}>المصروف كغ</ReportTh>
            </tr>
          </thead>
          <tbody>
            {orders.map((order, index) => (
              <tr key={order.id} className="hover:bg-slate-50">
                <ReportTd className="font-extrabold">{index + 1}</ReportTd>
                <ReportTd className="text-right font-semibold">{order.customerName}</ReportTd>
                <ReportTd className="font-extrabold text-blue-950">{formatNumber(order.deliveredQuantityM3)}</ReportTd>
                <ReportTd>{order.concreteGradeName}</ReportTd>
                <ReportTd>{order.pumpType || "-"}</ReportTd>
                <ReportTd className="text-right">{order.projectName || order.projectArea || "-"}</ReportTd>
                <ReportTd className="text-right">{order.projectAddress || "-"}</ReportTd>
                <ReportTd>{order.delegateName || "-"}</ReportTd>
                <ReportTd className="font-extrabold text-blue-900">{formatNumber(order.cementConsumptionKg)}</ReportTd>
              </tr>
            ))}
            {orders.length === 0 && (
              <tr>
                <ReportTd colSpan={9} className="py-8 font-bold text-slate-500">لا توجد طلبيات مرحلة ضمن الفلاتر المحددة</ReportTd>
              </tr>
            )}
          </tbody>
        </table>

        <div className={cn("mt-6 grid gap-6", isPortrait ? "grid-cols-1 md:grid-cols-2" : "grid-cols-[1.15fr_1fr] gap-8")}>
          <div>
            <div className="mb-2 text-xs font-black text-blue-900">مشتريات الإسمنت خلال الفترة</div>
            <table className="w-full border-collapse text-center text-xs">
              <thead>
                <tr className="bg-slate-100 font-bold text-slate-900">
                  <ReportTh width="25%">رقم الفاتورة</ReportTh>
                  <ReportTh width="25%">التاريخ</ReportTh>
                  <ReportTh width="25%">الكمية (كغ)</ReportTh>
                  <ReportTh width="25%">المورد</ReportTh>
                </tr>
              </thead>
              <tbody>
                {purchases.map((purchase) => (
                  <tr key={purchase.id}>
                    <ReportTd>{purchase.invoiceNo}</ReportTd>
                    <ReportTd>{purchase.purchaseDate}</ReportTd>
                    <ReportTd className="font-extrabold">{formatNumber(purchase.quantityKg)}</ReportTd>
                    <ReportTd>{purchase.supplierName}</ReportTd>
                  </tr>
                ))}
                {purchases.length === 0 && (
                  <tr>
                    <ReportTd colSpan={4} className="py-4 text-slate-500">لا توجد مشتريات إسمنت ضمن التاريخ المحدد</ReportTd>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-2 gap-3 text-center text-xs font-bold">
            <SummaryBox label="مجموع الكميات (م3)" value={formatNumber(report?.totals.deliveredQuantityM3 ?? 0)} />
            <SummaryBox label="مجموع مصروف الإسمنت (كغ)" value={formatNumber(report?.totals.cementConsumptionKg ?? 0)} />
            <SummaryBox label="إجمالي الإسمنت الوارد (كغ)" value={formatNumber(report?.totals.cementPurchasesQuantityKg ?? 0)} />
            <SummaryBox label="رصيد الإسمنت (كغ)" value={formatNumber(report?.cementBalanceKg ?? 0)} />
            {report?.fleetCosts && (
              <>
                <SummaryBox label="وقود الأسطول" value={formatNumber(report.fleetCosts.fuelCost)} />
                <SummaryBox label="صيانة وقطع الأسطول" value={formatNumber(report.fleetCosts.maintenanceCost + report.fleetCosts.partsCost)} />
              </>
            )}
          </div>
        </div>
      </div>

      <div className="mt-8 grid grid-cols-2 gap-16 border-t-2 border-slate-900 pt-6 text-center text-sm font-black text-slate-900">
        <div>توقيع مسؤول الإنتاج</div>
        <div>توقيع المدير العام</div>
      </div>
    </div>
  );
}

function ReportTh({ children, width }: { children: ReactNode; width?: string }): JSX.Element {
  return (
    <th
      style={width ? { width } : undefined}
      className="border border-slate-400 px-2 py-2.5 font-bold text-slate-800"
    >
      {children}
    </th>
  );
}

function ReportTd({
  children,
  colSpan,
  className
}: {
  children: ReactNode;
  colSpan?: number;
  className?: string;
}): JSX.Element {
  return (
    <td
      className={cn("border border-slate-400 px-2 py-2 align-middle text-slate-900", className)}
      colSpan={colSpan}
    >
      {children}
    </td>
  );
}

function SummaryBox({ label, value }: { label: string; value: string }): JSX.Element {
  return (
    <div className="rounded-lg border border-slate-300 bg-slate-50 p-3">
      <div className="mb-1 text-[11px] font-bold text-slate-600">{label}</div>
      <div className="text-lg font-black text-blue-900">{value}</div>
    </div>
  );
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value);
}
