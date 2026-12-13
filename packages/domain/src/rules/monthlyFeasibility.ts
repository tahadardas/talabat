export const aggregateBulkDensities = {
  sandKgPerM3: 1650,
  peaGravelKgPerM3: 1500,
  gravelKgPerM3: 1500,
  mazaraSandKgPerM3: 1600
} as const;

export const SELLING_PRICE_REFERENCE_KM = 20;

export interface MonthlyMixDesign {
  grade: number;
  label: string;
  cementKgPerM3: number;
  sandKgPerM3: number;
  peaGravelKgPerM3: number;
  gravelKgPerM3: number;
  mazaraSandKgPerM3: number;
  productionM3: number;
}

export interface MonthlyMaterialPrices {
  cementKgPrice: number;
  sandM3Price: number;
  peaGravelM3Price: number;
  gravelM3Price: number;
  mazaraSandM3Price: number;
  dieselLiterPrice: number;
}

export interface MonthlyOperatingInputs {
  plantDieselLiterPerM3: number;
  laborCost: number;
  electricityCost: number;
  maintenanceCost: number;
  otherOverheads: number;
  averageTransportKm: number;
  mixerLoadM3: number;
  mixerFuelLiterPerKm: number;
  sellingPriceGrade300At20Km: number;
  gradePriceStepPer50Kg: number;
  targetMarginPercent: number;
}

export interface MonthlyAdmixtureInputs {
  literPrice: number;
  litersPerM3ByGrade: Record<number, number>;
}

export interface MonthlyMixCostRow {
  grade: number;
  label: string;
  productionM3: number;
  materialCostPerM3: number;
  materialCost: number;
  plantDieselCostPerM3: number;
  sharedCostPerM3: number;
  transportCostPerM3: number;
  totalCostPerM3: number;
  baseSellingPricePerM3: number;
  transportRevenuePerM3: number;
  sellingPricePerM3: number;
  revenue: number;
  totalCost: number;
  profit: number;
  profitPerM3: number;
  marginPercent: number;
}

export interface MonthlyFeasibilitySummary {
  totalProductionM3: number;
  totalMaterialCost: number;
  totalPlantDieselCost: number;
  totalTransportCost: number;
  totalSharedCost: number;
  totalCost: number;
  totalRevenue: number;
  totalProfit: number;
  sharedCostPerM3: number;
  averageCostPerM3: number;
  averageSellingPricePerM3: number;
  averageProfitPerM3: number;
  marginPercent: number;
  rows: MonthlyMixCostRow[];
}

export interface DistancePriceRow {
  distanceKm: number;
  roundTripKm: number;
  dieselLitersPerM3: number;
  transportCostPerM3: number;
  totalCostPerM3: number;
  sellingPricePerM3: number;
  profitPerM3: number;
  marginPercent: number;
}

export interface StrengthClassRow {
  grade: number;
  strengthClass: string;
  label: string;
  productionM3: number;
  cementKgPerM3: number;
  materialCostPerM3: number;
  admixtureLitersPerM3: number;
  admixtureCostPerM3: number;
  plantDieselCostPerM3: number;
  sharedCostPerM3: number;
  transportCostPerM3: number;
  totalCostPerM3: number;
  sellingPricePerM3: number;
  profitPerM3: number;
  revenue: number;
  totalCost: number;
  profit: number;
  marginPercent: number;
}

export interface StrengthClassAnalysis {
  totalProductionM3: number;
  totalMaterialCost: number;
  totalAdmixtureCost: number;
  totalCost: number;
  totalRevenue: number;
  totalProfit: number;
  averageCostPerM3: number;
  averageSellingPricePerM3: number;
  marginPercent: number;
  rows: StrengthClassRow[];
}

export const defaultMonthlyMixDesigns: readonly MonthlyMixDesign[] = [
  { grade: 250, label: "عيار 250", cementKgPerM3: 250, sandKgPerM3: 725, peaGravelKgPerM3: 330, gravelKgPerM3: 930, mazaraSandKgPerM3: 160, productionM3: 0 },
  { grade: 300, label: "عيار 300", cementKgPerM3: 300, sandKgPerM3: 695, peaGravelKgPerM3: 330, gravelKgPerM3: 900, mazaraSandKgPerM3: 145, productionM3: 0 },
  { grade: 350, label: "عيار 350", cementKgPerM3: 350, sandKgPerM3: 660, peaGravelKgPerM3: 330, gravelKgPerM3: 870, mazaraSandKgPerM3: 130, productionM3: 0 },
  { grade: 400, label: "عيار 400", cementKgPerM3: 400, sandKgPerM3: 625, peaGravelKgPerM3: 330, gravelKgPerM3: 840, mazaraSandKgPerM3: 110, productionM3: 0 },
  { grade: 450, label: "عيار 450", cementKgPerM3: 450, sandKgPerM3: 595, peaGravelKgPerM3: 330, gravelKgPerM3: 810, mazaraSandKgPerM3: 95, productionM3: 0 }
];

