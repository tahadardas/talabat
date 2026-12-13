import { createContext, useContext, useEffect, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import {
  aggregateBulkDensities,
  cloneDefaultMixDesigns,
  defaultAdmixtureLitersPerM3,
  type MonthlyAdmixtureInputs,
  type MonthlyMaterialPrices,
  type MonthlyMixDesign,
  type MonthlyOperatingInputs
} from "@ready-mix/domain";
import { useToast } from "../components/ToastProvider";

export const MONTHLY_FEASIBILITY_STORAGE_KEY = "talabat.monthly-feasibility.v2";
const LEGACY_STORAGE_KEY = "talabat.monthly-feasibility.v1";

export interface MonthlyFeasibilityState {
  month: string;
  prices: MonthlyMaterialPrices;
  operating: MonthlyOperatingInputs;
  mixes: MonthlyMixDesign[];
  referenceGrade: number;
  admixture: MonthlyAdmixtureInputs;
}

const defaultPrices: MonthlyMaterialPrices = {
  cementKgPrice: 0,
  sandM3Price: 0,
  peaGravelM3Price: 0,
  gravelM3Price: 0,
  mazaraSandM3Price: 0,
  dieselLiterPrice: 0
};

const defaultOperating: MonthlyOperatingInputs = {
  plantDieselLiterPerM3: 1.5,
  laborCost: 0,
  electricityCost: 0,
  maintenanceCost: 0,
  otherOverheads: 0,
  averageTransportKm: 30,
  mixerLoadM3: 10,
  mixerFuelLiterPerKm: 0.45,
  sellingPriceGrade300At20Km: 60,
  gradePriceStepPer50Kg: 5,
  targetMarginPercent: 20
};

const defaultAdmixture: MonthlyAdmixtureInputs = {
  literPrice: 0,
  litersPerM3ByGrade: { ...defaultAdmixtureLitersPerM3 }
};

function currentMonth(): string {
  return new Date().toISOString().slice(0, 7);
}

export function freshState(): MonthlyFeasibilityState {
  return {
    month: currentMonth(),
    prices: { ...defaultPrices },
    operating: { ...defaultOperating },
    mixes: cloneDefaultMixDesigns(),
    referenceGrade: 350,
    admixture: { ...defaultAdmixture, litersPerM3ByGrade: { ...defaultAdmixtureLitersPerM3 } }
  };
}

function positiveNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : fallback;
}

function savedNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;
}

function roundKg(value: number): number {
  return Math.round(value * 100) / 100;
}

interface LegacyMixFields {
  sandKgPerM3?: unknown;
  peaGravelKgPerM3?: unknown;
  gravelKgPerM3?: unknown;
  mazaraSandKgPerM3?: unknown;
  sandM3PerM3?: unknown;
  peaGravelM3PerM3?: unknown;
  gravelM3PerM3?: unknown;
  mazaraSandM3PerM3?: unknown;
}

function weightFromSaved(saved: LegacyMixFields, kgKey: keyof LegacyMixFields, m3Key: keyof LegacyMixFields, density: number, fallback: number): number {
  const kg = savedNumber(saved[kgKey]);
  if (kg !== undefined) return roundKg(kg);
  const m3 = savedNumber(saved[m3Key]);
  if (m3 !== undefined) return roundKg(m3 * density);
  return fallback;
}

function normalizeMix(saved: (LegacyMixFields & Partial<MonthlyMixDesign>) | undefined, fallback: MonthlyMixDesign): MonthlyMixDesign {
  if (!saved) return fallback;
  return {
    grade: fallback.grade,
    label: fallback.label,
    cementKgPerM3: positiveNumber(saved.cementKgPerM3, fallback.cementKgPerM3),
    sandKgPerM3: weightFromSaved(saved, "sandKgPerM3", "sandM3PerM3", aggregateBulkDensities.sandKgPerM3, fallback.sandKgPerM3),
    peaGravelKgPerM3: weightFromSaved(saved, "peaGravelKgPerM3", "peaGravelM3PerM3", aggregateBulkDensities.peaGravelKgPerM3, fallback.peaGravelKgPerM3),
    gravelKgPerM3: weightFromSaved(saved, "gravelKgPerM3", "gravelM3PerM3", aggregateBulkDensities.gravelKgPerM3, fallback.gravelKgPerM3),
    mazaraSandKgPerM3: weightFromSaved(saved, "mazaraSandKgPerM3", "mazaraSandM3PerM3", aggregateBulkDensities.mazaraSandKgPerM3, fallback.mazaraSandKgPerM3),
    productionM3: positiveNumber(saved.productionM3, fallback.productionM3)
  };
}

interface LegacyOperatingInputs extends Partial<MonthlyOperatingInputs> {
  baseSellingPriceGrade300?: unknown;
}

