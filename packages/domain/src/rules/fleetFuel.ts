import type {
  FleetFuelComparisonReport,
  FleetFuelEntryForReport,
  FleetFuelMonthSummary,
  FleetFuelTotals,
  FleetFuelTypeSummary,
  FleetFuelVehicleSummary,
  FleetFuelYearSummary,
  FleetVehicleRef
} from "../types/fleetAssets";

interface FuelAccumulator extends FleetFuelTotals {
  coveredLiters: number;
  coveredCost: number;
  coveredDistanceKm: number;
}

const emptyAccumulator = (): FuelAccumulator => ({
  entryCount: 0,
  entriesWithDistance: 0,
  coveragePercent: null,
  totalTicketDistanceKm: 0,
  totalManualDistanceKm: 0,
  totalDistanceKm: 0,
  totalLiters: 0,
  totalCost: 0,
  litersPer100Km: null,
  costPerKm: null,
  coveredLiters: 0,
  coveredCost: 0,
  coveredDistanceKm: 0
});

export function buildFleetFuelComparison(
  vehicles: readonly FleetVehicleRef[],
  entries: readonly FleetFuelEntryForReport[]
): FleetFuelComparisonReport {
  const byVehicle = vehicles.map((vehicle): FleetFuelVehicleSummary => {
    const vehicleEntries = entries.filter((entry) => entry.vehicleId === vehicle.id);
    const totals = summarize(vehicleEntries);
    return {
      ...vehicle,
      ...publicTotals(totals),
      consumptionRank: null
    };
  });

  const ranked = byVehicle
    .filter((row) => row.litersPer100Km !== null)
    .sort((left, right) => (right.litersPer100Km ?? 0) - (left.litersPer100Km ?? 0));
  ranked.forEach((row, index) => {
    row.consumptionRank = index + 1;
  });

  const types = [...new Set(vehicles.map((vehicle) => vehicle.type || "غير محدد"))];
  const byType = types.map((vehicleType): FleetFuelTypeSummary => {
    const typeVehicles = vehicles.filter((vehicle) => (vehicle.type || "غير محدد") === vehicleType);
    const typeVehicleIds = new Set(typeVehicles.map((vehicle) => vehicle.id));
    const typeEntries = entries.filter((entry) => typeVehicleIds.has(entry.vehicleId));
    return {
      vehicleType,
      vehicleCount: typeVehicles.length,
      activeVehicleCount: new Set(typeEntries.map((entry) => entry.vehicleId)).size,
      ...publicTotals(summarize(typeEntries))
    };
  });

  const totals = summarize(entries);
  return {
    totals: {
      vehicleCount: vehicles.length,
      activeVehicleCount: new Set(entries.map((entry) => entry.vehicleId)).size,
      ...publicTotals(totals)
    },
    byVehicle,
    byType,
    byMonth: groupByPeriod(entries, (entry) => entry.fuelDate.slice(0, 7)).map(
      ([month, periodEntries]): FleetFuelMonthSummary => ({ month, ...publicTotals(summarize(periodEntries)) })
    ),
    byYear: groupByPeriod(entries, (entry) => entry.fuelDate.slice(0, 4)).map(
      ([year, periodEntries]): FleetFuelYearSummary => ({ year, ...publicTotals(summarize(periodEntries)) })
    )
  };
}

export function emptyFuelTotals(): FleetFuelTotals {
  return publicTotals(emptyAccumulator());
}

function groupByPeriod(
  entries: readonly FleetFuelEntryForReport[],
  keyOf: (entry: FleetFuelEntryForReport) => string
): Array<[string, FleetFuelEntryForReport[]]> {
  const groups = new Map<string, FleetFuelEntryForReport[]>();
  entries.forEach((entry) => {
    const key = keyOf(entry);
    const bucket = groups.get(key);
    if (bucket) {
      bucket.push(entry);
    } else {
      groups.set(key, [entry]);
    }
  });
  return [...groups.entries()].sort(([left], [right]) => left.localeCompare(right));
}

function summarize(entries: readonly FleetFuelEntryForReport[]): FuelAccumulator {
  const totals = entries.reduce((accumulator, entry) => {
    accumulator.entryCount += 1;
    accumulator.totalTicketDistanceKm += entry.ticketDistanceKm;
    accumulator.totalManualDistanceKm += entry.manualDistanceKm;
    accumulator.totalDistanceKm += entry.distanceKm;
    accumulator.totalLiters += entry.litersFilled;
    accumulator.totalCost += entry.totalCost;
    if (entry.distanceKm > 0) {
      accumulator.entriesWithDistance += 1;
      accumulator.coveredDistanceKm += entry.distanceKm;
      accumulator.coveredLiters += entry.litersFilled;
      accumulator.coveredCost += entry.totalCost;
    }
    return accumulator;
  }, emptyAccumulator());

  totals.coveragePercent = totals.entryCount > 0 ? (totals.entriesWithDistance / totals.entryCount) * 100 : null;
  totals.litersPer100Km = ratioPer100(totals.coveredLiters, totals.coveredDistanceKm);
  totals.costPerKm = ratio(totals.coveredCost, totals.coveredDistanceKm);
  return totals;
}

function publicTotals(totals: FuelAccumulator): FleetFuelTotals {
  return {
    entryCount: totals.entryCount,
    entriesWithDistance: totals.entriesWithDistance,
    coveragePercent: totals.coveragePercent,
    totalTicketDistanceKm: totals.totalTicketDistanceKm,
    totalManualDistanceKm: totals.totalManualDistanceKm,
    totalDistanceKm: totals.totalDistanceKm,
    totalLiters: totals.totalLiters,
    totalCost: totals.totalCost,
    litersPer100Km: totals.litersPer100Km,
    costPerKm: totals.costPerKm
  };
}

function ratio(numerator: number, denominator: number): number | null {
  return denominator > 0 ? numerator / denominator : null;
}

function ratioPer100(numerator: number, denominator: number): number | null {
  const value = ratio(numerator, denominator);
  return value === null ? null : value * 100;
}
