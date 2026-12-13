import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Calculator, FileDown, Printer, RefreshCw, X } from "lucide-react";
import { DataTable } from "../components/DataTable";
import { FilterPanel } from "../components/FilterPanel";
import { Button, Field, Input } from "../components/ui";
import { invokeApi } from "../lib/api";
import { useAuth } from "../lib/auth";
import type {
  EconomicFeasibilityMaterialRow,
  EconomicFeasibilityReport,
  EconomicFeasibilityVehicleRow
} from "../lib/types";

const today = new Date().toISOString().slice(0, 10);

interface EconomicFeasibilityFilters {
  fromDate: string;
  toDate: string;
  cementKgPrice: number;
  dieselLiterPrice: number;
  averageSellingPriceGrade300: number;
  gradePriceStepPer50Kg: number;
  aggregateM3PerConcreteM3: number;
  aggregateM3Price: number;
  maintenanceCostFromTo: number;
  laborCost: number;
  electricityCost: number;
  otherOverheads: number;
  vehicleFuelRateLiterPerKm: number;
  plantDieselLiterPerM3: number;
  pumpDieselLiterPerM3: number;
}

const defaultFilters: EconomicFeasibilityFilters = {
  fromDate: today,
  toDate: today,
  cementKgPrice: 0,
  dieselLiterPrice: 0,
  averageSellingPriceGrade300: 60,
  gradePriceStepPer50Kg: 5,
  aggregateM3PerConcreteM3: 1.2,
  aggregateM3Price: 0,
  maintenanceCostFromTo: 0,
  laborCost: 0,
  electricityCost: 0,
  otherOverheads: 0,
  vehicleFuelRateLiterPerKm: 0.45,
  plantDieselLiterPerM3: 1.5,
  pumpDieselLiterPerM3: 0
};

const emptyReport: EconomicFeasibilityReport = {
  fromDate: today,
  toDate: today,
  note: "تحليل جدوى تقديري وليس حساباً محاسبياً رسمياً.",
  totals: {
    totalM3: 0,
    totalCementKg: 0,
    cementStockMovementKg: 0,
    cementCost: 0,
    totalAggregateM3: 0,
    aggregateCost: 0,
    totalDistanceKm: 0,
    dieselLiters: 0,
    dieselCost: 0,
    estimatedDieselLiters: 0,
    estimatedDieselCost: 0,
    actualFuelLiters: 0,
    actualFuelCost: 0,
    fuelSource: "ESTIMATED",
    maintenanceCost: 0,
    maintenanceCostSource: "MANUAL",
    actualMaintenanceCost: 0,
    actualPartsCost: 0,
    laborCost: 0,
    electricityCost: 0,
    otherOverheads: 0,
    totalCost: 0,
    estimatedRevenue: 0,
    averageSellingPricePerM3: 0,
    estimatedProfit: 0,
    costPerM3: 0,
    profitPerM3: 0,
    profitMarginPercent: 0,
    maintenanceRecordsCount: 0
  },
  byMaterial: [],
  byVehicle: []
};