export const strengthClassByGrade: Readonly<Record<number, string>> = {
  250: "C20",
  300: "C25",
  350: "C30",
  400: "C35",
  450: "C40"
};

export const defaultAdmixtureLitersPerM3: Readonly<Record<number, number>> = {
  250: 2,
  300: 2.5,
  350: 3,
  400: 3.5,
  450: 4
};

export function cloneDefaultMixDesigns(): MonthlyMixDesign[] {
  return defaultMonthlyMixDesigns.map((mix) => ({ ...mix, productionM3: 0 }));
}

export function aggregateVolumesPerM3(mix: MonthlyMixDesign): {
  sandM3: number;
  peaGravelM3: number;
  gravelM3: number;
  mazaraSandM3: number;
} {
  return {
    sandM3: mix.sandKgPerM3 / aggregateBulkDensities.sandKgPerM3,
    peaGravelM3: mix.peaGravelKgPerM3 / aggregateBulkDensities.peaGravelKgPerM3,
    gravelM3: mix.gravelKgPerM3 / aggregateBulkDensities.gravelKgPerM3,
    mazaraSandM3: mix.mazaraSandKgPerM3 / aggregateBulkDensities.mazaraSandKgPerM3
  };
}

export function materialCostPerM3(mix: MonthlyMixDesign, prices: MonthlyMaterialPrices): number {
  const volumes = aggregateVolumesPerM3(mix);
  return (
    mix.cementKgPerM3 * prices.cementKgPrice +
    volumes.sandM3 * prices.sandM3Price +
    volumes.peaGravelM3 * prices.peaGravelM3Price +
    volumes.gravelM3 * prices.gravelM3Price +
    volumes.mazaraSandM3 * prices.mazaraSandM3Price
  );
}

export function transportCostPerM3(distanceKm: number, operating: MonthlyOperatingInputs, dieselLiterPrice: number): number {
  if (operating.mixerLoadM3 <= 0) {
    return 0;
  }
  const oneWayKm = Math.max(0, distanceKm);
  const dieselLiters = oneWayKm * 2 * Math.max(0, operating.mixerFuelLiterPerKm);
  return (dieselLiters * Math.max(0, dieselLiterPrice)) / operating.mixerLoadM3;
}

export function sellingPricePerM3AtKm(
  mix: MonthlyMixDesign,
  operating: MonthlyOperatingInputs,
  dieselLiterPrice: number,
  distanceKm: number
): number {
  return baseSellingPricePerM3(mix, operating, dieselLiterPrice) + transportCostPerM3(distanceKm, operating, dieselLiterPrice);
}

export function baseSellingPricePerM3(
  mix: MonthlyMixDesign,
  operating: MonthlyOperatingInputs,
  dieselLiterPrice: number
): number {
  const steps = (mix.cementKgPerM3 - 300) / 50;
  const baseAtPlant =
    Math.max(0, operating.sellingPriceGrade300At20Km) -
    transportCostPerM3(SELLING_PRICE_REFERENCE_KM, operating, dieselLiterPrice);
  return Math.max(0, baseAtPlant + steps * operating.gradePriceStepPer50Kg);
}

