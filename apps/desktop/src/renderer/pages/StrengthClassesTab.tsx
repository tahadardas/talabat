import { useMemo } from "react";
import { FlaskConical, Save } from "lucide-react";
import { buildStrengthClassAnalysis, SELLING_PRICE_REFERENCE_KM, strengthClassByGrade } from "@ready-mix/domain";
import { Button, Field, Input } from "../components/ui";
import { formatMoney, formatQty, toNumber, useMonthlyFeasibility } from "./monthlyFeasibilityState";

export function StrengthClassesTab(): JSX.Element {
  const { state, setState, lastSavedAt, saveInputs } = useMonthlyFeasibility();
  const analysis = useMemo(
    () => buildStrengthClassAnalysis(state.mixes, state.prices, state.operating, state.admixture),
    [state.mixes, state.prices, state.operating, state.admixture]
  );

  const updateAdmixturePrice = (value: string): void => {
    setState((current) => ({
      ...current,
      admixture: { ...current.admixture, literPrice: toNumber(value) }
    }));
  };

  const updateDose = (grade: number, value: string): void => {
    setState((current) => ({
      ...current,
      admixture: {
        ...current.admixture,
        litersPerM3ByGrade: { ...current.admixture.litersPerM3ByGrade, [grade]: toNumber(value) }
      }
    }));
  };

  const classesNote = state.mixes
    .map((mix) => `${strengthClassByGrade[mix.grade] ?? `B${mix.grade}`} = عيار ${mix.grade}`)
    .join("، ");

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <Field label="سعر لتر الملدن USD">
              <Input
                type="number"
                min={0}
                step="0.01"
                value={state.admixture.literPrice}
                onChange={(event) => updateAdmixturePrice(event.target.value)}
              />
              <span className="mt-1 block text-[10px] font-bold leading-4 text-slate-500">
                السعر لليتر الواحد؛ تكلفته لكل متر = الجرعة لتر/م³ × هذا السعر.
              </span>
            </Field>
            <div className="flex items-center gap-2">
              <Button type="button" onClick={saveInputs}>
                <Save size={16} />
                حفظ المدخلات
              </Button>
              {lastSavedAt && <span className="text-[11px] font-bold text-emerald-700">تم الحفظ {lastSavedAt}</span>}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold leading-6 text-slate-600">
            الإنتاج الشهري: <span className="font-black text-slate-900">{formatQty(analysis.totalProductionM3)} م³</span>
            <br />
            سعر عيار 300 على {SELLING_PRICE_REFERENCE_KM} كم: <span className="font-black text-slate-900">{formatMoney(state.operating.sellingPriceGrade300At20Km)}</span>
          </div>
        </div>
        <p className="mt-3 flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold leading-6 text-blue-900">
          <FlaskConical size={16} className="mt-0.5 shrink-0" />
          <span>
            هذه الصفحة تأخذ نفس أسعار المواد والتكاليف الشهرية والمسافات وسعر البيع من صفحة الجدوى الشهرية، وتضيف عليها الملدن فقط.
            <span className="mt-1 block text-blue-800">المقاومات: {classesNote}.</span>
          </span>
        </p>
        {analysis.totalProductionM3 <= 0 && (
          <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold leading-6 text-amber-900">
            لا يوجد إنتاج شهري بعد؛ أدخل كميات الإنتاج في صفحة «الجدوى الشهرية التقديرية» لتظهر التكاليف المشتركة والربح الشهري هنا.
          </p>
        )}
      </div>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-6">
        <Kpi title="الإنتاج الشهري" value={`${formatQty(analysis.totalProductionM3)} م³`} />
        <Kpi title="تكلفة المواد" value={formatMoney(analysis.totalMaterialCost)} />
        <Kpi title="تكلفة الملدن" value={formatMoney(analysis.totalAdmixtureCost)} />
        <Kpi title="إجمالي التكاليف" value={formatMoney(analysis.totalCost)} />
        <Kpi title="الإيراد المتوقع" value={formatMoney(analysis.totalRevenue)} />
        <Kpi title="الربح الشهري" value={formatMoney(analysis.totalProfit)} tone={analysis.totalProfit >= 0 ? "success" : "danger"} />
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="mb-3 text-sm font-black text-slate-900">تكلفة المتر حسب المقاومة</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1240px] border-collapse text-center text-xs">
            <thead>
              <tr className="bg-slate-100 text-slate-700">
                <th className="border border-slate-200 p-2 font-black">المقاومة</th>
                <th className="border border-slate-200 p-2 font-black">الإسمنت كغ/م³</th>
                <th className="border border-slate-200 p-2 font-black">الإنتاج م³</th>
                <th className="border border-slate-200 p-2 font-black">المواد/م³</th>
                <th className="border border-slate-200 bg-amber-100 p-2 font-black">الملدن لتر/م³</th>
                <th className="border border-slate-200 p-2 font-black">تكلفة الملدن/م³</th>
                <th className="border border-slate-200 p-2 font-black">مازوت ونقل/م³</th>
                <th className="border border-slate-200 p-2 font-black">تكاليف مشتركة/م³</th>
                <th className="border border-slate-200 p-2 font-black">التكلفة/م³</th>
                <th className="border border-slate-200 p-2 font-black">سعر البيع/م³</th>
                <th className="border border-slate-200 p-2 font-black">ربح/م³</th>
                <th className="border border-slate-200 p-2 font-black">الربح الشهري</th>
                <th className="border border-slate-200 p-2 font-black">الهامش %</th>
              </tr>
            </thead>
            <tbody>
              {analysis.rows.map((row) => (
                <tr key={row.grade} className="odd:bg-white even:bg-slate-50">
                  <td className="border border-slate-200 p-2 font-black text-slate-900">
                    {row.strengthClass}
                    <span className="mt-0.5 block text-[10px] font-bold text-slate-500">{row.label}</span>
                  </td>
                  <td className="border border-slate-200 p-2">{formatQty(row.cementKgPerM3)}</td>
                  <td className="border border-slate-200 p-2 font-bold">{formatQty(row.productionM3)}</td>
                  <td className="border border-slate-200 p-2">{formatMoney(row.materialCostPerM3)}</td>
                  <td className="border border-slate-200 bg-amber-50 p-1">
                    <Input
                      className="h-9 border-amber-300 bg-white text-center font-black"
                      type="number"
                      min={0}
                      step="0.1"
                      value={row.admixtureLitersPerM3}
                      onChange={(event) => updateDose(row.grade, event.target.value)}
                    />
                  </td>
                  <td className="border border-slate-200 p-2 font-black">{formatMoney(row.admixtureCostPerM3)}</td>
                  <td className="border border-slate-200 p-2">{formatMoney(row.plantDieselCostPerM3 + row.transportCostPerM3)}</td>
                  <td className="border border-slate-200 p-2">{formatMoney(row.sharedCostPerM3)}</td>
                  <td className="border border-slate-200 p-2 font-black">{formatMoney(row.totalCostPerM3)}</td>
                  <td className="border border-slate-200 p-2 font-black text-blue-800">{formatMoney(row.sellingPricePerM3)}</td>
                  <td className={`border border-slate-200 p-2 font-black ${row.profitPerM3 >= 0 ? "text-emerald-700" : "text-red-700"}`}>{formatMoney(row.profitPerM3)}</td>
                  <td className={`border border-slate-200 p-2 font-black ${row.profit >= 0 ? "text-emerald-700" : "text-red-700"}`}>{formatMoney(row.profit)}</td>
                  <td className={`border border-slate-200 p-2 font-black ${row.marginPercent >= 0 ? "text-emerald-700" : "text-red-700"}`}>{formatQty(row.marginPercent)}%</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-blue-50 text-blue-950">
                <td className="border border-slate-200 p-2 font-black" colSpan={2}>الإجمالي</td>
                <td className="border border-slate-200 p-2 font-black">{formatQty(analysis.totalProductionM3)}</td>
                <td className="border border-slate-200 p-2 font-black">{formatMoney(analysis.totalMaterialCost)}</td>
                <td className="border border-slate-200 p-2" />
                <td className="border border-slate-200 p-2 font-black">{formatMoney(analysis.totalAdmixtureCost)}</td>
                <td className="border border-slate-200 p-2" />
                <td className="border border-slate-200 p-2" />
                <td className="border border-slate-200 p-2" />
                <td className="border border-slate-200 p-2 font-black">{formatMoney(analysis.totalRevenue)}</td>
                <td className="border border-slate-200 p-2" />
                <td className="border border-slate-200 p-2 font-black">{formatMoney(analysis.totalProfit)}</td>
                <td className="border border-slate-200 p-2 font-black">{formatQty(analysis.marginPercent)}%</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs font-bold leading-6 text-slate-600">
          متوسط تكلفة المتر {formatMoney(analysis.averageCostPerM3)} ومتوسط البيع {formatMoney(analysis.averageSellingPricePerM3)}.
          الأوزان والكثافات وسعر البيع على {SELLING_PRICE_REFERENCE_KM} كم تُدار من صفحة الجدوى الشهرية، والنقل هنا على أساس متوسط مسافة {formatQty(state.operating.averageTransportKm)} كم (عمود «مازوت ونقل» يجمع مازوت المجبل مع أجرة النقل).
          جرعات الملدن الاسترشادية 2–4 لتر/م³، عدّلها حسب توصية المورد ونتائج المخابر.
        </p>
      </section>
    </div>
  );
}

function Kpi({ title, value, tone = "neutral" }: { title: string; value: string; tone?: "neutral" | "success" | "danger" }): JSX.Element {
  const toneClass = tone === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-900" : tone === "danger" ? "border-red-200 bg-red-50 text-red-900" : "border-line bg-white text-ink";
  return (
    <div className={`rounded-xl border p-4 shadow-sm ${toneClass}`}>
      <div className="mb-2 text-xs font-black text-slate-500">{title}</div>
      <div className="text-xl font-black">{value}</div>
    </div>
  );
}
