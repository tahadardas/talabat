import { describe, expect, it } from "vitest";
import { buildDailyOrdersHtml, buildLeasedOutStatementHtml, buildRentedAssetsReportHtml, toPrintableLogoSource } from "./printDocuments";
import type { CompanySettings, RentalReport } from "./types";

const settings: CompanySettings = {
  id: "settings",
  companyNameAr: "شركة الغضب للبيتون المجبول",
  companyNameEn: "Al Ghadab Ready Mix",
  logoPath: "",
  phone: "011-0000000",
  mobile: "0999-000000",
  address: "عدرا الصناعية",
  defaultPaperSize: "A4",
  defaultOrientation: "LANDSCAPE",
  defaultMarginMm: 10,
  oilChangeWarningKm: 500,
  oilChangeDueKm: 1000
};

describe("print document builders", () => {
  it("prints the day's orders table with totals, Arabic statuses and escaped names", () => {
    const order = {
      id: "o1", orderNo: 41, orderDate: "2026-12-13", customerId: "c", customerName: "<b>شركة الرواد</b>", projectId: "p",
      projectName: "أبراج", concreteGradeName: "350", requestedQuantityM3: 30, deliveredQuantityM3: 16,
      remainingQuantityM3: 14, distanceKm: 12, pumpType: "", postingStatus: "DRAFT"
    };
    const html = buildDailyOrdersHtml({
      settings,
      orders: [order, { ...order, id: "o2", requestedQuantityM3: 10, deliveredQuantityM3: 10, remainingQuantityM3: 0, postingStatus: "POSTED" }],
      date: "2026-12-13",
      fallbackLogoSource: "data:image/png;base64,AA=="
    });

    expect(html).toContain("جدول الطلبيات اليومي");
    expect(html).toContain('<div class="stat-value">40</div>');
    expect(html).toContain('<div class="stat-value">26</div>');
    expect(html).toContain("غير مرحلة");
    expect(html).toContain("&lt;b&gt;شركة الرواد&lt;/b&gt;");
    expect(html).toContain("size: A4 portrait");
  });

  it("builds an Arabic leased-out statement and escapes stored text", () => {
    const html = buildLeasedOutStatementHtml({
      settings,
      filters: { fromDate: "2026-08-01", toDate: "2026-08-15" },
      fallbackLogoSource: "data:image/png;base64,AA==",
      generatedAt: new Date("2026-08-15T08:00:00.000Z"),
      tickets: [{
        id: "ticket-1",
        ticketNo: 17,
        ticketDate: "2026-08-15",
        vehicleId: "vehicle-1",
        vehicleNo: "V-1",
        plateNo: "123456",
        vehicleType: "MIXER",
        customerName: '<script>alert("x")</script> مجبل النور',
        deliveredQuantityM3: 12.5,
        fuelConsumedLiters: 4,
        notes: "",
        createdAt: "2026-08-15T08:00:00.000Z",
        updatedAt: "2026-08-15T08:00:00.000Z"
      }]
    });

    expect(html).toContain("كشف تشغيل وتأجير الآليات للغير");
    expect(html).toContain("مجبل النور");
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("data:image/png;base64,AA==");
  });

  it("prints both rented-vehicle and rented-pump report sections", () => {
    const report: RentalReport = {
      vehicles: [],
      pumps: [],
      vehicleOwners: [],
      totals: {
        rentedVehicleTripCount: 0,
        rentedVehicleQuantityM3: 0,
        rentedVehicleDistanceKm: 0,
        rentedPumpOrderCount: 0,
        rentedPumpTicketCount: 0,
        rentedPumpRequestedQuantityM3: 0,
        rentedPumpLoadedQuantityM3: 0
      }
    };
    const html = buildRentedAssetsReportHtml({
      settings,
      report,
      filters: { fromDate: "2026-08-15", toDate: "2026-08-15" },
      fallbackLogoSource: "data:image/png;base64,AA=="
    });

    expect(html).toContain("تفاصيل السيارات المستأجرة");
    expect(html).toContain("تفاصيل المضخات المستأجرة");
    expect(html).toContain("A4 landscape");
  });

  it("accepts safe image sources and rejects executable URLs", () => {
    expect(toPrintableLogoSource("C:\\brand\\logo.png", "fallback")).toBe("file:///C:/brand/logo.png");
    expect(toPrintableLogoSource("javascript:alert(1)", "fallback")).toBe("fallback");
  });
});
