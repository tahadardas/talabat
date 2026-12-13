import { describe, expect, it } from "vitest";
import {
  aggregateBulkDensities,
  baseSellingPricePerM3,
  buildDistancePriceTable,
  buildMonthlyFeasibility,
  buildStrengthClassAnalysis,
  cloneDefaultMixDesigns,
  defaultAdmixtureLitersPerM3,
  defaultMonthlyMixDesigns,
  materialCostPerM3,
  sellingPricePerM3AtKm,
  strengthClassByGrade,
  suggestedSellingPriceWithMargin,
  transportCostPerM3,
  type MonthlyMaterialPrices,
  type MonthlyOperatingInputs
} from "../src";

const prices: MonthlyMaterialPrices = {
  cementKgPrice: 0.1,
  sandM3Price: 12,
  peaGravelM3Price: 14,
  gravelM3Price: 13,
  mazaraSandM3Price: 16,
  dieselLiterPrice: 1.35
};

const transportAt20Km = (20 * 2 * 0.45 * 1.35) / 10;

const operating: MonthlyOperatingInputs = {
  plantDieselLiterPerM3: 1.5,
  laborCost: 1200,
  electricityCost: 600,
  maintenanceCost: 400,
  otherOverheads: 300,
  averageTransportKm: 30,
  mixerLoadM3: 10,
  mixerFuelLiterPerKm: 0.45,
  sellingPriceGrade300At20Km: 60 + transportAt20Km,
  gradePriceStepPer50Kg: 5,
  targetMarginPercent: 20
};

