import { describe, expect, it } from "vitest";
import { ModalStack } from "./modalStack";
import { nextPage, normalizeQuickCreateQuery } from "./uiLogic";

describe("shared UI behavior", () => {
  it("normalizes quick-create labels and rejects empty input", () => {
    expect(normalizeQuickCreateQuery("  شركة   البناء  ", 1)).toBe("شركة البناء");
    expect(normalizeQuickCreateQuery("   ", 1)).toBeNull();
  });

  it("moves pagination forward without crossing the last page", () => {
    expect(nextPage(1, 4)).toBe(2);
    expect(nextPage(4, 4)).toBe(4);
  });

  it("keeps only the latest dialog interactive", () => {
    const stack = new ModalStack();
    const releaseOrder = stack.register("order");
    const releaseCustomer = stack.register("customer");

    expect(stack.isTop("order")).toBe(false);
    expect(stack.isTop("customer")).toBe(true);
    expect(stack.layer("customer")).toBeGreaterThan(stack.layer("order"));

    releaseCustomer();
    expect(stack.isTop("order")).toBe(true);
    releaseOrder();
    expect(stack.size).toBe(0);
  });
});
