import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Calculator, FileDown, Printer, RefreshCw, Save, Sparkles } from "lucide-react";
import {
  aggregateBulkDensities,
  buildDistancePriceTable,
  buildMonthlyFeasibility,
  materialCostPerM3,
  SELLING_PRICE_REFERENCE_KM,
  suggestedSellingPriceWithMargin,
  type MonthlyMixDesign,
  type MonthlyMaterialPrices,
  type MonthlyOperatingInputs
} from "@ready-mix/domain";
import { Button, Field, Input, Select } from "../components/ui";
import { useToast } from "../components/ToastProvider";
import { invokeApi } from "../lib/api";
import { useAuth } from "../lib/auth";
import type { EconomicFeasibilityReport } from "../lib/types";
import {
  formatMoney,
  formatQty,
  freshState,
  toNumber,
  useMonthlyFeasibility,
  type MonthlyFeasibilityState
} from "./monthlyFeasibilityState";

function monthRange(month: string): { fromDate: string; toDate: string } {
  const [year, monthNumber] = month.split("-").map(Number);
  const days = new Date(Date.UTC(year!, monthNumber!, 0)).getUTCDate();
  return { fromDate: `${month}-01`, toDate: `${month}-${String(days).padStart(2, "0")}` };
}

function nearestMixIndex(cementKgPerM3: number, mixes: readonly MonthlyMixDesign[]): number {
  let bestIndex = 0;
  let bestDistance = Number.POSITIVE_INFINITY;
  mixes.forEach((mix, index) => {
    const distance = Math.abs(mix.cementKgPerM3 - cementKgPerM3);
    if (distance < bestDistance) {
      bestDistance = distance;
      bestIndex = index;
    }
  });
  return bestIndex;
}