export function EconomicFeasibilityPeriodTab(): JSX.Element {
  const auth = useAuth();
  const [filters, setFilters] = useState<EconomicFeasibilityFilters>(defaultFilters);
  const [printingMaterialReport, setPrintingMaterialReport] = useState(false);
  const [exportingMaterialReport, setExportingMaterialReport] = useState(false);

  const report = useQuery({
    queryKey: ["economic-feasibility", filters],
    queryFn: () => invokeApi<EconomicFeasibilityReport>("reports.economicFeasibility", auth.token ?? undefined, filters),
    enabled: auth.has("reports.view")
  });

  const data = report.data ?? emptyReport;
  const profitTone = data.totals.estimatedProfit > 0 ? "success" : data.totals.estimatedProfit < 0 ? "danger" : "neutral";
  const profitPerM3Tone = data.totals.profitPerM3 > 0 ? "success" : data.totals.profitPerM3 < 0 ? "danger" : "neutral";

  const materialColumns: Array<ColumnDef<EconomicFeasibilityMaterialRow>> = [
    { header: "العيار/الخلطة", cell: ({ row }) => materialLabel(row.original) },
    { header: "الإيصالات", cell: ({ row }) => row.original.ticketCount },
    { header: "الأمتار م3", cell: ({ row }) => formatNumber(row.original.totalM3) },
    { header: "كغ/م3", cell: ({ row }) => formatNumber(row.original.cementKgPerM3) },
    { header: "سعر المتر", cell: ({ row }) => formatCurrency(row.original.sellingPricePerM3) },
    { header: "الإيراد", cell: ({ row }) => formatCurrency(row.original.estimatedRevenue) },
    { header: "الإسمنت كغ", cell: ({ row }) => formatNumber(row.original.cementConsumptionKg) },
    { header: "الحصويات م3", cell: ({ row }) => formatNumber(row.original.aggregateM3) },
    { header: "تكلفة الحصويات", cell: ({ row }) => formatCurrency(row.original.aggregateCost) },
    { header: "ربح مباشر", cell: ({ row }) => formatCurrency(row.original.directProfitBeforeSharedCosts) }
  ];

  const vehicleColumns: Array<ColumnDef<EconomicFeasibilityVehicleRow>> = [
    { header: "السيارة", cell: ({ row }) => `${row.original.vehicleNo} - ${row.original.plateNo}` },
    { header: "الإيصالات", cell: ({ row }) => row.original.ticketCount },
    { header: "الأمتار م3", cell: ({ row }) => formatNumber(row.original.totalM3) },
    { header: "المسافة كم", cell: ({ row }) => formatNumber(row.original.totalDistanceKm) },
    { header: "مازوت تقديري لتر", cell: ({ row }) => formatNumber(row.original.estimatedDieselLiters) }
  ];

  const updateNumber = (key: keyof EconomicFeasibilityFilters, value: string): void => {
    setFilters((current) => ({ ...current, [key]: value === "" ? 0 : Number(value) }));
  };

  const resetFilters = (): void => setFilters(defaultFilters);

  const printMaterialReport = async (): Promise<void> => {
    if (data.byMaterial.length === 0) {
      alert("لا توجد بيانات عيارات ضمن الفترة المحددة للطباعة.");
      return;
    }

    setPrintingMaterialReport(true);
    try {
      const html = buildMaterialPrintHtml(data, filters);
      await invokeApi("print.html", auth.token ?? undefined, { html, pageSize: "A4", orientation: "landscape", marginMm: 8 });
    } catch (error) {
      alert(error instanceof Error ? error.message : "تعذرت طباعة تقرير الجدوى حسب العيار.");
    } finally {
      setPrintingMaterialReport(false);
    }
  };

  const exportMaterialReportPdf = async (): Promise<void> => {
    if (data.byMaterial.length === 0) {
      alert("لا توجد بيانات عيارات ضمن الفترة المحددة للتصدير.");
      return;
    }

    setExportingMaterialReport(true);
    try {
      const html = buildMaterialPrintHtml(data, filters);
      await invokeApi("print.exportPdf", auth.token ?? undefined, {
        html,
        defaultFileName: `economic-feasibility-${filters.fromDate}-${filters.toDate}.pdf`,
        pageSize: "A4",
        orientation: "landscape",
        marginMm: 8
      });
    } catch (error) {
      alert(error instanceof Error ? error.message : "تعذر تصدير تقرير الجدوى حسب العيار.");
    } finally {
      setExportingMaterialReport(false);
    }
  };

  return (
    <section>
      <div className="mb-4 flex flex-wrap items-center justify-end gap-2">
        <Button
          type="button"
          variant="secondary"
          loading={exportingMaterialReport}
          disabled={data.byMaterial.length === 0}
          onClick={() => void exportMaterialReportPdf()}
        >
          <FileDown size={16} />
          PDF حسب العيار
        </Button>
        <Button
          type="button"
          variant="secondary"
          loading={printingMaterialReport}
          disabled={data.byMaterial.length === 0}
          onClick={() => void printMaterialReport()}
        >
          <Printer size={16} />
          طباعة حسب العيار
        </Button>
        <Button type="button" variant="secondary" loading={report.isFetching} onClick={() => void report.refetch()}>
          <RefreshCw size={16} className={report.isFetching ? "animate-spin" : ""} />
          تحديث
        </Button>
      </div>

      <FilterPanel
        className="mb-4 rounded-lg border border-line bg-white shadow-sm"
        filtersActive={JSON.stringify(filters) !== JSON.stringify(defaultFilters)}
      >
        <div className="mb-3 flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800">
          <Calculator size={15} />
          {data.note} سعر عيار 300 هو الأساس، وكل 50 كغ إسمنت تغير سعر المتر بقيمة فرق العيار.
        </div>
        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 xl:grid-cols-[repeat(4,minmax(170px,1fr))_auto]">
          <Field label="من تاريخ">
            <Input type="date" value={filters.fromDate} onChange={(event) => setFilters({ ...filters, fromDate: event.target.value })} />
          </Field>
          <Field label="إلى تاريخ">
            <Input type="date" value={filters.toDate} onChange={(event) => setFilters({ ...filters, toDate: event.target.value })} />
          </Field>
          <Field label="سعر كغ الإسمنت USD">
            <Input type="number" min={0} step="0.01" value={filters.cementKgPrice} onChange={(event) => updateNumber("cementKgPrice", event.target.value)} />
          </Field>
          <Field label="سعر لتر المازوت USD">
            <Input type="number" min={0} step="0.01" value={filters.dieselLiterPrice} onChange={(event) => updateNumber("dieselLiterPrice", event.target.value)} />
          </Field>
          <Button type="button" variant="secondary" onClick={resetFilters}>
            <X size={16} />
            مسح
          </Button>
          <Field label="سعر م3 عيار 300 USD">
            <Input
              type="number"
              min={0}
              step="0.01"
              value={filters.averageSellingPriceGrade300}
              onChange={(event) => updateNumber("averageSellingPriceGrade300", event.target.value)}
            />
          </Field>
          <Field label="فرق العيار لكل 50 كغ USD">
            <Input
              type="number"
              min={0}
              step="0.01"
              value={filters.gradePriceStepPer50Kg}
              onChange={(event) => updateNumber("gradePriceStepPer50Kg", event.target.value)}
            />
          </Field>
          <Field label="حصويات م3 لكل م3 خرسانة">
            <Input
              type="number"
              min={0}
              step="0.01"
              value={filters.aggregateM3PerConcreteM3}
              onChange={(event) => updateNumber("aggregateM3PerConcreteM3", event.target.value)}
            />
          </Field>
          <Field label="سعر م3 الحصويات USD">
            <Input type="number" min={0} step="0.01" value={filters.aggregateM3Price} onChange={(event) => updateNumber("aggregateM3Price", event.target.value)} />
          </Field>
          <Field label="تكلفة صيانة مدخلة USD (تُستخدم عند غياب سجلات الأسطول)">
            <Input
              type="number"
              min={0}
              step="0.01"
              value={filters.maintenanceCostFromTo}
              onChange={(event) => updateNumber("maintenanceCostFromTo", event.target.value)}
            />
          </Field>
          <Field label="أجور عمال USD">
            <Input type="number" min={0} step="0.01" value={filters.laborCost} onChange={(event) => updateNumber("laborCost", event.target.value)} />
          </Field>
          <Field label="كهرباء USD">
            <Input type="number" min={0} step="0.01" value={filters.electricityCost} onChange={(event) => updateNumber("electricityCost", event.target.value)} />
          </Field>
          <Field label="مصاريف أخرى USD">
            <Input type="number" min={0} step="0.01" value={filters.otherOverheads} onChange={(event) => updateNumber("otherOverheads", event.target.value)} />
          </Field>
          <Field label="لتر/كم للسيارات">
            <Input
              type="number"
              min={0}
              step="0.01"
              value={filters.vehicleFuelRateLiterPerKm}
              onChange={(event) => updateNumber("vehicleFuelRateLiterPerKm", event.target.value)}
            />
          </Field>
          <Field label="لتر/م3 للمجبل">
            <Input
              type="number"
              min={0}
              step="0.01"
              value={filters.plantDieselLiterPerM3}
              onChange={(event) => updateNumber("plantDieselLiterPerM3", event.target.value)}
            />
          </Field>
          <Field label="لتر/م3 للمضخة">
            <Input
              type="number"
              min={0}
              step="0.01"
              value={filters.pumpDieselLiterPerM3}
              onChange={(event) => updateNumber("pumpDieselLiterPerM3", event.target.value)}
            />
          </Field>
        </div>
      </FilterPanel>

      <section className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard title="إجمالي المصبوب م3" value={formatNumber(data.totals.totalM3)} />
        <KpiCard title="متوسط سعر البيع" value={formatCurrency(data.totals.averageSellingPricePerM3)} />
        <KpiCard title="إجمالي التكلفة USD" value={formatCurrency(data.totals.totalCost)} />
        <KpiCard title="إيراد تقديري USD" value={formatCurrency(data.totals.estimatedRevenue)} />
        <KpiCard title="ربح تقديري USD" value={formatCurrency(data.totals.estimatedProfit)} tone={profitTone} />
        <KpiCard title="هامش الربح" value={`${formatNumber(data.totals.profitMarginPercent)}%`} tone={profitTone} />
        <KpiCard title="تكلفة المتر USD" value={formatCurrency(data.totals.costPerM3)} />
        <KpiCard title="ربح المتر USD" value={formatCurrency(data.totals.profitPerM3)} tone={profitPerM3Tone} />
      </section>

      <section className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard title="إجمالي الإسمنت كغ" value={formatNumber(data.totals.totalCementKg)} />
        <KpiCard title="تكلفة الإسمنت USD" value={formatCurrency(data.totals.cementCost)} />
        <KpiCard title="إجمالي الحصويات م3" value={formatNumber(data.totals.totalAggregateM3)} />
        <KpiCard title="تكلفة الحصويات USD" value={formatCurrency(data.totals.aggregateCost)} />
        <KpiCard title="إجمالي المسافة كم" value={formatNumber(data.totals.totalDistanceKm)} />
        <KpiCard
          title={data.totals.fuelSource === "ACTUAL" ? "مازوت فعلي لتر" : "مازوت تقديري لتر"}
          value={formatNumber(data.totals.dieselLiters)}
          hint={data.totals.fuelSource === "ACTUAL" ? "من سجل مازوت الأسطول" : "تقدير من المسافة والإنتاج"}
        />
        <KpiCard
          title="تكلفة المازوت USD"
          value={formatCurrency(data.totals.dieselCost)}
          hint={data.totals.fuelSource === "ACTUAL" ? "فعلي" : `تقديري — لو كان فعلياً: ${formatCurrency(data.totals.estimatedDieselCost)}`}
        />
        <KpiCard
          title="الصيانة والقطع USD"
          value={formatCurrency(data.totals.maintenanceCost)}
          hint={data.totals.maintenanceCostSource === "ACTUAL" ? "فعلي من الأسطول" : "رقم مدخل يدوياً"}
        />
      </section>

      <section className="mb-6 rounded-lg border border-line bg-white p-3 text-xs font-semibold leading-6 text-slate-600">
        مصروف الإسمنت من حركات المخزون ضمن الفترة: {formatNumber(data.totals.cementStockMovementKg)} كغ. سجلات الصيانة والقطع ضمن الفترة:{" "}
        {data.totals.maintenanceRecordsCount}. مصادر التكاليف: المازوت{" "}
        {data.totals.fuelSource === "ACTUAL" ? "فعلي من سجل مازوت الأسطول" : "تقديري من المسافة والإنتاج"}، الصيانة{" "}
        {data.totals.maintenanceCostSource === "ACTUAL"
          ? `فعلية من الأسطول (صيانة ${formatCurrency(data.totals.actualMaintenanceCost)} + قطع ${formatCurrency(data.totals.actualPartsCost)})`
          : "مدخلة يدوياً لعدم وجود سجلات أسطول ضمن الفترة"}
        . تقدير الحصويات يعتمد على {formatNumber(filters.aggregateM3PerConcreteM3)} م3 حصويات لكل 1 م3 خرسانة، وهو رقم قابل للتعديل حسب الخلطة والرطوبة والهدر.
      </section>

      <section className="mb-6">
        <h2 className="mb-2 text-sm font-black text-ink">تفصيل حسب العيار/الخلطة</h2>
        <DataTable data={data.byMaterial} columns={materialColumns} empty="لا توجد إيصالات ACTIVE ضمن التاريخ المحدد" />
      </section>

      <section>
        <h2 className="mb-2 text-sm font-black text-ink">تفصيل حسب السيارة</h2>
        <DataTable data={data.byVehicle} columns={vehicleColumns} empty="لا توجد حركة سيارات ضمن التاريخ المحدد" />
      </section>
    </section>
  );
}