export function buildMonthlyFeasibility(
  mixes: readonly MonthlyMixDesign[],
  prices: MonthlyMaterialPrices,
  operating: MonthlyOperatingInputs
): MonthlyFeasibilitySummary {
  const totalProductionM3 = mixes.reduce((sum, mix) => sum + Math.max(0, mix.productionM3), 0);
  const monthlySharedCost =
    Math.max(0, operating.laborCost) +
    Math.max(0, operating.electricityCost) +
    Math.max(0, operating.maintenanceCost) +
    Math.max(0, operating.otherOverheads);
  const sharedCostPerM3 = totalProductionM3 > 0 ? monthlySharedCost / totalProductionM3 : 0;
  const plantDieselCostPerM3 = Math.max(0, operating.plantDieselLiterPerM3) * Math.max(0, prices.dieselLiterPrice);
  const transportCost = transportCostPerM3(Math.max(0, operating.averageTransportKm), operating, prices.dieselLiterPrice);

  const rows: MonthlyMixCostRow[] = mixes.map((mix) => {
    const productionM3 = Math.max(0, mix.productionM3);
    const materialPerM3 = materialCostPerM3(mix, prices);
    const baseSelling = baseSellingPricePerM3(mix, operating, prices.dieselLiterPrice);
    const totalCostPerM3 = materialPerM3 + plantDieselCostPerM3 + sharedCostPerM3 + transportCost;
    const sellingPricePerM3 = baseSelling + transportCost;
    const revenue = productionM3 * sellingPricePerM3;
    const totalCost = productionM3 * totalCostPerM3;
    const profit = revenue - totalCost;
    return {
      grade: mix.grade,
      label: mix.label,
      productionM3,
      materialCostPerM3: materialPerM3,
      materialCost: materialPerM3 * productionM3,
      plantDieselCostPerM3,
      sharedCostPerM3,
      transportCostPerM3: transportCost,
      totalCostPerM3,
      baseSellingPricePerM3: baseSelling,
      transportRevenuePerM3: transportCost,
      sellingPricePerM3,
      revenue,
      totalCost,
      profit,
      profitPerM3: productionM3 > 0 ? profit / productionM3 : sellingPricePerM3 - totalCostPerM3,
      marginPercent: sellingPricePerM3 > 0 ? ((sellingPricePerM3 - totalCostPerM3) / sellingPricePerM3) * 100 : 0
    };
  });

  const totalMaterialCost = rows.reduce((sum, row) => sum + row.materialCost, 0);
  const totalPlantDieselCost = rows.reduce((sum, row) => sum + row.plantDieselCostPerM3 * row.productionM3, 0);
  const totalTransportCost = rows.reduce((sum, row) => sum + row.transportCostPerM3 * row.productionM3, 0);
  const totalCost = rows.reduce((sum, row) => sum + row.totalCost, 0);
  const totalRevenue = rows.reduce((sum, row) => sum + row.revenue, 0);
  const totalProfit = totalRevenue - totalCost;

  return {
    totalProductionM3,
    totalMaterialCost,
    totalPlantDieselCost,
    totalTransportCost,
    totalSharedCost: monthlySharedCost,
    totalCost,
    totalRevenue,
    totalProfit,
    sharedCostPerM3,
    averageCostPerM3: totalProductionM3 > 0 ? totalCost / totalProductionM3 : 0,
    averageSellingPricePerM3: totalProductionM3 > 0 ? totalRevenue / totalProductionM3 : 0,
    averageProfitPerM3: totalProductionM3 > 0 ? totalProfit / totalProductionM3 : 0,
    marginPercent: totalRevenue > 0 ? (totalProfit / totalRevenue) * 100 : 0,
    rows
  };
}

export function buildDistancePriceTable(
  referenceMix: MonthlyMixDesign,
  summary: MonthlyFeasibilitySummary,
  prices: MonthlyMaterialPrices,
  operating: MonthlyOperatingInputs,
  options: { fromKm?: number; toKm?: number; stepKm?: number } = {}
): DistancePriceRow[] {
  const fromKm = options.fromKm ?? 10;
  const toKm = options.toKm ?? 140;
  const stepKm = options.stepKm && options.stepKm > 0 ? options.stepKm : 5;
  const materialCost = materialCostPerM3(referenceMix, prices);
  const plantDieselCost = Math.max(0, operating.plantDieselLiterPerM3) * Math.max(0, prices.dieselLiterPrice);
  const baseSelling = baseSellingPricePerM3(referenceMix, operating, prices.dieselLiterPrice);
  const rows: DistancePriceRow[] = [];

  for (let distanceKm = fromKm; distanceKm <= toKm; distanceKm += stepKm) {
    const transport = transportCostPerM3(distanceKm, operating, prices.dieselLiterPrice);
    const totalCostPerM3 = materialCost + plantDieselCost + summary.sharedCostPerM3 + transport;
    const sellingPricePerM3 = baseSelling + transport;
    const profitPerM3 = sellingPricePerM3 - totalCostPerM3;
    rows.push({
      distanceKm,
      roundTripKm: distanceKm * 2,
      dieselLitersPerM3:
        operating.mixerLoadM3 > 0 ? (distanceKm * 2 * Math.max(0, operating.mixerFuelLiterPerKm)) / operating.mixerLoadM3 : 0,
      transportCostPerM3: transport,
      totalCostPerM3,
      sellingPricePerM3,
      profitPerM3,
      marginPercent: sellingPricePerM3 > 0 ? (profitPerM3 / sellingPricePerM3) * 100 : 0
    });
  }

  return rows;
}

