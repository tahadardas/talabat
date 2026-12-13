import { useState } from "react";
import { CalendarRange, FlaskConical, Sheet } from "lucide-react";
import { PageTitle } from "../components/ui";
import { EconomicFeasibilityPeriodTab } from "./EconomicFeasibilityPeriodTab";
import { MonthlyFeasibilityTab } from "./MonthlyFeasibilityTab";
import { MonthlyFeasibilityProvider } from "./monthlyFeasibilityState";
import { StrengthClassesTab } from "./StrengthClassesTab";

type FeasibilityTab = "monthly" | "strength" | "period";

const tabs = [
  { key: "monthly" as const, label: "الجدوى الشهرية التقديرية", icon: Sheet },
  { key: "strength" as const, label: "المقاومات C20–C40", icon: FlaskConical },
  { key: "period" as const, label: "تحليل الفترة الفعلية", icon: CalendarRange }
];

export function EconomicFeasibilityPage(): JSX.Element {
  const [activeTab, setActiveTab] = useState<FeasibilityTab>("monthly");

  return (
    <section>
      <PageTitle title="الجدوى الاقتصادية" />

      <div className="mb-5 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-sm" role="tablist" aria-label="أقسام الجدوى الاقتصادية">
        <div className="flex min-w-max gap-2">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-black transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${activeTab === tab.key ? "bg-accent text-white shadow-md" : "text-slate-600 hover:bg-slate-100 hover:text-slate-950"}`}
              >
                <Icon size={17} /> {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <MonthlyFeasibilityProvider>
        {activeTab === "monthly" && <MonthlyFeasibilityTab />}
        {activeTab === "strength" && <StrengthClassesTab />}
        {activeTab === "period" && <EconomicFeasibilityPeriodTab />}
      </MonthlyFeasibilityProvider>
    </section>
  );
}