export function MonthlyFeasibilityTab(): JSX.Element {
  const auth = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { state, setState, lastSavedAt, saveInputs } = useMonthlyFeasibility();
  const [printing, setPrinting] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [importedNote, setImportedNote] = useState("");

  const summary = useMemo(
    () => buildMonthlyFeasibility(state.mixes, state.prices, state.operating),
    [state.mixes, state.prices, state.operating]
  );
  const referenceMix =
    state.mixes.find((mix) => mix.grade === state.referenceGrade) ?? state.mixes[0] ?? freshState().mixes[0]!;
  const distanceRows = useMemo(
    () => buildDistancePriceTable(referenceMix, summary, state.prices, state.operating),
    [referenceMix, summary, state.prices, state.operating]
  );

  const importProduction = useMutation({
    mutationFn: async () => {
      const range = monthRange(state.month);
      return invokeApi<EconomicFeasibilityReport>("reports.economicFeasibility", auth.token ?? undefined, range);
    },
    onSuccess: (report) => {
      const productionByGrade = new Map<number, number>();
      for (const row of report.byMaterial) {
        if (row.totalM3 <= 0 || row.cementKgPerM3 <= 0) continue;
        const mix = state.mixes[nearestMixIndex(row.cementKgPerM3, state.mixes)]!;
        productionByGrade.set(mix.grade, (productionByGrade.get(mix.grade) ?? 0) + row.totalM3);
      }
      const total = [...productionByGrade.values()].reduce((sum, value) => sum + value, 0);
      if (total <= 0) {
        toast.showToast("لا توجد إيصالات إنتاج ضمن الشهر المحدد.", "error");
        return;
      }
      setState((current) => ({
        ...current,
        mixes: current.mixes.map((mix) => ({ ...mix, productionM3: productionByGrade.get(mix.grade) ?? 0 }))
      }));
      setImportedNote(`تم جلب ${formatQty(total)} م³ من إيصالات شهر ${state.month} وتوزيعها على أقرب خلطة حسب محتوى الإسمنت.`);
      toast.showToast("تم جلب الإنتاج الشهري من الإيصالات.");
      void queryClient.invalidateQueries({ queryKey: ["monthly-feasibility-production"] });
    },
    onError: (error: Error) => toast.showToast(error.message || "تعذر جلب الإنتاج الشهري.", "error")
  });

  const updatePrice = (key: keyof MonthlyMaterialPrices, value: string): void => {
    setState((current) => ({ ...current, prices: { ...current.prices, [key]: toNumber(value) } }));
  };

  const updateOperating = (key: keyof MonthlyOperatingInputs, value: string): void => {
    setState((current) => ({ ...current, operating: { ...current.operating, [key]: toNumber(value) } }));
  };

  const updateMix = (grade: number, key: keyof Omit<MonthlyMixDesign, "grade" | "label">, value: string): void => {
    setState((current) => ({
      ...current,
      mixes: current.mixes.map((mix) => (mix.grade === grade ? { ...mix, [key]: toNumber(value) } : mix))
    }));
  };

  const resetAll = (): void => {
    if (!window.confirm("إعادة تعيين الأسعار والخلطات والإنتاج إلى القيم الافتراضية؟")) return;
    setState((current) => ({ ...freshState(), month: current.month }));
    setImportedNote("");
  };

  const buildHtml = (): string =>
    buildMonthlyPrintHtml({
      state,
      summary,
      referenceMix,
      distanceRows,
      importedNote
    });

  const printSheet = async (): Promise<void> => {
    setPrinting(true);
    try {
      await invokeApi("print.html", auth.token ?? undefined, {
        html: buildHtml(),
        pageSize: "A4",
        orientation: "landscape",
        marginMm: 8
      });
    } catch (error) {
      toast.showToast(error instanceof Error ? error.message : "تعذرت طباعة جدول الجدوى.", "error");
    } finally {
      setPrinting(false);
    }
  };

  const exportPdf = async (): Promise<void> => {
    setExportingPdf(true);
    try {
      await invokeApi("print.exportPdf", auth.token ?? undefined, {
        html: buildHtml(),
        defaultFileName: `monthly-feasibility-${state.month}.pdf`,
        pageSize: "A4",
        orientation: "landscape",
        marginMm: 8
      });
    } catch (error) {
      toast.showToast(error instanceof Error ? error.message : "تعذر تصدير الجدوى إلى PDF.", "error");
    } finally {
      setExportingPdf(false);
    }
  };

  const transportAtReferenceKm = useMemo(() => {
    const load = state.operating.mixerLoadM3;
    if (load <= 0) return 0;
    return (SELLING_PRICE_REFERENCE_KM * 2 * state.operating.mixerFuelLiterPerKm * state.prices.dieselLiterPrice) / load;
  }, [state.operating.mixerLoadM3, state.operating.mixerFuelLiterPerKm, state.prices.dieselLiterPrice]);

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <Field label="شهر الجدوى">
              <Input type="month" value={state.month} onChange={(event) => setState({ ...state, month: event.target.value })} />
            </Field>
            <Button
              type="button"
              variant="secondary"
              loading={importProduction.isPending}
              disabled={!auth.has("reports.view")}
              onClick={() => importProduction.mutate()}
            >
              <Sparkles size={16} />
              جلب الإنتاج الفعلي من الإيصالات
            </Button>
            <div className="flex items-center gap-2">
              <Button type="button" onClick={saveInputs}>
                <Save size={16} />
                حفظ المدخلات
              </Button>
              {lastSavedAt && <span className="text-[11px] font-bold text-emerald-700">تم الحفظ {lastSavedAt}</span>}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="secondary" loading={exportingPdf} onClick={() => void exportPdf()}>
              <FileDown size={16} />
              تصدير PDF
            </Button>
            <Button type="button" variant="secondary" loading={printing} onClick={() => void printSheet()}>
              <Printer size={16} />
              طباعة
            </Button>
            <Button type="button" variant="secondary" onClick={resetAll}>
              <RefreshCw size={16} />
              إعادة تعيين
            </Button>
          </div>
        </div>
        <p className="mt-3 flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold leading-6 text-blue-900">
          <Calculator size={16} className="mt-0.5 shrink-0" />
          <span>
            خلطات تقديرية استرشادية متوافقة مع عيارات الكود العربي السوري، وليست تصميم خلطة معتمداً. عدّل الكميات حسب موادك ونتائج المخابر.
            {importedNote && <span className="mt-1 block text-blue-800">{importedNote}</span>}
          </span>
        </p>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="mb-3 text-sm font-black text-slate-900">أسعار المواد (USD)</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <Field label="سعر كغ الإسمنت">
            <Input type="number" min={0} step="0.001" value={state.prices.cementKgPrice} onChange={(event) => updatePrice("cementKgPrice", event.target.value)} />
            <span className="mt-1 block text-[10px] font-bold leading-4 text-slate-500">سعر الكيلوغرام. إذا كان سعر الطن 105$ فأدخل 0.105</span>
          </Field>
          <Field label="سعر م³ الرمل">
            <Input type="number" min={0} step="0.01" value={state.prices.sandM3Price} onChange={(event) => updatePrice("sandM3Price", event.target.value)} />
          </Field>
          <Field label="سعر م³ العدسية">
            <Input type="number" min={0} step="0.01" value={state.prices.peaGravelM3Price} onChange={(event) => updatePrice("peaGravelM3Price", event.target.value)} />
          </Field>
          <Field label="سعر م³ البحص">
            <Input type="number" min={0} step="0.01" value={state.prices.gravelM3Price} onChange={(event) => updatePrice("gravelM3Price", event.target.value)} />
          </Field>
          <Field label="سعر م³ رمل المازار">
            <Input type="number" min={0} step="0.01" value={state.prices.mazaraSandM3Price} onChange={(event) => updatePrice("mazaraSandM3Price", event.target.value)} />
          </Field>
          <Field label="سعر لتر المازوت">
            <Input type="number" min={0} step="0.01" value={state.prices.dieselLiterPrice} onChange={(event) => updatePrice("dieselLiterPrice", event.target.value)} />
          </Field>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="mb-3 text-sm font-black text-slate-900">التكاليف الشهرية والتشغيل</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
          <Field label="أجور عمال شهرية USD">
            <Input type="number" min={0} step="0.01" value={state.operating.laborCost} onChange={(event) => updateOperating("laborCost", event.target.value)} />
          </Field>
          <Field label="كهرباء شهرية USD">
            <Input type="number" min={0} step="0.01" value={state.operating.electricityCost} onChange={(event) => updateOperating("electricityCost", event.target.value)} />
          </Field>
          <Field label="صيانة شهرية USD">
            <Input type="number" min={0} step="0.01" value={state.operating.maintenanceCost} onChange={(event) => updateOperating("maintenanceCost", event.target.value)} />
          </Field>
          <Field label="مصاريف أخرى شهرية USD">
            <Input type="number" min={0} step="0.01" value={state.operating.otherOverheads} onChange={(event) => updateOperating("otherOverheads", event.target.value)} />
          </Field>
          <Field label="مازوت المجبل لتر/م³">
            <Input type="number" min={0} step="0.01" value={state.operating.plantDieselLiterPerM3} onChange={(event) => updateOperating("plantDieselLiterPerM3", event.target.value)} />
          </Field>
          <Field label="متوسط مسافة النقل كم">
            <Input type="number" min={0} step="1" value={state.operating.averageTransportKm} onChange={(event) => updateOperating("averageTransportKm", event.target.value)} />
          </Field>
          <Field label="حمولة الخلاطة م³">
            <Input type="number" min={0} step="0.5" value={state.operating.mixerLoadM3} onChange={(event) => updateOperating("mixerLoadM3", event.target.value)} />
          </Field>
          <Field label="استهلاك الخلاطة لتر/كم">
            <Input type="number" min={0} step="0.01" value={state.operating.mixerFuelLiterPerKm} onChange={(event) => updateOperating("mixerFuelLiterPerKm", event.target.value)} />
          </Field>
          <Field label="سعر بيع م³ عيار 300 على 20 كم USD">
            <Input type="number" min={0} step="0.01" value={state.operating.sellingPriceGrade300At20Km} onChange={(event) => updateOperating("sellingPriceGrade300At20Km", event.target.value)} />
            <span className="mt-1 block text-[10px] font-bold leading-4 text-slate-500">
              يُطرح منه نقل 20 كم ({formatMoney(transportAtReferenceKm)}) للحصول على سعر المصنع، ثم يُضاف النقل لكل مسافة.
            </span>
          </Field>
          <Field label="فرق كل 50 كغ USD">
            <Input type="number" min={0} step="0.01" value={state.operating.gradePriceStepPer50Kg} onChange={(event) => updateOperating("gradePriceStepPer50Kg", event.target.value)} />
          </Field>
          <Field label="هامش الربح المستهدف %">
            <Input type="number" min={0} max={95} step="1" value={state.operating.targetMarginPercent} onChange={(event) => updateOperating("targetMarginPercent", event.target.value)} />
          </Field>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-black text-slate-900">الخلطات الافتراضية والإنتاج الشهري (بالوزن)</h2>
          <span className="text-xs font-bold text-slate-500">إجمالي الإنتاج: {formatQty(summary.totalProductionM3)} م³</span>
        </div>
        <p className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold leading-6 text-amber-900">
          اكتب كمية الإنتاج لكل عيار يدوياً في العمود الملوّن، ويُحدَّث الجدول فوراً. زر «جلب الإنتاج الفعلي من الإيصالات» يعبّئ الكميات من إيصالات الشهر المحدد ويستبدل القيم اليدوية.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] border-collapse text-center text-xs">
            <thead>
              <tr className="bg-slate-100 text-slate-700">
                <th className="border border-slate-200 p-2 font-black">العيار</th>
                <th className="border border-slate-200 p-2 font-black">إسمنت كغ/م³</th>
                <th className="border border-slate-200 p-2 font-black">رمل كغ/م³</th>
                <th className="border border-slate-200 p-2 font-black">عدسية كغ/م³</th>
                <th className="border border-slate-200 p-2 font-black">بحص كغ/م³</th>
                <th className="border border-slate-200 p-2 font-black">رمل مازار كغ/م³</th>
                <th className="border border-slate-200 bg-amber-100 p-2 font-black">الإنتاج اليدوي م³</th>
                <th className="border border-slate-200 p-2 font-black">تكلفة المواد/م³</th>
                <th className="border border-slate-200 p-2 font-black">تكلفة مواد الشهر</th>
              </tr>
            </thead>
            <tbody>
              {state.mixes.map((mix) => {
                const materialCost = materialCostPerM3(mix, state.prices);
                return (
                  <tr key={mix.grade} className="odd:bg-white even:bg-slate-50">
                    <td className="border border-slate-200 p-1.5 font-black text-slate-800">{mix.label}</td>
                    <td className="border border-slate-200 p-1"><Input className="h-9 text-center" type="number" min={0} step="1" value={mix.cementKgPerM3} aria-label={`إسمنت كغ - عيار ${mix.grade}`} onChange={(event) => updateMix(mix.grade, "cementKgPerM3", event.target.value)} /></td>
                    <td className="border border-slate-200 p-1"><Input className="h-9 text-center" type="number" min={0} step="1" value={mix.sandKgPerM3} aria-label={`رمل كغ - عيار ${mix.grade}`} onChange={(event) => updateMix(mix.grade, "sandKgPerM3", event.target.value)} /></td>
                    <td className="border border-slate-200 p-1"><Input className="h-9 text-center" type="number" min={0} step="1" value={mix.peaGravelKgPerM3} aria-label={`عدسية كغ - عيار ${mix.grade}`} onChange={(event) => updateMix(mix.grade, "peaGravelKgPerM3", event.target.value)} /></td>
                    <td className="border border-slate-200 p-1"><Input className="h-9 text-center" type="number" min={0} step="1" value={mix.gravelKgPerM3} aria-label={`بحص كغ - عيار ${mix.grade}`} onChange={(event) => updateMix(mix.grade, "gravelKgPerM3", event.target.value)} /></td>
                    <td className="border border-slate-200 p-1"><Input className="h-9 text-center" type="number" min={0} step="1" value={mix.mazaraSandKgPerM3} aria-label={`رمل مازار كغ - عيار ${mix.grade}`} onChange={(event) => updateMix(mix.grade, "mazaraSandKgPerM3", event.target.value)} /></td>
                    <td className="border border-slate-200 bg-amber-50 p-1"><Input className="h-9 border-amber-300 bg-white text-center font-black" type="number" min={0} step="1" value={mix.productionM3} aria-label={`الإنتاج م3 - عيار ${mix.grade}`} onChange={(event) => updateMix(mix.grade, "productionM3", event.target.value)} /></td>
                    <td className="border border-slate-200 p-2 font-black text-slate-700">{formatMoney(materialCost)}</td>
                    <td className="border border-slate-200 p-2 font-black text-slate-900">{formatMoney(materialCost * mix.productionM3)}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="bg-blue-50 text-blue-950">
                <td className="border border-slate-200 p-2 font-black" colSpan={6}>الإجمالي</td>
                <td className="border border-slate-200 p-2 font-black">{formatQty(summary.totalProductionM3)}</td>
                <td className="border border-slate-200 p-2" />
                <td className="border border-slate-200 p-2 font-black">{formatMoney(summary.totalMaterialCost)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs font-bold leading-6 text-slate-600">
          الأوزان تُحوَّل إلى أحجام للشراء بالكثافات المتعارف عليها: رمل {aggregateBulkDensities.sandKgPerM3} كغ/م³، عدسية {aggregateBulkDensities.peaGravelKgPerM3}، بحص {aggregateBulkDensities.gravelKgPerM3}، رمل مازار {aggregateBulkDensities.mazaraSandKgPerM3}.
          تكلفة المواد = (الوزن ÷ الكثافة × سعر الم³) لكل مادة + وزن الإسمنت × سعر الكيلوغرام.
        </p>
      </section>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-6">
        <Kpi title="الإنتاج الشهري" value={`${formatQty(summary.totalProductionM3)} م³`} />
        <Kpi title="تكلفة المواد" value={formatMoney(summary.totalMaterialCost)} />
        <Kpi title="إجمالي التكاليف" value={formatMoney(summary.totalCost)} />
        <Kpi title="الإيراد المتوقع" value={formatMoney(summary.totalRevenue)} />
        <Kpi title="الربح الشهري" value={formatMoney(summary.totalProfit)} tone={summary.totalProfit >= 0 ? "success" : "danger"} />
        <Kpi
          title="متوسط تكلفة المتر"
          value={formatMoney(summary.averageCostPerM3)}
          hint={`متوسط البيع ${formatMoney(summary.averageSellingPricePerM3)}`}
        />
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="mb-3 text-sm font-black text-slate-900">تكلفة المتر المكعب الحقيقية حسب العيار</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1050px] border-collapse text-center text-xs">
            <thead>
              <tr className="bg-slate-100 text-slate-700">
                <th className="border border-slate-200 p-2 font-black">العيار</th>
                <th className="border border-slate-200 p-2 font-black">الإنتاج م³</th>
                <th className="border border-slate-200 p-2 font-black">المواد/م³</th>
                <th className="border border-slate-200 p-2 font-black">مازوت المجبل/م³</th>
                <th className="border border-slate-200 p-2 font-black">تكاليف مشتركة/م³</th>
                <th className="border border-slate-200 p-2 font-black">نقل/م³</th>
                <th className="border border-slate-200 p-2 font-black">تكلفة المتر</th>
                <th className="border border-slate-200 p-2 font-black">سعر البيع/م³</th>
                <th className="border border-slate-200 p-2 font-black">ربح المتر</th>
                <th className="border border-slate-200 p-2 font-black">الربح الشهري</th>
                <th className="border border-slate-200 p-2 font-black">الهامش %</th>
              </tr>
            </thead>
            <tbody>
              {summary.rows.map((row) => (
                <tr key={row.grade} className="odd:bg-white even:bg-slate-50">
                  <td className="border border-slate-200 p-2 font-black text-slate-800">{row.label}</td>
                  <td className="border border-slate-200 p-2 font-bold">{formatQty(row.productionM3)}</td>
                  <td className="border border-slate-200 p-2">{formatMoney(row.materialCostPerM3)}</td>
                  <td className="border border-slate-200 p-2">{formatMoney(row.plantDieselCostPerM3)}</td>
                  <td className="border border-slate-200 p-2">{formatMoney(row.sharedCostPerM3)}</td>
                  <td className="border border-slate-200 p-2">{formatMoney(row.transportCostPerM3)}</td>
                  <td className="border border-slate-200 p-2 font-black">{formatMoney(row.totalCostPerM3)}</td>
                  <td className="border border-slate-200 p-2 font-black text-blue-800">{formatMoney(row.sellingPricePerM3)}</td>
                  <td className={`border border-slate-200 p-2 font-black ${row.profitPerM3 >= 0 ? "text-emerald-700" : "text-red-700"}`}>{formatMoney(row.profitPerM3)}</td>
                  <td className={`border border-slate-200 p-2 font-black ${row.profit >= 0 ? "text-emerald-700" : "text-red-700"}`}>{formatMoney(row.profit)}</td>
                  <td className={`border border-slate-200 p-2 font-black ${row.marginPercent >= 0 ? "text-emerald-700" : "text-red-700"}`}>{formatQty(row.marginPercent)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs font-bold leading-6 text-amber-900">
          التكاليف المشتركة ({formatMoney(summary.totalSharedCost)} شهرياً) جرى توزيعها على {formatQty(summary.totalProductionM3)} م³.
          النقل محسوب ذهاباً وعودة من مازوت الخلاطة، وسعر البيع يشمل أجرة النقل على أساس متوسط مسافة {formatQty(state.operating.averageTransportKm)} كم.
        </p>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-black text-slate-900">جدول سعر المتر حسب المسافة (10–140 كم)</h2>
          <div className="flex items-end gap-2">
            <Field label="الخلطة المرجعية">
              <Select
                value={referenceMix.grade}
                onChange={(event) => setState({ ...state, referenceGrade: Number(event.target.value) })}
              >
                {state.mixes.map((mix) => (
                  <option key={mix.grade} value={mix.grade}>{mix.label}</option>
                ))}
              </Select>
            </Field>
          </div>
        </div>
        <div className="max-h-[620px] overflow-auto">
          <table className="w-full min-w-[900px] border-collapse text-center text-xs">
            <thead className="sticky top-0 z-10 bg-slate-100 text-slate-700">
              <tr>
                <th className="border border-slate-200 p-2 font-black">المسافة كم</th>
                <th className="border border-slate-200 p-2 font-black">ذهاب وعودة كم</th>
                <th className="border border-slate-200 p-2 font-black">مازوت/م³ لتر</th>
                <th className="border border-slate-200 p-2 font-black">أجرة النقل/م³</th>
                <th className="border border-slate-200 p-2 font-black">التكلفة الكلية/م³</th>
                <th className="border border-slate-200 p-2 font-black">سعر البيع/م³</th>
                <th className="border border-slate-200 p-2 font-black">ربح/م³</th>
                <th className="border border-slate-200 p-2 font-black">الهامش %</th>
                <th className="border border-slate-200 p-2 font-black">سعر مقترح لهامش {formatQty(state.operating.targetMarginPercent)}%</th>
              </tr>
            </thead>
            <tbody>
              {distanceRows.map((row) => {
                const suggested = suggestedSellingPriceWithMargin(row.totalCostPerM3, state.operating.targetMarginPercent);
                return (
                  <tr key={row.distanceKm} className={row.distanceKm % 20 === 0 ? "bg-blue-50 font-black" : "odd:bg-white even:bg-slate-50"}>
                    <td className="border border-slate-200 p-2">{formatQty(row.distanceKm)}</td>
                    <td className="border border-slate-200 p-2">{formatQty(row.roundTripKm)}</td>
                    <td className="border border-slate-200 p-2">{formatQty(row.dieselLitersPerM3)}</td>
                    <td className="border border-slate-200 p-2">{formatMoney(row.transportCostPerM3)}</td>
                    <td className="border border-slate-200 p-2">{formatMoney(row.totalCostPerM3)}</td>
                    <td className="border border-slate-200 p-2 text-blue-800">{formatMoney(row.sellingPricePerM3)}</td>
                    <td className={`border border-slate-200 p-2 ${row.profitPerM3 >= 0 ? "text-emerald-700" : "text-red-700"}`}>{formatMoney(row.profitPerM3)}</td>
                    <td className="border border-slate-200 p-2">{formatQty(row.marginPercent)}%</td>
                    <td className="border border-slate-200 p-2 text-slate-700">{formatMoney(suggested)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs font-bold leading-6 text-slate-600">
          المعادلة: سعر المصنع = سعر عيار 300 على 20 كم − (2 × 20 × استهلاك الخلاطة × سعر المازوت ÷ الحمولة)، ثم سعر أي مسافة = سعر المصنع + 2 × المسافة × الاستهلاك × سعر المازوت ÷ الحمولة + فرق العيار ({formatQty(state.operating.gradePriceStepPer50Kg)}$ لكل 50 كغ إسمنت).
          عند 20 كم للعيار 300 يعود السعر إلى {formatMoney(state.operating.sellingPriceGrade300At20Km)}.
          حمولة الخلاطة {formatQty(state.operating.mixerLoadM3)} م³ واستهلاكها {formatQty(state.operating.mixerFuelLiterPerKm)} لتر/كم، وسعر لتر المازوت {formatMoney(state.prices.dieselLiterPrice)}.
        </p>
      </section>
    </div>
  );
}

function Kpi({ title, value, hint, tone = "neutral" }: { title: string; value: string; hint?: string; tone?: "neutral" | "success" | "danger" }): JSX.Element {
  const toneClass = tone === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-900" : tone === "danger" ? "border-red-200 bg-red-50 text-red-900" : "border-line bg-white text-ink";
  return (
    <div className={`rounded-xl border p-4 shadow-sm ${toneClass}`}>
      <div className="mb-2 text-xs font-black text-slate-500">{title}</div>
      <div className="text-xl font-black">{value}</div>
      {hint && <div className="mt-1 text-[11px] font-bold text-slate-500">{hint}</div>}
    </div>
  );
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
      default:
        return "&#39;";
    }
  });
}

function buildMonthlyPrintHtml(input: {
  state: MonthlyFeasibilityState;
  summary: ReturnType<typeof buildMonthlyFeasibility>;
  referenceMix: MonthlyMixDesign;
  distanceRows: ReturnType<typeof buildDistancePriceTable>;
  importedNote: string;
}): string {
  const { state, summary, referenceMix, distanceRows, importedNote } = input;
  const mixRows = summary.rows
    .map(
      (row) => `<tr><td>${escapeHtml(row.label)}</td><td>${formatQty(row.productionM3)}</td><td>${formatMoney(row.materialCostPerM3)}</td><td>${formatMoney(row.plantDieselCostPerM3)}</td><td>${formatMoney(row.sharedCostPerM3)}</td><td>${formatMoney(row.transportCostPerM3)}</td><td>${formatMoney(row.totalCostPerM3)}</td><td>${formatMoney(row.sellingPricePerM3)}</td><td>${formatMoney(row.profitPerM3)}</td><td>${formatQty(row.marginPercent)}%</td></tr>`
    )
    .join("");
  const distanceTableRows = distanceRows
    .map(
      (row) => `<tr><td>${formatQty(row.distanceKm)}</td><td>${formatQty(row.roundTripKm)}</td><td>${formatQty(row.dieselLitersPerM3)}</td><td>${formatMoney(row.transportCostPerM3)}</td><td>${formatMoney(row.totalCostPerM3)}</td><td>${formatMoney(row.sellingPricePerM3)}</td><td>${formatMoney(row.profitPerM3)}</td><td>${formatQty(row.marginPercent)}%</td><td>${formatMoney(suggestedSellingPriceWithMargin(row.totalCostPerM3, state.operating.targetMarginPercent))}</td></tr>`
    )
    .join("");

  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8" />
<style>
  @page { size: A4 landscape; margin: 8mm; }
  body { font-family: Tahoma, Arial, sans-serif; color: #172033; margin: 0; font-size: 10px; }
  h1 { margin: 0 0 4px; font-size: 18px; }
  h2 { margin: 14px 0 6px; font-size: 12px; }
  .muted { color: #526071; font-weight: 700; }
  .totals { display: flex; flex-wrap: wrap; gap: 12px; margin: 10px 0; font-weight: 800; font-size: 10px; }
  table { width: 100%; border-collapse: collapse; margin-top: 6px; }
  th, td { border: 1px solid #94a3b8; padding: 4px; text-align: center; font-weight: 700; }
  th { background: #edf4ff; font-weight: 900; }
  thead { display: table-header-group; }
  tr { break-inside: avoid; }
  .distance-page { break-before: page; }
  table.compact th, table.compact td { padding: 2.5px 4px; font-size: 9px; }
  .note { margin-top: 10px; border: 1px solid #fcd34d; background: #fffbeb; color: #92400e; padding: 6px; font-weight: 800; }
</style>
</head>
<body>
  <h1>جدول الجدوى الاقتصادية الشهرية</h1>
  <div class="muted">الشهر: ${escapeHtml(state.month)} — خلطة المسافات المرجعية: ${escapeHtml(referenceMix.label)}</div>
  <div class="totals">
    <span>الإنتاج: ${formatQty(summary.totalProductionM3)} م³</span>
    <span>المواد: ${formatMoney(summary.totalMaterialCost)}</span>
    <span>التكاليف الكلية: ${formatMoney(summary.totalCost)}</span>
    <span>الإيراد: ${formatMoney(summary.totalRevenue)}</span>
    <span>الربح: ${formatMoney(summary.totalProfit)}</span>
    <span>متوسط تكلفة المتر: ${formatMoney(summary.averageCostPerM3)}</span>
  </div>
  <div class="totals">
    <span>إسمنت: ${formatMoney(state.prices.cementKgPrice)}/كغ</span>
    <span>رمل: ${formatMoney(state.prices.sandM3Price)}/م³</span>
    <span>عدسية: ${formatMoney(state.prices.peaGravelM3Price)}/م³</span>
    <span>بحص: ${formatMoney(state.prices.gravelM3Price)}/م³</span>
    <span>رمل مازار: ${formatMoney(state.prices.mazaraSandM3Price)}/م³</span>
    <span>مازوت: ${formatMoney(state.prices.dieselLiterPrice)}/لتر</span>
    <span>بيع عيار 300 على 20 كم: ${formatMoney(state.operating.sellingPriceGrade300At20Km)}</span>
  </div>
  <h2>تكلفة المتر حسب العيار</h2>
  <table>
    <thead><tr><th>العيار</th><th>الإنتاج م³</th><th>المواد/م³</th><th>مازوت المجبل/م³</th><th>تكاليف مشتركة/م³</th><th>نقل/م³</th><th>تكلفة المتر</th><th>سعر البيع/م³</th><th>ربح/م³</th><th>الهامش</th></tr></thead>
    <tbody>${mixRows}</tbody>
  </table>
  <h2 class="distance-page">سعر المتر حسب المسافة — ${escapeHtml(referenceMix.label)}</h2>
  <table class="compact">
    <thead><tr><th>المسافة كم</th><th>ذهاب وعودة</th><th>مازوت/م³</th><th>أجرة النقل/م³</th><th>التكلفة/م³</th><th>سعر البيع/م³</th><th>ربح/م³</th><th>الهامش</th><th>سعر مقترح ${formatQty(state.operating.targetMarginPercent)}%</th></tr></thead>
    <tbody>${distanceTableRows}</tbody>
  </table>
  <div class="note">
    خلطات تقديرية استرشادية بالوزن (رمل ${aggregateBulkDensities.sandKgPerM3}، عدسية ${aggregateBulkDensities.peaGravelKgPerM3}، بحص ${aggregateBulkDensities.gravelKgPerM3}، رمل مازار ${aggregateBulkDensities.mazaraSandKgPerM3} كغ/م³) وليست تصميم خلطة معتمداً.
    سعر عيار 300 على 20 كم هو السعر المدخل، والنقل محسوب ذهاباً وعودة بحمولة ${formatQty(state.operating.mixerLoadM3)} م³ واستهلاك ${formatQty(state.operating.mixerFuelLiterPerKm)} لتر/كم.
    ${importedNote ? escapeHtml(importedNote) : ""}
  </div>
</body>
</html>`;
}