describe("monthly feasibility", () => {
  it("ships five editable indicative mixes in kilograms for Syrian concrete grades", () => {
    const mixes = cloneDefaultMixDesigns();
    expect(mixes.map((mix) => mix.grade)).toEqual([250, 300, 350, 400, 450]);
    expect(mixes.every((mix) => mix.productionM3 === 0)).toBe(true);
    expect(defaultMonthlyMixDesigns[1]).toMatchObject({
      cementKgPerM3: 300,
      sandKgPerM3: 695,
      gravelKgPerM3: 900
    });
    expect(mixes.map((mix) => strengthClassByGrade[mix.grade])).toEqual(["C20", "C25", "C30", "C35", "C40"]);
  });

  it("converts aggregate weight to purchased cubic meters with standard bulk densities", () => {
    const mix = { ...defaultMonthlyMixDesigns[1]! };
    const cost = materialCostPerM3(mix, prices);
    const expected =
      30 +
      (695 / aggregateBulkDensities.sandKgPerM3) * 12 +
      (330 / aggregateBulkDensities.peaGravelKgPerM3) * 14 +
      (900 / aggregateBulkDensities.gravelKgPerM3) * 13 +
      (145 / aggregateBulkDensities.mazaraSandKgPerM3) * 16;
    expect(cost).toBeCloseTo(expected, 6);
  });

  it("prices transport from round-trip diesel consumption and mixer load", () => {
    expect(transportCostPerM3(30, operating, prices.dieselLiterPrice)).toBeCloseTo((30 * 2 * 0.45 * 1.35) / 10, 6);
    expect(transportCostPerM3(0, operating, prices.dieselLiterPrice)).toBe(0);
    expect(transportCostPerM3(30, { ...operating, mixerLoadM3: 0 }, prices.dieselLiterPrice)).toBe(0);
  });

  it("anchors the grade 300 selling price to the entered 20 km price and scales from there", () => {
    const grade300 = defaultMonthlyMixDesigns[1]!;
    expect(sellingPricePerM3AtKm(grade300, operating, prices.dieselLiterPrice, 20)).toBeCloseTo(60 + transportAt20Km, 6);
    expect(baseSellingPricePerM3(defaultMonthlyMixDesigns[0]!, operating, prices.dieselLiterPrice)).toBeCloseTo(55, 6);
    expect(baseSellingPricePerM3(grade300, operating, prices.dieselLiterPrice)).toBeCloseTo(60, 6);
    expect(baseSellingPricePerM3(defaultMonthlyMixDesigns[3]!, operating, prices.dieselLiterPrice)).toBeCloseTo(70, 6);
    expect(sellingPricePerM3AtKm(grade300, operating, prices.dieselLiterPrice, 140)).toBeCloseTo(
      60 + transportCostPerM3(140, operating, prices.dieselLiterPrice),
      6
    );
  });

  it("allocates monthly shared costs over the produced quantity", () => {
    const mixes = cloneDefaultMixDesigns();
    mixes[1]!.productionM3 = 800;
    mixes[2]!.productionM3 = 200;
    const summary = buildMonthlyFeasibility(mixes, prices, operating);

    expect(summary.totalProductionM3).toBe(1000);
    expect(summary.sharedCostPerM3).toBeCloseTo(2.5, 6);
    expect(summary.totalSharedCost).toBe(2500);
    const grade300 = summary.rows.find((row) => row.grade === 300)!;
    expect(grade300.materialCost).toBeCloseTo(800 * materialCostPerM3(mixes[1]!, prices), 6);
    expect(grade300.transportCostPerM3).toBeCloseTo(transportCostPerM3(30, operating, prices.dieselLiterPrice), 6);
    expect(summary.totalRevenue - summary.totalCost).toBeCloseTo(summary.totalProfit, 6);
    expect(summary.marginPercent).toBeGreaterThan(0);
  });

  it("handles zero production without dividing by zero", () => {
    const summary = buildMonthlyFeasibility(cloneDefaultMixDesigns(), prices, operating);
    expect(summary.totalProductionM3).toBe(0);
    expect(summary.sharedCostPerM3).toBe(0);
    expect(summary.rows.every((row) => Number.isFinite(row.totalCostPerM3))).toBe(true);
    expect(summary.marginPercent).toBe(0);
  });

  it("builds the distance price table every five kilometers from 10 to 140", () => {
    const mixes = cloneDefaultMixDesigns();
    mixes[2]!.productionM3 = 500;
    const summary = buildMonthlyFeasibility(mixes, prices, operating);
    const rows = buildDistancePriceTable(mixes[2]!, summary, prices, operating);

    expect(rows).toHaveLength(27);
    expect(rows[0]).toMatchObject({ distanceKm: 10, roundTripKm: 20 });
    expect(rows.at(-1)).toMatchObject({ distanceKm: 140, roundTripKm: 280 });
    expect(rows[1]!.transportCostPerM3).toBeGreaterThan(rows[0]!.transportCostPerM3);
    expect(rows[0]!.sellingPricePerM3).toBeCloseTo(
      baseSellingPricePerM3(mixes[2]!, operating, prices.dieselLiterPrice) + rows[0]!.transportCostPerM3,
      6
    );
    expect(rows.every((row) => row.totalCostPerM3 > 0 && Number.isFinite(row.marginPercent))).toBe(true);
  });

  it("adds the superplasticizer dose and price to each strength class", () => {
    const mixes = cloneDefaultMixDesigns();
    mixes[1]!.productionM3 = 100;
    const analysis = buildStrengthClassAnalysis(mixes, prices, operating, {
      literPrice: 1.5,
      litersPerM3ByGrade: { ...defaultAdmixtureLitersPerM3 }
    });

    expect(analysis.rows.map((row) => row.strengthClass)).toEqual(["C20", "C25", "C30", "C35", "C40"]);
    const c25 = analysis.rows.find((row) => row.strengthClass === "C25")!;
    expect(c25.admixtureLitersPerM3).toBe(2.5);
    expect(c25.admixtureCostPerM3).toBeCloseTo(3.75, 6);
    expect(c25.totalCostPerM3).toBeCloseTo(
      materialCostPerM3(mixes[1]!, prices) +
        3.75 +
        1.5 * 1.35 +
        25 +
        transportCostPerM3(30, operating, prices.dieselLiterPrice),
      6
    );
    expect(analysis.totalAdmixtureCost).toBeCloseTo(375, 6);
    expect(analysis.totalProductionM3).toBe(100);
    expect(analysis.totalRevenue - analysis.totalCost).toBeCloseTo(analysis.totalProfit, 6);
  });

  it("computes a target-margin selling price", () => {
    expect(suggestedSellingPriceWithMargin(80, 20)).toBeCloseTo(100, 6);
    expect(suggestedSellingPriceWithMargin(80, 0)).toBe(80);
    expect(suggestedSellingPriceWithMargin(80, 100)).toBeCloseTo(1600, 6);
  });
});
