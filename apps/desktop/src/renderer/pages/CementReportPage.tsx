import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { RefreshCw, X } from "lucide-react";
import { DataTable } from "../components/DataTable";
import { Button, Field, Input, PageTitle, Select, StatCard } from "../components/ui";
import { invokeApi } from "../lib/api";
import { useAuth } from "../lib/auth";
import type { CementReport, CementReportMovementRow } from "../lib/types";

const today = new Date().toISOString().slice(0, 10);

interface CementReportFilters {
  fromDate: string;
  toDate: string;
  direction: string;
  movementType: string;
}

const emptyReport: CementReport = {
  rows: [],
  totals: {
    openingBalanceKg: 0,
    totalInKg: 0,
    totalOutKg: 0,
    netChangeKg: 0,
    closingBalanceKg: 0,
    currentBalanceKg: 0
  }
};

export function CementReportPage(): JSX.Element {
  const auth = useAuth();
  const [filters, setFilters] = useState<CementReportFilters>({
    fromDate: today,
    toDate: today,
    direction: "",
    movementType: ""
  });

  const report = useQuery({
    queryKey: ["cement-report", filters],
    queryFn: () => invokeApi<CementReport>("reports.cement", auth.token ?? undefined, cleanFilters(filters)),
    enabled: auth.has("reports.view") && auth.has("cement.view_balance")
  });

  const data = report.data ?? emptyReport;

  const clearFilters = (): void => {
    setFilters({
      fromDate: today,
      toDate: today,
      direction: "",
      movementType: ""
    });
  };

  const columns: Array<ColumnDef<CementReportMovementRow>> = [
    { header: "التاريخ", accessorKey: "occurredAt" },
    { header: "الاتجاه", cell: ({ row }) => <DirectionBadge direction={row.original.direction} /> },
    { header: "نوع الحركة", cell: ({ row }) => translateMovementType(row.original.movementType) },
    { header: "الكمية كغ", cell: ({ row }) => formatNumber(row.original.quantityKg) },
    { header: "المصدر", cell: ({ row }) => movementSource(row.original) },
    { header: "ملاحظات", cell: ({ row }) => row.original.notes || "-" }
  ];

  return (
    <section>
      <PageTitle
        title="تقرير الإسمنت"
        actions={
          <Button type="button" variant="secondary" loading={report.isFetching} onClick={() => void report.refetch()}>
            <RefreshCw size={16} className={report.isFetching ? "animate-spin" : ""} />
            تحديث
          </Button>
        }
      />

      <section className="mb-4 rounded-lg border border-line bg-white p-3 shadow-sm">
        <div className="grid grid-cols-[repeat(4,minmax(170px,1fr))_auto] items-end gap-3">
          <Field label="من تاريخ">
            <Input type="date" value={filters.fromDate} onChange={(event) => setFilters({ ...filters, fromDate: event.target.value })} />
          </Field>
          <Field label="إلى تاريخ">
            <Input type="date" value={filters.toDate} onChange={(event) => setFilters({ ...filters, toDate: event.target.value })} />
          </Field>
          <Field label="الاتجاه">
            <Select value={filters.direction} onChange={(event) => setFilters({ ...filters, direction: event.target.value })}>
              <option value="">وارد وصادر</option>
              <option value="IN">وارد</option>
              <option value="OUT">صادر</option>
            </Select>
          </Field>
          <Field label="نوع الحركة">
            <Select value={filters.movementType} onChange={(event) => setFilters({ ...filters, movementType: event.target.value })}>
              <option value="">كل الأنواع</option>
              <option value="PURCHASE">شراء</option>
              <option value="ORDER_POSTING">ترحيل طلبية</option>
              <option value="ORDER_UNPOSTING">إلغاء ترحيل</option>
              <option value="ADJUSTMENT">تسوية</option>
              <option value="LEGACY_IMPORT">استيراد قديم</option>
            </Select>
          </Field>
          <Button type="button" variant="secondary" onClick={clearFilters}>
            <X size={16} />
            مسح
          </Button>
        </div>
        <div className="mt-3 text-xs font-semibold text-slate-500">الحركات المعروضة: {data.rows.length}</div>
      </section>

      <section className="mb-4 grid grid-cols-6 gap-3">
        <StatCard title="رصيد افتتاحي كغ" value={formatNumber(data.totals.openingBalanceKg)} />
        <StatCard title="وارد الفترة كغ" value={formatNumber(data.totals.totalInKg)} />
        <StatCard title="صادر الفترة كغ" value={formatNumber(data.totals.totalOutKg)} />
        <StatCard title="صافي الحركة كغ" value={formatNumber(data.totals.netChangeKg)} />
        <StatCard title="رصيد ختامي كغ" value={formatNumber(data.totals.closingBalanceKg)} />
        <StatCard title="الرصيد الحالي كغ" value={formatNumber(data.totals.currentBalanceKg)} />
      </section>

      <DataTable data={data.rows} columns={columns} empty="لا توجد حركات إسمنت ضمن الفلاتر المحددة" />
    </section>
  );
}

function cleanFilters(filters: CementReportFilters): Partial<CementReportFilters> {
  return Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== "")) as Partial<CementReportFilters>;
}

function DirectionBadge({ direction }: { direction: string }): JSX.Element {
  const isIn = direction === "IN";
  return (
    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${isIn ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>
      {isIn ? "وارد" : "صادر"}
    </span>
  );
}

function movementSource(row: CementReportMovementRow): string {
  if (row.purchaseId) {
    return row.supplierName ? `شراء: ${row.supplierName}` : "شراء إسمنت";
  }
  if (row.orderId) {
    const project = row.projectName ? ` - ${row.projectName}` : "";
    const customer = row.customerName ? ` - ${row.customerName}` : "";
    return `طلبية #${row.orderNo ?? row.orderId}${customer}${project}`;
  }
  return "تسوية يدوية";
}

function translateMovementType(type: string): string {
  const labels: Record<string, string> = {
    PURCHASE: "شراء",
    ORDER_POSTING: "ترحيل طلبية",
    ORDER_UNPOSTING: "إلغاء ترحيل",
    ADJUSTMENT: "تسوية",
    LEGACY_IMPORT: "استيراد قديم"
  };
  return labels[type] ?? type;
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value);
}
