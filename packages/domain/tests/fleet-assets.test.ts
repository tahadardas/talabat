import { describe, expect, it } from "vitest";
import { buildFleetAlerts, buildFleetFuelComparison, fleetFuelEntrySchema, saveFleetFuelLedgerSchema } from "../src";

const vehicles = [
  { id: "11111111-1111-4111-8111-111111111111", vehicleNo: "101", plateNo: "أ-101", type: "MIXER" },
  { id: "22222222-2222-4222-8222-222222222222", vehicleNo: "102", plateNo: "أ-102", type: "MIXER" },
  { id: "33333333-3333-4333-8333-333333333333", vehicleNo: "201", plateNo: "ب-201", type: "PUMP" }
];

const entry = (
  vehicleId: string,
  fuelDate: string,
  distanceKm: number,
  litersFilled: number,
  totalCost: number,
  manualDistanceKm = 0
) => ({
  vehicleId,
  fuelDate,
  ticketDistanceKm: distanceKm - manualDistanceKm,
  manualDistanceKm,
  distanceKm,
  litersFilled,
  totalCost
});

describe("fleet fuel rules", () => {
  it("compares vehicles by liters per 100 km and ranks the heavier consumer first", () => {
    const report = buildFleetFuelComparison(vehicles, [
      entry(vehicles[0]!.id, "2026-08-15", 100, 40, 400),
      entry(vehicles[1]!.id, "2026-08-15", 200, 50, 500)
    ]);

    expect(report.byVehicle.find((row) => row.vehicleNo === "101")?.litersPer100Km).toBe(40);
    expect(report.byVehicle.find((row) => row.vehicleNo === "102")?.litersPer100Km).toBe(25);
    expect(report.byVehicle.find((row) => row.vehicleNo === "101")?.consumptionRank).toBe(1);
    expect(report.byVehicle.find((row) => row.vehicleNo === "102")?.consumptionRank).toBe(2);
    expect(report.totals.litersPer100Km).toBe(30);
    expect(report.totals.coveragePercent).toBe(100);
  });

  it("groups comparable vehicles by type without inventing efficiency when distance is zero", () => {
    const report = buildFleetFuelComparison(vehicles, [
      entry(vehicles[2]!.id, "2026-08-15", 0, 80, 800)
    ]);

    const pump = report.byType.find((row) => row.vehicleType === "PUMP");
    expect(pump?.totalLiters).toBe(80);
    expect(pump?.litersPer100Km).toBeNull();
    expect(pump?.coveragePercent).toBe(0);
  });

  it("reports coverage and manual distance separately from ticket distance", () => {
    const report = buildFleetFuelComparison(vehicles, [
      entry(vehicles[0]!.id, "2026-08-01", 100, 40, 400),
      entry(vehicles[0]!.id, "2026-08-02", 60, 0, 0, 60),
      entry(vehicles[1]!.id, "2026-08-02", 0, 10, 100)
    ]);

    const mixer = report.byVehicle.find((row) => row.vehicleNo === "101");
    expect(mixer).toMatchObject({ totalTicketDistanceKm: 100, totalManualDistanceKm: 60, totalDistanceKm: 160, coveragePercent: 100 });
    expect(report.totals).toMatchObject({ entryCount: 3, entriesWithDistance: 2, totalLiters: 50, totalDistanceKm: 160 });
    expect(report.totals.coveragePercent).toBeCloseTo(66.666, 2);
    expect(report.totals.litersPer100Km).toBe(25);
  });

  it("builds monthly and yearly trends in chronological order", () => {
    const report = buildFleetFuelComparison(vehicles, [
      entry(vehicles[0]!.id, "2026-08-15", 100, 40, 400),
      entry(vehicles[0]!.id, "2025-12-15", 100, 20, 200),
      entry(vehicles[1]!.id, "2026-01-10", 100, 10, 100)
    ]);

    expect(report.byMonth.map((row) => row.month)).toEqual(["2025-12", "2026-01", "2026-08"]);
    expect(report.byYear.map((row) => row.year)).toEqual(["2025", "2026"]);
    expect(report.byYear[1]).toMatchObject({ totalLiters: 50, totalCost: 500 });
  });

  it("rejects negative fuel data and duplicate vehicles in the daily ledger", () => {
    expect(() =>
      fleetFuelEntrySchema.parse({
        vehicleId: vehicles[0]!.id,
        fuelDate: "2026-08-15",
        manualDistanceKm: -1,
        litersFilled: 20,
        unitPrice: 10,
        expectedVersion: 0,
        notes: ""
      })
    ).toThrow();

    expect(() =>
      saveFleetFuelLedgerSchema.parse({
        fuelDate: "2026-08-15",
        entries: [
          { vehicleId: vehicles[0]!.id, fuelDate: "2026-08-15", litersFilled: 2, unitPrice: 1, expectedVersion: 0, notes: "" },
          { vehicleId: vehicles[0]!.id, fuelDate: "2026-08-15", litersFilled: 3, unitPrice: 1, expectedVersion: 0, notes: "" }
        ]
      })
    ).toThrow(/تكرار السيارة/);
  });
});

describe("fleet alerts", () => {
  const base = {
    recordType: "MAINTENANCE" as const,
    vehicleId: vehicles[0]!.id,
    vehicleNo: "101",
    plateNo: "أ-101",
    vehicleType: "MIXER",
    latestOdometerKm: 48_500
  };

  it("flags overdue maintenance and due warranties with severities", () => {
    const alerts = buildFleetAlerts(
      [
        { ...base, recordId: "m1", title: "زيت", dueDate: "2026-10-01", dueOdometerKm: null },
        { ...base, recordId: "m2", title: "فحص", dueDate: "2026-11-05", dueOdometerKm: null },
        { ...base, recordId: "p1", recordType: "PART", title: "فلتر", dueDate: "2026-11-20", dueOdometerKm: null }
      ],
      { withinDays: 30, withinKm: 1000 },
      "2026-11-01"
    );

    expect(alerts.map((alert) => alert.kind)).toEqual(["MAINTENANCE_OVERDUE", "MAINTENANCE_DUE_DATE", "WARRANTY_EXPIRING"]);
    expect(alerts[0]?.severity).toBe("CRITICAL");
    expect(alerts[0]?.daysRemaining).toBe(-31);
    expect(alerts[1]?.severity).toBe("WARNING");
    expect(alerts[2]?.severity).toBe("INFO");
  });

  it("flags odometer-based due maintenance and ignores far future dates", () => {
    const alerts = buildFleetAlerts(
      [
        { ...base, recordId: "m1", title: "زيت", dueDate: "2027-06-01", dueOdometerKm: 49_000 },
        { ...base, recordId: "m2", title: "إطارات", dueDate: "2027-06-01", dueOdometerKm: 60_000 }
      ],
      { withinDays: 30, withinKm: 1000 },
      "2026-11-01"
    );

    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({ recordId: "m1", kind: "MAINTENANCE_DUE_ODOMETER", kmRemaining: 500, severity: "INFO" });
  });
});
