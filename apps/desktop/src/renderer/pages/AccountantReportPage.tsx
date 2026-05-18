import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Download, FileText, Printer, RefreshCw, X } from "lucide-react";
import { Button, Field, Input, PageTitle, Select } from "../components/ui";
import { invokeApi } from "../lib/api";
import { useAuth } from "../lib/auth";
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
    queryFn: () => invokeApi<AccountantReport>("reports.accountant", auth.token ?? undefined, buildReportFilters(filters)),
    enabled: auth.has("reports.view")
  });

  const exportExcel = useMutation({
    mutationFn: () => invokeApi<string | null>("reports.exportExcel", auth.token ?? undefined, buildReportFilters(filters)),
    onMutate: () => setActionError(null),
    onSuccess: () => setActionError(null),
    onError: (mutationError) => setActionError((mutationError as Error).message)
  });
  const exportPdf = useMutation({
    mutationFn: () => invokeApi<string | null>("reports.exportPdf", auth.token ?? undefined, buildReportFilters(filters)),
    onMutate: () => setActionError(null),
    onSuccess: () => setActionError(null),
    onError: (mutationError) => setActionError((mutationError as Error).message)
  });
  const print = useMutation({
    mutationFn: () => invokeApi<boolean>("reports.print", auth.token ?? undefined, buildReportFilters(filters)),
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
        title="تقرير المحاسب"
        actions={
          <>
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
          </>
        }
      />

      {actionError && <div className="mb-3 rounded-md bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{actionError}</div>}

      <section className="mb-4 rounded-lg border border-line bg-white p-3 shadow-sm">
        <div className="grid grid-cols-[repeat(4,minmax(170px,1fr))_auto] items-end gap-3">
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
      </section>

      <div className="overflow-auto rounded-lg border border-line bg-slate-100 p-4">
        <div className="mx-auto min-w-[1120px] max-w-[1180px] bg-white p-8 text-black shadow-sm" dir="rtl">
          <ReportPaper report={data} fromDate={filters.fromDate} toDate={filters.toDate} />
        </div>
      </div>
    </section>
  );
}

function buildReportFilters(filters: AccountantReportFilters): Record<string, string> {
  const payload: Record<string, string> = {
    fromDate: filters.fromDate,
    toDate: filters.toDate
  };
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
  toDate
}: {
  report?: AccountantReport;
  fromDate: string;
  toDate: string;
}): JSX.Element {
  const orders = report?.orders ?? [];
  const purchases = report?.cementPurchases ?? [];
  const reportDate = fromDate === toDate ? fromDate : `${fromDate} - ${toDate}`;

  return (
    <div className="font-sans">
      <header className="mb-4 grid grid-cols-[1fr_220px_1fr] items-start">
        <div className="text-right text-sm leading-6">
          <div>{report?.companyNameAr ?? "شركة الغضب للبيتون المجبول ومواد البناء"}</div>
          <div>جدول المحاسب</div>
        </div>
        <div className="text-center text-2xl font-bold">{reportDate}</div>
        <div />
      </header>

      <table className="w-full border-collapse text-center text-sm">
        <thead>
          <tr>
            <ReportTh>الرقم</ReportTh>
            <ReportTh>اسم الزبون</ReportTh>
            <ReportTh>الكمية</ReportTh>
            <ReportTh>العيار</ReportTh>
            <ReportTh>نوع الضخ</ReportTh>
            <ReportTh>المشروع</ReportTh>
            <ReportTh>العنوان</ReportTh>
            <ReportTh>المعتمد/المندوب</ReportTh>
            <ReportTh>المصروف</ReportTh>
          </tr>
        </thead>
        <tbody>
          {orders.map((order, index) => (
            <tr key={order.id}>
              <ReportTd>{index + 1}</ReportTd>
              <ReportTd>{order.customerName}</ReportTd>
              <ReportTd>{formatNumber(order.deliveredQuantityM3)}</ReportTd>
              <ReportTd>{order.concreteGradeName}</ReportTd>
              <ReportTd>{order.pumpType || "-"}</ReportTd>
              <ReportTd>{order.projectName || order.projectArea || "-"}</ReportTd>
              <ReportTd>{order.projectAddress || "-"}</ReportTd>
              <ReportTd>{order.delegateName || "-"}</ReportTd>
              <ReportTd>{formatNumber(order.cementConsumptionKg)}</ReportTd>
            </tr>
          ))}
          {orders.length === 0 && (
            <tr>
              <ReportTd colSpan={10}>لا توجد طلبيات مرحلة ضمن الفلاتر المحددة</ReportTd>
            </tr>
          )}
        </tbody>
      </table>

      <div className="mt-8 grid grid-cols-[1fr_460px] gap-10">
        <table className="w-full border-collapse text-center text-sm">
          <thead>
            <tr>
              <ReportTh>رقم الفاتورة</ReportTh>
              <ReportTh>التاريخ</ReportTh>
              <ReportTh>الكمية</ReportTh>
              <ReportTh>اسم المورد</ReportTh>
            </tr>
          </thead>
          <tbody>
            {purchases.map((purchase) => (
              <tr key={purchase.id}>
                <ReportTd>{purchase.invoiceNo}</ReportTd>
                <ReportTd>{purchase.purchaseDate}</ReportTd>
                <ReportTd>{formatNumber(purchase.quantityKg)}</ReportTd>
                <ReportTd>{purchase.supplierName}</ReportTd>
              </tr>
            ))}
            {purchases.length === 0 && (
              <tr>
                <ReportTd colSpan={4}>لا توجد مشتريات إسمنت ضمن التاريخ المحدد</ReportTd>
              </tr>
            )}
          </tbody>
        </table>

        <div className="grid grid-cols-2 gap-x-6 gap-y-4 text-center text-sm font-bold">
          <SummaryBox label="مجموع الكميات" value={formatNumber(report?.totals.deliveredQuantityM3 ?? 0)} />
          <SummaryBox label="مجموع مصروف الإسمنت" value={formatNumber(report?.totals.cementConsumptionKg ?? 0)} />
          <SummaryBox label="مجموع الشيكات" value={formatNumber(report?.totals.cementPurchasesQuantityKg ?? 0)} />
          <SummaryBox label="رصيد الإسمنت" value={formatNumber(report?.cementBalanceKg ?? 0)} />
        </div>
      </div>
    </div>
  );
}

function ReportTh({ children }: { children: ReactNode }): JSX.Element {
  return <th className="border-2 border-black px-2 py-3 font-bold">{children}</th>;
}

function ReportTd({ children, colSpan }: { children: ReactNode; colSpan?: number }): JSX.Element {
  return (
    <td className="min-h-10 border-2 border-black px-2 py-3 align-middle" colSpan={colSpan}>
      {children}
    </td>
  );
}

function SummaryBox({ label, value }: { label: string; value: string }): JSX.Element {
  return (
    <div>
      <div className="mb-2">{label}</div>
      <div className="border-2 border-black px-6 py-3 text-lg">{value}</div>
    </div>
  );
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value);
}