export function buildStrengthClassAnalysis(
  mixes: readonly MonthlyMixDesign[],
  prices: MonthlyMaterialPrices,
  operating: MonthlyOperatingInputs,
  admixture: MonthlyAdmixtureInputs
): StrengthClassAnalysis {
  const totalProductionM3 = mixes.reduce((sum, mix) => sum + Math.max(0, mix.productionM3), 0);
  const monthlySharedCost =
    Math.max(0, operating.laborCost) +
    Math.max(0, operating.electricityCost) +
    Math.max(0, operating.maintenanceCost) +
    Math.max(0, operating.otherOverheads);
  const sharedCostPerM3 = totalProductionM3 > 0 ? monthlySharedCost / totalProductionM3 : 0;
  const plantDieselCostPerM3 = Math.max(0, operating.plantDieselLiterPerM3) * Math.max(0, prices.dieselLiterPrice);
  const transportCost = transportCostPerM3(Math.max(0, operating.averageTransportKm), operating, prices.dieselLiterPrice);
  const literPrice = Math.max(0, admixture.literPrice);

  const rows: StrengthClassRow[] = mixes.map((mix) => {
    const productionM3 = Math.max(0, mix.productionM3);
    const materialPerM3 = materialCostPerM3(mix, prices);
    const litersPerM3 = Math.max(0, admixture.litersPerM3ByGrade[mix.grade] ?? 0);
    const admixtureCostPerM3 = litersPerM3 * literPrice;
    const sellingPricePerM3 =
      baseSellingPricePerM3(mix, operating, prices.dieselLiterPrice) + transportCost;
    const totalCostPerM3 =
      materialPerM3 + admixtureCostPerM3 + plantDieselCostPerM3 + sharedCostPerM3 + transportCost;
    const revenue = productionM3 * sellingPricePerM3;
    const totalCost = productionM3 * totalCostPerM3;
    const profit = revenue - totalCost;
    return {
      grade: mix.grade,
      strengthClass: strengthClassByGrade[mix.grade] ?? `B${mix.grade}`,
      label: mix.label,
      productionM3,
      cementKgPerM3: mix.cementKgPerM3,
      materialCostPerM3: materialPerM3,
      admixtureLitersPerM3: litersPerM3,
      admixtureCostPerM3,
      plantDieselCostPerM3,
      sharedCostPerM3,
      transportCostPerM3: transportCost,
      totalCostPerM3,
      sellingPricePerM3,
      profitPerM3: productionM3 > 0 ? profit / productionM3 : sellingPricePerM3 - totalCostPerM3,
      revenue,
      totalCost,
      profit,
      marginPercent: sellingPricePerM3 > 0 ? ((sellingPricePerM3 - totalCostPerM3) / sellingPricePerM3) * 100 : 0
    };
  });

  const totalCost = rows.reduce((sum, row) => sum + row.totalCost, 0);
  const totalRevenue = rows.reduce((sum, row) => sum + row.revenue, 0);

  return {
    totalProductionM3,
    totalMaterialCost: rows.reduce((sum, row) => sum + row.materialCostPerM3 * row.productionM3, 0),
    totalAdmixtureCost: rows.reduce((sum, row) => sum + row.admixtureCostPerM3 * row.productionM3, 0),
    totalCost,
    totalRevenue,
    totalProfit: totalRevenue - totalCost,
    averageCostPerM3: totalProductionM3 > 0 ? totalCost / totalProductionM3 : 0,
    averageSellingPricePerM3: totalProductionM3 > 0 ? totalRevenue / totalProductionM3 : 0,
    marginPercent: totalRevenue > 0 ? ((totalRevenue - totalCost) / totalRevenue) * 100 : 0,
    rows
  };
}

export function suggestedSellingPriceWithMargin(costPerM3: number, targetMarginPercent: number): number {
  const margin = Math.min(95, Math.max(0, targetMarginPercent)) / 100;
  return costPerM3 / (1 - margin);
}