export function loadState(): MonthlyFeasibilityState {
  const fallback = freshState();
  try {
    const raw = localStorage.getItem(MONTHLY_FEASIBILITY_STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return fallback;
    const saved = JSON.parse(raw) as {
      month?: unknown;
      prices?: Partial<MonthlyMaterialPrices>;
      operating?: LegacyOperatingInputs;
      mixes?: Partial<MonthlyMixDesign>[];
      referenceGrade?: number;
      admixture?: Partial<MonthlyAdmixtureInputs>;
    };
    const prices: MonthlyMaterialPrices = {
      cementKgPrice: positiveNumber(saved.prices?.cementKgPrice, fallback.prices.cementKgPrice),
      sandM3Price: positiveNumber(saved.prices?.sandM3Price, fallback.prices.sandM3Price),
      peaGravelM3Price: positiveNumber(saved.prices?.peaGravelM3Price, fallback.prices.peaGravelM3Price),
      gravelM3Price: positiveNumber(saved.prices?.gravelM3Price, fallback.prices.gravelM3Price),
      mazaraSandM3Price: positiveNumber(saved.prices?.mazaraSandM3Price, fallback.prices.mazaraSandM3Price),
      dieselLiterPrice: positiveNumber(saved.prices?.dieselLiterPrice, fallback.prices.dieselLiterPrice)
    };
    const operating: MonthlyOperatingInputs = {
      plantDieselLiterPerM3: positiveNumber(saved.operating?.plantDieselLiterPerM3, fallback.operating.plantDieselLiterPerM3),
      laborCost: positiveNumber(saved.operating?.laborCost, fallback.operating.laborCost),
      electricityCost: positiveNumber(saved.operating?.electricityCost, fallback.operating.electricityCost),
      maintenanceCost: positiveNumber(saved.operating?.maintenanceCost, fallback.operating.maintenanceCost),
      otherOverheads: positiveNumber(saved.operating?.otherOverheads, fallback.operating.otherOverheads),
      averageTransportKm: positiveNumber(saved.operating?.averageTransportKm, fallback.operating.averageTransportKm),
      mixerLoadM3: positiveNumber(saved.operating?.mixerLoadM3, fallback.operating.mixerLoadM3),
      mixerFuelLiterPerKm: positiveNumber(saved.operating?.mixerFuelLiterPerKm, fallback.operating.mixerFuelLiterPerKm),
      sellingPriceGrade300At20Km: positiveNumber(
        saved.operating?.sellingPriceGrade300At20Km,
        savedNumber(saved.operating?.baseSellingPriceGrade300) ?? fallback.operating.sellingPriceGrade300At20Km
      ),
      gradePriceStepPer50Kg: positiveNumber(saved.operating?.gradePriceStepPer50Kg, fallback.operating.gradePriceStepPer50Kg),
      targetMarginPercent: positiveNumber(saved.operating?.targetMarginPercent, fallback.operating.targetMarginPercent)
    };

    const savedMixes = Array.isArray(saved.mixes) ? saved.mixes : [];
    const mixes = fallback.mixes.map((mix) => normalizeMix(savedMixes.find((item) => item?.grade === mix.grade), mix));
    const admixture: MonthlyAdmixtureInputs = {
      literPrice: positiveNumber(saved.admixture?.literPrice, fallback.admixture.literPrice),
      litersPerM3ByGrade: {
        ...defaultAdmixtureLitersPerM3,
        ...(saved.admixture?.litersPerM3ByGrade ?? {})
      }
    };

    return {
      month: typeof saved.month === "string" && /^\d{4}-\d{2}$/.test(saved.month) ? saved.month : fallback.month,
      prices,
      operating,
      mixes,
      referenceGrade: mixes.some((mix) => mix.grade === saved.referenceGrade) ? saved.referenceGrade! : fallback.referenceGrade,
      admixture
    };
  } catch {
    return fallback;
  }
}

interface MonthlyFeasibilityContextValue {
  state: MonthlyFeasibilityState;
  setState: Dispatch<SetStateAction<MonthlyFeasibilityState>>;
  lastSavedAt: string;
  saveInputs: () => void;
}

const MonthlyFeasibilityContext = createContext<MonthlyFeasibilityContextValue | null>(null);

export function MonthlyFeasibilityProvider({ children }: { children: ReactNode }): JSX.Element {
  const toast = useToast();
  const [state, setState] = useState<MonthlyFeasibilityState>(loadState);
  const [lastSavedAt, setLastSavedAt] = useState("");

  useEffect(() => {
    try {
      localStorage.setItem(MONTHLY_FEASIBILITY_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Storage can be unavailable in restricted profiles; the save button reports it.
    }
  }, [state]);

  const saveInputs = (): void => {
    try {
      localStorage.setItem(MONTHLY_FEASIBILITY_STORAGE_KEY, JSON.stringify(state));
      setLastSavedAt(new Date().toLocaleTimeString("ar-SY-u-nu-latn", { hour: "2-digit", minute: "2-digit" }));
      toast.showToast("تم حفظ الأسعار والخلطات وكميات الإنتاج والملدن.");
    } catch {
      toast.showToast("تعذر حفظ المدخلات على هذا الجهاز.", "error");
    }
  };

  return (
    <MonthlyFeasibilityContext.Provider value={{ state, setState, lastSavedAt, saveInputs }}>
      {children}
    </MonthlyFeasibilityContext.Provider>
  );
}

export function useMonthlyFeasibility(): MonthlyFeasibilityContextValue {
  const context = useContext(MonthlyFeasibilityContext);
  if (!context) throw new Error("useMonthlyFeasibility must be used inside MonthlyFeasibilityProvider");
  return context;
}

export function toNumber(value: string): number {
  if (value === "") return 0;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

export function formatMoney(value: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(value);
}

export function formatQty(value: number): string {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value);
}
