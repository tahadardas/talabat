import { describe, expect, it } from "vitest";
import { canAccessPage, firstAccessiblePage, pagePermissionByKey } from "./pageAccess";

describe("page access policy", () => {
  it("maps every page to a dedicated interface permission", () => {
    expect(new Set(Object.values(pagePermissionByKey)).size).toBe(Object.keys(pagePermissionByKey).length);
  });

  it("does not allow an operational permission to expose an interface", () => {
    expect(canAccessPage(["orders.view"], "orders")).toBe(false);
    expect(canAccessPage(["ui.orders"], "orders")).toBe(true);
  });

  it("selects the first assigned page and keeps an Admin recovery path", () => {
    expect(firstAccessiblePage(["ui.vehicles"])).toBe("vehicles");
    expect(firstAccessiblePage([])).toBeNull();
    expect(canAccessPage([], "settings", true)).toBe(true);
  });
});
