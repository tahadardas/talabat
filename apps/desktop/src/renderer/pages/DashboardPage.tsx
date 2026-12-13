import { useQuery } from "@tanstack/react-query";
import { PageTitle, StatCard } from "../components/ui";
import { invokeApi } from "../lib/api";
import { useAuth } from "../lib/auth";
import type { DashboardSummary } from "../lib/types";
import { Truck, Layers, BarChart3, TrendingUp, Info, AlertTriangle, Printer, FileText } from "lucide-react";

function formatDateAr(dateStr: string): string {
  if (!dateStr) return "";
  const parts = dateStr.split("-");
  if (parts.length !== 3) return dateStr;
  const month = parts[1] || "";
  const day = parts[2] || "";
  return `${parseInt(day)}/${parseInt(month)}`;
}

function formatNumber(val: number): string {
  if (val === undefined || val === null) return "0";
  return val.toLocaleString("en-US", { maximumFractionDigits: 1 });
}

export function DashboardPage(): JSX.Element {
  const auth = useAuth();
  const dashboard = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => invokeApi<DashboardSummary>("dashboard.get", auth.token ?? undefined)
  });

  const data = dashboard.data;

  // -- 1. Casting Operations Trend calculations --
  const castingTrend = data?.castingTrend || [];
  const maxCastingQty = Math.ceil(Math.max(...castingTrend.map(d => d.quantityM3), 10) / 10) * 10;
  const maxCastingTickets = Math.max(...castingTrend.map(d => d.ticketCount), 5);

  const castingSvgWidth = 500;
  const castingSvgHeight = 220;
  const castingMarginLeft = 45;
  const castingMarginRight = 45;
  const castingMarginTop = 20;
  const castingMarginBottom = 35;
  const castingPlotWidth = castingSvgWidth - castingMarginLeft - castingMarginRight;
  const castingPlotHeight = castingSvgHeight - castingMarginTop - castingMarginBottom;
  const castingSpacing = castingTrend.length > 0 ? castingPlotWidth / castingTrend.length : 1;
  const castingColWidth = castingSpacing * 0.4;

  // -- 2. Cement stock movements trend calculations --
  const cementTrend = data?.cementTrend || [];
  const maxCement = Math.ceil(Math.max(...cementTrend.map(d => Math.max(d.consumptionKg, d.purchasesKg)), 1000) / 500) * 500;

  const cementSvgWidth = 500;
  const cementSvgHeight = 220;
  const cementMarginLeft = 45;
  const cementMarginRight = 20;
  const cementMarginTop = 20;
  const cementMarginBottom = 35;
  const cementPlotWidth = cementSvgWidth - cementMarginLeft - cementMarginRight;
  const cementPlotHeight = cementSvgHeight - cementMarginTop - cementMarginBottom;
  const cementSpacing = cementTrend.length > 0 ? cementPlotWidth / cementTrend.length : 1;
  const cementColWidth = (cementSpacing * 0.7) / 2;

  // -- 3. Concrete grade distribution --
  const grades = data?.gradeDistribution || [];
  const totalGradeM3 = grades.reduce((sum, g) => sum + g.quantityM3, 0) || 1;

  // -- 4. Vehicle status donut calculations --
  const vehicleStatus = data?.vehicleStatus || { good: 0, warning: 0, due: 0, total: 0 };
  const vTotal = vehicleStatus.total || 0;
  const pGood = vTotal > 0 ? (vehicleStatus.good / vTotal) * 100 : 0;
  const pWarning = vTotal > 0 ? (vehicleStatus.warning / vTotal) * 100 : 0;
  const pDue = vTotal > 0 ? (vehicleStatus.due / vTotal) * 100 : 0;

  const circ = 188.5; // 2 * Math.PI * 30
  const strokeGood = (pGood / 100) * circ;
  const strokeWarning = (pWarning / 100) * circ;
  const strokeDue = (pDue / 100) * circ;

  const offsetGood = 0;
  const offsetWarning = -strokeGood;
  const offsetDue = -(strokeGood + strokeWarning);

  // -- Production & Operational Alerts --
  const alerts: React.ReactNode[] = [];
  if (data) {
    if (data.cementBalanceKg < 20000) {
      alerts.push(
        <div key="cement-low" className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-sm text-amber-900 shadow-sm">
          <AlertTriangle className="h-5 w-5 flex-shrink-0 text-amber-600" />
          <div>
            <span className="font-black">رصيد الإسمنت منخفض!</span> رصيد الإسمنت الحالي هو <span className="font-sans font-bold">{formatNumber(data.cementBalanceKg)}</span> كغ، وهو أقل من الحد الآمن (<span className="font-sans font-bold">20,000</span> كغ).
          </div>
        </div>
      );
    }
    if (data.unpostedOrdersCount > 0) {
      alerts.push(
        <div key="unposted-orders" className="flex items-center gap-3 rounded-2xl border border-indigo-200 bg-indigo-50 px-4 py-3.5 text-sm text-indigo-900 shadow-sm">
          <FileText className="text-indigo-500 w-5 h-5 flex-shrink-0" />
          <div>
            <span className="font-black">طلبيات غير مرحلة!</span> يوجد <span className="font-sans font-bold">{data.unpostedOrdersCount}</span> طلبيات نشطة معلقة لم يتم ترحيلها بعد.
          </div>
        </div>
      );
    }
    if (data.unprintedTicketsCount > 0) {
      alerts.push(
        <div key="unprinted-tickets" className="flex items-center gap-3 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3.5 text-sm text-sky-900 shadow-sm">
          <Printer className="text-sky-500 w-5 h-5 flex-shrink-0" />
          <div>
            <span className="font-black">إيصالات غير مطبوعة!</span> هناك <span className="font-sans font-bold">{data.unprintedTicketsCount}</span> إيصالات تسليم نشطة لم تطبع بعد.
          </div>
        </div>
      );
    }
    if (data.oilAttentionCount > 0) {
      alerts.push(
        <div key="oil-attention" className="flex items-center gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm text-red-900 shadow-sm">
          <Truck className="h-5 w-5 flex-shrink-0 text-red-600" />
          <div>
            <span className="font-black">سيارات تجاوزت موعد الزيت!</span> هناك <span className="font-sans font-bold">{data.oilAttentionCount}</span> سيارات بحاجة إلى تغيير الزيت أو اقترب موعدها.
          </div>
        </div>
      );
    }
  }

  return (
    <section className="space-y-6">
      <PageTitle title="لوحة المؤشرات" />

      {/* Operational Alerts section */}
      {alerts.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {alerts}
        </div>
      )}

      {/* Top statistics cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard title="طلبيات اليوم" value={data?.todayOrdersCount ?? 0} />
        <StatCard title="كمية اليوم م3" value={data?.todayDeliveredQuantityM3 ?? 0} />
        <StatCard title="مصروف الإسمنت اليوم كغ" value={data?.todayCementOutKg ?? 0} />
        <StatCard title="رصيد الإسمنت كغ" value={data?.cementBalanceKg ?? 0} />
        <StatCard title="سيارات تحتاج انتباه" value={data?.oilAttentionCount ?? 0} />
      </div>

      {/* Main Charts Section */}
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-5">
        
        {/* Daily Casting Quantity Trend (60% width = 3 cols) */}
        <div className="surface-card flex flex-col justify-between p-5 md:col-span-3">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="rounded-lg bg-blue-50 p-1.5 text-blue-600 dark:bg-blue-900/20 dark:text-blue-400">
                  <TrendingUp size={18} />
                </div>
                <h3 className="font-black text-slate-700 text-sm">حجم عمليات الصب والإنتاج اليومي (آخر 7 أيام)</h3>
              </div>
              <div className="flex gap-4 text-[10px] font-bold">
                <span className="flex items-center gap-1.5 text-blue-600">
                  <span className="inline-block w-2.5 h-2.5 rounded-sm bg-blue-500/80"></span>
                  الكمية (م³)
                </span>
                <span className="flex items-center gap-1.5 text-indigo-600">
                  <span className="inline-block w-2.5 h-0.5 bg-indigo-500"></span>
                  عدد الرحلات
                </span>
              </div>
            </div>

            {castingTrend.length === 0 ? (
              <div className="h-[220px] flex items-center justify-center text-slate-400 text-sm">
                لا توجد بيانات حالياً لعمليات الصب
              </div>
            ) : (
              <div className="relative">
                <svg viewBox={`0 0 ${castingSvgWidth} ${castingSvgHeight}`} className="w-full h-auto">
                  <defs>
                    <linearGradient id="castingGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.8"/>
                      <stop offset="100%" stopColor="#60A5FA" stopOpacity="0.15"/>
                    </linearGradient>
                  </defs>

                  {/* Y-axis gridlines & labels */}
                  {[0, 1, 2, 3].map((level) => {
                    const y = castingMarginTop + (castingPlotHeight * (3 - level)) / 3;
                    const qtyVal = (maxCastingQty * level) / 3;
                    const ticketVal = (maxCastingTickets * level) / 3;
                    return (
                      <g key={level} className="opacity-70">
                        {/* Horizontal line */}
                        <line 
                          x1={castingMarginLeft} 
                          y1={y} 
                          x2={castingSvgWidth - castingMarginRight} 
                          y2={y} 
                          stroke="#F1F5F9" 
                          strokeWidth="1.5"
                          strokeDasharray={level === 0 ? "none" : "3 3"} 
                        />
                        {/* Left labels (Quantity m3) */}
                        <text 
                          x={castingMarginLeft - 8} 
                          y={y + 3} 
                          textAnchor="end" 
                          className="text-[9px] font-sans font-bold fill-slate-400"
                        >
                          {Math.round(qtyVal)}
                        </text>
                        {/* Right labels (Tickets count) */}
                        <text 
                          x={castingSvgWidth - castingMarginRight + 8} 
                          y={y + 3} 
                          textAnchor="start" 
                          className="text-[9px] font-sans font-bold fill-indigo-400"
                        >
                          {Math.round(ticketVal)}
                        </text>
                      </g>
                    );
                  })}

                  {/* Columns for quantities */}
                  {castingTrend.map((d, i) => {
                    const cx = castingMarginLeft + i * castingSpacing + castingSpacing / 2;
                    const colX = cx - castingColWidth / 2;
                    const colH = (d.quantityM3 / maxCastingQty) * castingPlotHeight;
                    const colY = castingMarginTop + castingPlotHeight - colH;

                    return (
                      <g key={d.date} className="group/bar">
                        <rect
                          x={colX}
                          y={colY}
                          width={castingColWidth}
                          height={Math.max(colH, 1)}
                          rx="3"
                          fill="url(#castingGrad)"
                          className="transition-all duration-300 hover:fill-blue-500 cursor-pointer"
                        >
                          <title>{`التاريخ: ${d.date}\nالكمية: ${formatNumber(d.quantityM3)} م³`}</title>
                        </rect>
                        {/* Date label at bottom */}
                        <text
                          x={cx}
                          y={castingMarginTop + castingPlotHeight + 16}
                          textAnchor="middle"
                          className="text-[9px] font-bold font-sans fill-slate-400"
                        >
                          {formatDateAr(d.date)}
                        </text>
                      </g>
                    );
                  })}

                  {/* Path line for tickets */}
                  {castingTrend.length > 0 && (
                    <path
                      d={castingTrend.map((d, i) => {
                        const cx = castingMarginLeft + i * castingSpacing + castingSpacing / 2;
                        const cy = castingMarginTop + castingPlotHeight - (d.ticketCount / maxCastingTickets) * castingPlotHeight;
                        return `${i === 0 ? "M" : "L"} ${cx} ${cy}`;
                      }).join(" ")}
                      fill="none"
                      stroke="#6366F1"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="drop-shadow-[0_2px_4px_rgba(99,102,241,0.2)]"
                    />
                  )}

                  {/* Dots for tickets */}
                  {castingTrend.map((d, i) => {
                    const cx = castingMarginLeft + i * castingSpacing + castingSpacing / 2;
                    const cy = castingMarginTop + castingPlotHeight - (d.ticketCount / maxCastingTickets) * castingPlotHeight;

                    return (
                      <circle
                        key={d.date}
                        cx={cx}
                        cy={cy}
                        r="4"
                        fill="#6366F1"
                        stroke="#FFFFFF"
                        strokeWidth="1.5"
                        className="transition-all duration-200 hover:r-6 cursor-pointer"
                      >
                        <title>{`التاريخ: ${d.date}\nعدد النقلات: ${d.ticketCount}`}</title>
                      </circle>
                    );
                  })}
                </svg>
              </div>
            )}
          </div>
        </div>

        {/* Concrete Grades Distribution (40% width = 2 cols) */}
        <div className="surface-card flex flex-col justify-between p-5 md:col-span-2">
          <div>
            <div className="flex items-center gap-2 mb-4">
              <div className="rounded-lg bg-indigo-50 p-1.5 text-indigo-600 dark:bg-indigo-900/20 dark:text-indigo-400">
                <Layers size={18} />
              </div>
              <h3 className="font-black text-slate-700 text-sm">العيارات الأكثر طلباً واستخداماً (م3)</h3>
            </div>

            {grades.length === 0 ? (
              <div className="h-[200px] flex items-center justify-center text-slate-400 text-sm">
                لا توجد بيانات مسجلة لعيارات الخرسانة
              </div>
            ) : (
              <div className="space-y-4 pr-1">
                {grades.map((g, index) => {
                  const pct = Math.round((g.quantityM3 / totalGradeM3) * 100);
                  const colors = [
                    "from-blue-600 to-indigo-500",
                    "from-indigo-500 to-purple-500",
                    "from-emerald-500 to-teal-400",
                    "from-amber-500 to-orange-400",
                    "from-slate-500 to-slate-400"
                  ];
                  const barColor = colors[index % colors.length];

                  return (
                    <div key={g.gradeName} className="group">
                      <div className="flex items-center justify-between text-xs font-bold text-slate-700 mb-1">
                        <span className="truncate max-w-[150px]">{g.gradeName}</span>
                        <span className="text-slate-500 font-sans">{formatNumber(g.quantityM3)} م³ ({pct}%)</span>
                      </div>
                      <div className="w-full bg-slate-100 dark:bg-slate-800 h-2.5 rounded-full overflow-hidden">
                        <div
                          className={`h-full bg-gradient-to-l ${barColor} rounded-full transition-all duration-1000`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          
          <div className="flex items-center gap-1.5 text-[10px] text-slate-400 mt-4 border-t border-slate-50 pt-3">
            <Info size={12} />
            <span>يمثل إجمالي الإنتاج الفعلي للعيارات والخلطات النشطة</span>
          </div>
        </div>

        {/* Cement Out & Purchase Trend (60% width = 3 cols) */}
        <div className="surface-card flex flex-col justify-between p-5 md:col-span-3">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="rounded-lg bg-emerald-50 p-1.5 text-emerald-600 dark:bg-emerald-900/20 dark:text-emerald-400">
                  <BarChart3 size={18} />
                </div>
                <h3 className="font-black text-slate-700 text-sm">استهلاك ومشتريات الإسمنت كغ (آخر 7 أيام)</h3>
              </div>
              <div className="flex gap-4 text-[10px] font-bold">
                <span className="flex items-center gap-1.5 text-red-500">
                  <span className="inline-block w-2.5 h-2.5 rounded-sm bg-red-500/80"></span>
                  الاستهلاك (كغ)
                </span>
                <span className="flex items-center gap-1.5 text-emerald-600">
                  <span className="inline-block w-2.5 h-2.5 rounded-sm bg-emerald-500/80"></span>
                  المشتريات (كغ)
                </span>
              </div>
            </div>

            {cementTrend.length === 0 ? (
              <div className="h-[220px] flex items-center justify-center text-slate-400 text-sm">
                لا توجد حركات إسمنت مسجلة حالياً
              </div>
            ) : (
              <div>
                <svg viewBox={`0 0 ${cementSvgWidth} ${cementSvgHeight}`} className="w-full h-auto">
                  <defs>
                    <linearGradient id="cementConsGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#EF4444" stopOpacity="0.8"/>
                      <stop offset="100%" stopColor="#F87171" stopOpacity="0.15"/>
                    </linearGradient>
                    <linearGradient id="cementPurGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10B981" stopOpacity="0.8"/>
                      <stop offset="100%" stopColor="#34D399" stopOpacity="0.15"/>
                    </linearGradient>
                  </defs>

                  {/* Y-axis gridlines & labels */}
                  {[0, 1, 2, 3].map((level) => {
                    const y = cementMarginTop + (cementPlotHeight * (3 - level)) / 3;
                    const val = (maxCement * level) / 3;
                    return (
                      <g key={level} className="opacity-70">
                        <line 
                          x1={cementMarginLeft} 
                          y1={y} 
                          x2={cementSvgWidth - cementMarginRight} 
                          y2={y} 
                          stroke="#F1F5F9" 
                          strokeWidth="1.5"
                          strokeDasharray={level === 0 ? "none" : "3 3"} 
                        />
                        <text 
                          x={cementMarginLeft - 8} 
                          y={y + 3} 
                          textAnchor="end" 
                          className="text-[9px] font-sans font-bold fill-slate-400"
                        >
                          {Math.round(val)}
                        </text>
                      </g>
                    );
                  })}

                  {/* Side-by-side columns */}
                  {cementTrend.map((d, i) => {
                    const cx = cementMarginLeft + i * cementSpacing + cementSpacing / 2;
                    
                    // Column 1: Consumption (OUT)
                    const col1X = cx - cementColWidth - 2;
                    const col1H = (d.consumptionKg / maxCement) * cementPlotHeight;
                    const col1Y = cementMarginTop + cementPlotHeight - col1H;

                    // Column 2: Purchases (IN)
                    const col2X = cx + 2;
                    const col2H = (d.purchasesKg / maxCement) * cementPlotHeight;
                    const col2Y = cementMarginTop + cementPlotHeight - col2H;

                    return (
                      <g key={d.date}>
                        {/* Consumption rect */}
                        <rect
                          x={col1X}
                          y={col1Y}
                          width={cementColWidth}
                          height={Math.max(col1H, 1)}
                          rx="2"
                          fill="url(#cementConsGrad)"
                          className="transition-all duration-300 hover:fill-red-500 cursor-pointer"
                        >
                          <title>{`التاريخ: ${d.date}\nالاستهلاك: ${formatNumber(d.consumptionKg)} كغ`}</title>
                        </rect>

                        {/* Purchases rect */}
                        <rect
                          x={col2X}
                          y={col2Y}
                          width={cementColWidth}
                          height={Math.max(col2H, 1)}
                          rx="2"
                          fill="url(#cementPurGrad)"
                          className="transition-all duration-300 hover:fill-emerald-500 cursor-pointer"
                        >
                          <title>{`التاريخ: ${d.date}\nالمشتريات: ${formatNumber(d.purchasesKg)} كغ`}</title>
                        </rect>

                        {/* Date label */}
                        <text
                          x={cx}
                          y={cementMarginTop + cementPlotHeight + 16}
                          textAnchor="middle"
                          className="text-[9px] font-bold font-sans fill-slate-400"
                        >
                          {formatDateAr(d.date)}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            )}
          </div>
        </div>

        {/* Vehicles oil change & maintenance status (40% width = 2 cols) */}
        <div className="surface-card flex flex-col justify-between p-5 md:col-span-2">
          <div>
            <div className="flex items-center gap-2 mb-4">
              <div className="rounded-lg bg-orange-50 p-1.5 text-orange-600 dark:bg-orange-900/20 dark:text-orange-400">
                <Truck size={18} />
              </div>
              <h3 className="font-black text-slate-700 text-sm">حالة صيانة وزيت السيارات</h3>
            </div>

            {vTotal === 0 ? (
              <div className="h-[180px] flex items-center justify-center text-slate-400 text-sm">
                لا توجد سيارات مسجلة بالمنظومة
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-2">
                <div className="relative flex items-center justify-center mb-4">
                  <svg viewBox="0 0 100 100" className="w-32 h-32 drop-shadow-sm">
                    {/* Background circle */}
                    <circle cx="50" cy="50" r="30" fill="transparent" stroke="#F1F5F9" strokeWidth="8.5" />
                    
                    {/* Good circle */}
                    {pGood > 0 && (
                      <circle 
                        cx="50" 
                        cy="50" 
                        r="30" 
                        fill="transparent" 
                        stroke="#10B981" 
                        strokeWidth="8.5" 
                        strokeDasharray={`${strokeGood} ${circ}`}
                        strokeDashoffset={offsetGood}
                        transform="rotate(-90 50 50)"
                        className="transition-all duration-500 hover:stroke-[10px] cursor-pointer"
                      >
                        <title>{`سليمة: ${vehicleStatus.good} سيارة`}</title>
                      </circle>
                    )}

                    {/* Warning circle */}
                    {pWarning > 0 && (
                      <circle 
                        cx="50" 
                        cy="50" 
                        r="30" 
                        fill="transparent" 
                        stroke="#F59E0B" 
                        strokeWidth="8.5" 
                        strokeDasharray={`${strokeWarning} ${circ}`}
                        strokeDashoffset={offsetWarning}
                        transform="rotate(-90 50 50)"
                        className="transition-all duration-500 hover:stroke-[10px] cursor-pointer"
                      >
                        <title>{`صيانة قريبة: ${vehicleStatus.warning} سيارة`}</title>
                      </circle>
                    )}

                    {/* Due circle */}
                    {pDue > 0 && (
                      <circle 
                        cx="50" 
                        cy="50" 
                        r="30" 
                        fill="transparent" 
                        stroke="#EF4444" 
                        strokeWidth="8.5" 
                        strokeDasharray={`${strokeDue} ${circ}`}
                        strokeDashoffset={offsetDue}
                        transform="rotate(-90 50 50)"
                        className="transition-all duration-500 hover:stroke-[10px] cursor-pointer"
                      >
                        <title>{`تحتاج صيانة فوراً: ${vehicleStatus.due} سيارة`}</title>
                      </circle>
                    )}

                    {/* Central text */}
                    <text x="50" y="47" textAnchor="middle" className="text-[6.5px] font-black fill-slate-400 uppercase tracking-widest font-sans">إجمالي</text>
                    <text x="50" y="61" textAnchor="middle" className="text-[13px] font-black fill-slate-800 font-sans">{vTotal}</text>
                  </svg>
                </div>

                {/* Sleek Legend Grid */}
                <div className="w-full grid grid-cols-3 gap-2 border-t border-slate-50 pt-4 text-center">
                  <div className="flex flex-col">
                    <span className="inline-flex items-center justify-center gap-1.5 text-[10px] font-black text-emerald-600">
                      <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                      سليمة
                    </span>
                    <span className="text-sm font-black text-slate-700 mt-0.5">{vehicleStatus.good}</span>
                  </div>
                  <div className="flex flex-col border-x border-slate-100">
                    <span className="inline-flex items-center justify-center gap-1.5 text-[10px] font-black text-amber-600">
                      <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                      قريب
                    </span>
                    <span className="text-sm font-black text-slate-700 mt-0.5">{vehicleStatus.warning}</span>
                  </div>
                  <div className="flex flex-col">
                    <span className="inline-flex items-center justify-center gap-1.5 text-[10px] font-black text-red-600">
                      <span className="w-2 h-2 rounded-full bg-red-500"></span>
                      تحتاج انتباه
                    </span>
                    <span className="text-sm font-black text-slate-700 mt-0.5">{vehicleStatus.due}</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

      </div>
    </section>
  );
}