function KpiCard({
  title,
  value,
  tone = "neutral",
  hint
}: {
  title: string;
  value: ReactNode;
  tone?: "neutral" | "success" | "danger";
  hint?: string;
}): JSX.Element {
  const toneClass =
    tone === "success"
      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
      : tone === "danger"
        ? "border-red-200 bg-red-50 text-red-900"
        : "border-line bg-white text-ink";

  return (
    <div className={`rounded-lg border p-4 shadow-sm transition-all hover:shadow-md ${toneClass}`}>
      <div className="mb-2 text-xs font-black text-slate-500">{title}</div>
      <div className="text-2xl font-black">{value}</div>
      {hint && <div className="mt-1 text-[11px] font-bold text-slate-500">{hint}</div>}
    </div>
  );
}

function materialLabel(row: EconomicFeasibilityMaterialRow): string {
  if (row.materialType === "GRADE") return `عيار ${row.materialName}`;
  if (row.materialType === "MIXTURE") return `خلطة ${row.materialName}`;
  return row.materialName;
}

function buildMaterialPrintHtml(data: EconomicFeasibilityReport, filters: EconomicFeasibilityFilters): string {
  const profitClass = data.totals.estimatedProfit > 0 ? "profit-positive" : data.totals.estimatedProfit < 0 ? "profit-negative" : "";
  const rows = data.byMaterial
    .map(
      (row) => `
        <tr>
          <td>${escapeHtml(materialLabel(row))}</td>
          <td>${formatNumber(row.ticketCount)}</td>
          <td>${formatNumber(row.totalM3)}</td>
          <td>${formatNumber(row.cementKgPerM3)}</td>
          <td>${formatCurrency(row.sellingPricePerM3)}</td>
          <td>${formatCurrency(row.estimatedRevenue)}</td>
          <td>${formatNumber(row.cementConsumptionKg)}</td>
          <td>${formatNumber(row.aggregateM3)}</td>
          <td>${formatCurrency(row.aggregateCost)}</td>
          <td>${formatCurrency(row.directMaterialCost)}</td>
          <td>${formatCurrency(row.directProfitBeforeSharedCosts)}</td>
        </tr>
      `
    )
    .join("");

  return `
<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <title>تقرير الجدوى حسب العيار</title>
  <style>
    @page { size: A4 landscape; margin: 10mm; }
    body {
      direction: rtl;
      font-family: "Segoe UI", Tahoma, Arial, sans-serif;
      color: #111827;
      background: #fff;
      margin: 0;
      font-size: 11px;
      line-height: 1.5;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      border-bottom: 2px solid #111827;
      padding-bottom: 10px;
      margin-bottom: 12px;
    }
    h1 {
      margin: 0 0 4px;
      font-size: 20px;
      font-weight: 900;
    }
    .muted {
      color: #64748b;
      font-weight: 700;
    }
    .summary {
      display: grid;
      grid-template-columns: repeat(6, 1fr);
      gap: 8px;
      margin: 12px 0;
    }
    .card {
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 7px;
      text-align: center;
    }
    .card-title {
      color: #64748b;
      font-size: 9px;
      font-weight: 800;
      margin-bottom: 3px;
    }
    .card-value {
      font-size: 13px;
      font-weight: 900;
    }
    .profit-positive {
      background: #dcfce7;
      border-color: #86efac;
      color: #166534;
    }
    .profit-negative {
      background: #fee2e2;
      border-color: #fecaca;
      color: #991b1b;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 10px;
    }
    th, td {
      border: 1px solid #111827;
      padding: 5px 4px;
      text-align: center;
      font-weight: 700;
      white-space: nowrap;
    }
    th {
      background: #f1f5f9;
      font-size: 10px;
      font-weight: 900;
    }
    .note {
      margin-top: 10px;
      border: 1px solid #fcd34d;
      background: #fffbeb;
      color: #92400e;
      border-radius: 6px;
      padding: 7px;
      font-weight: 800;
    }
  </style>
</head>
<body>
  <header class="header">
    <div>
      <h1>تقرير الجدوى الاقتصادية حسب العيار</h1>
      <div class="muted">من ${escapeHtml(data.fromDate)} إلى ${escapeHtml(data.toDate)}</div>
    </div>
    <div class="muted">تاريخ الطباعة: ${escapeHtml(new Date().toLocaleDateString("ar-SY-u-nu-latn"))}</div>
  </header>

  <section class="summary">
    <div class="card"><div class="card-title">إجمالي المصبوب</div><div class="card-value">${formatNumber(data.totals.totalM3)} م3</div></div>
    <div class="card"><div class="card-title">متوسط سعر البيع</div><div class="card-value">${formatCurrency(data.totals.averageSellingPricePerM3)}</div></div>
    <div class="card"><div class="card-title">إجمالي التكلفة</div><div class="card-value">${formatCurrency(data.totals.totalCost)}</div></div>
    <div class="card"><div class="card-title">الإيراد التقديري</div><div class="card-value">${formatCurrency(data.totals.estimatedRevenue)}</div></div>
    <div class="card ${profitClass}"><div class="card-title">الربح التقديري</div><div class="card-value">${formatCurrency(data.totals.estimatedProfit)}</div></div>
    <div class="card ${profitClass}"><div class="card-title">ربح المتر</div><div class="card-value">${formatCurrency(data.totals.profitPerM3)}</div></div>
    <div class="card"><div class="card-title">تكلفة الإسمنت</div><div class="card-value">${formatCurrency(data.totals.cementCost)}</div></div>
    <div class="card"><div class="card-title">تكلفة الحصويات</div><div class="card-value">${formatCurrency(data.totals.aggregateCost)}</div></div>
    <div class="card"><div class="card-title">${data.totals.fuelSource === "ACTUAL" ? "مازوت فعلي" : "مازوت تقديري"}</div><div class="card-value">${formatNumber(data.totals.dieselLiters)} لتر — ${formatCurrency(data.totals.dieselCost)}</div></div>
    <div class="card"><div class="card-title">${data.totals.maintenanceCostSource === "ACTUAL" ? "صيانة وقطع فعلية" : "صيانة مدخلة"}</div><div class="card-value">${formatCurrency(data.totals.maintenanceCost)}</div></div>
    <div class="card"><div class="card-title">تكلفة المتر</div><div class="card-value">${formatCurrency(data.totals.costPerM3)}</div></div>
    <div class="card"><div class="card-title">هامش الربح</div><div class="card-value">${formatNumber(data.totals.profitMarginPercent)}%</div></div>
  </section>

  <table>
    <thead>
      <tr>
        <th>العيار/الخلطة</th>
        <th>الإيصالات</th>
        <th>الأمتار م3</th>
        <th>كغ إسمنت/م3</th>
        <th>سعر المتر</th>
        <th>الإيراد</th>
        <th>الإسمنت كغ</th>
        <th>الحصويات م3</th>
        <th>تكلفة الحصويات</th>
        <th>تكلفة المواد</th>
        <th>ربح مباشر</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>

  <div class="note">
    تحليل جدوى تقديري وليس حساباً محاسبياً رسمياً. سعر عيار 300: ${formatCurrency(filters.averageSellingPriceGrade300)}،
    فرق العيار لكل 50 كغ: ${formatCurrency(filters.gradePriceStepPer50Kg)}،
    الحصويات: ${formatNumber(filters.aggregateM3PerConcreteM3)} م3 لكل م3 خرسانة.
    مصدر المازوت: ${data.totals.fuelSource === "ACTUAL" ? "فعلي من سجل الأسطول" : `تقديري ${formatNumber(data.totals.estimatedDieselLiters)} لتر`}،
    مصدر الصيانة: ${data.totals.maintenanceCostSource === "ACTUAL" ? "فعلي من سجلات الصيانة والقطع" : "مدخل يدوياً"}.
  </div>
</body>
</html>
`;
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value);
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2
  }).format(value);
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    switch (character) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      case "'":
        return "&#39;";
      default:
        return character;
    }
  });
}
