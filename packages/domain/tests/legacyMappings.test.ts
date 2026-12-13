import { describe, expect, it } from "vitest";
import { DEFAULT_LEGACY_MAPPING, guessLegacyMapping } from "../src/legacy-import/legacyMappings";

describe("guessLegacyMapping", () => {
  it("keeps working with the original FileMaker column names", () => {
    const orders = guessLegacyMapping(Object.values(DEFAULT_LEGACY_MAPPING.orders), "orders");
    const tickets = guessLegacyMapping(Object.values(DEFAULT_LEGACY_MAPPING.tickets), "tickets");

    expect(orders).toEqual(DEFAULT_LEGACY_MAPPING.orders);
    expect(tickets).toEqual(DEFAULT_LEGACY_MAPPING.tickets);
  });

  it("detects Arabic headers for the orders sheet", () => {
    const mapping = guessLegacyMapping(
      ["رقم الطلبية", "اسم الزبون", "التاريخ", "الكمية المطلوبة", "العيار", "نوع الصب", "اسم المشروع", "المنطقة", "المندوب"],
      "orders"
    );

    expect(mapping).toEqual({
      legacy_order_id: "رقم الطلبية",
      customer_name: "اسم الزبون",
      order_date: "التاريخ",
      requested_quantity_m3: "الكمية المطلوبة",
      ayar: "العيار",
      pump_type: "نوع الصب",
      project_name: "اسم المشروع",
      area: "المنطقة",
      representative_name: "المندوب"
    });
  });

  it("detects Arabic headers for the tickets sheet", () => {
    const mapping = guessLegacyMapping(
      ["رقم الإيصال", "التاريخ", "اسم السائق", "رقم السيارة", "الكمية المفرغة", "المسافة", "العيار", "اسم الزبون", "اسم المشروع", "المنطقة"],
      "tickets"
    );

    expect(mapping.driver_name).toBe("اسم السائق");
    expect(mapping.vehicle_no).toBe("رقم السيارة");
    expect(mapping.legacy_ticket_no).toBe("رقم الإيصال");
    expect(mapping.delivered_quantity_m3).toBe("الكمية المفرغة");
    expect(mapping.distance_km).toBe("المسافة");
  });

  it("matches headers with spacing and casing differences", () => {
    const mapping = guessLegacyMapping(["Vehicle_No", "Driver Name", "Delivered Quantity M3", "Ticket Date"], "tickets");

    expect(mapping.vehicle_no).toBe("Vehicle_No");
    expect(mapping.driver_name).toBe("Driver Name");
    expect(mapping.delivered_quantity_m3).toBe("Delivered Quantity M3");
    expect(mapping.ticket_date).toBe("Ticket Date");
  });

  it("never assigns the same column to two fields", () => {
    const mapping = guessLegacyMapping(["التاريخ", "رقم السيارة"], "tickets");
    const values = Object.values(mapping);

    expect(new Set(values).size).toBe(values.length);
  });

  it("returns an empty mapping for unknown headers", () => {
    expect(guessLegacyMapping(["foo", "bar", "baz"], "orders")).toEqual({});
  });
});
