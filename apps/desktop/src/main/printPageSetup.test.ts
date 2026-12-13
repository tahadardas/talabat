import { describe, expect, it } from "vitest";
import {
  applyPageSetup,
  buildPrintPageSetup,
  resolveDesignHeightMm,
  resolveDesignWidthMm,
  resolvePrintSheet
} from "@ready-mix/shared";
import { defaultReceiptCss, defaultReceiptHtml } from "../../../../packages/db/src/seed/defaultReceiptTemplate";

const landscapeTemplateHtml = `<!doctype html><html dir="rtl"><head><style>@page { size: A5 landscape; margin: 0; }
.receipt-container { width: 210mm; height: 148mm; }</style></head><body><div class="receipt-container"></div></body></html>`;

const unknownDesignHtml = `<!doctype html><html dir="rtl"><head><style>@page { size: A5 landscape; margin: 0; }</style></head><body><div class="report"></div></body></html>`;

function pageSetup(html: string, input: { paperSize: string; orientation: string; marginMm: number }) {
  return buildPrintPageSetup(input, resolveDesignWidthMm(html), resolveDesignHeightMm(html));
}

describe("print page setup", () => {
  it("reads the authored receipt size from the template css", () => {
    expect(resolveDesignWidthMm(landscapeTemplateHtml)).toBe(210);
    expect(resolveDesignHeightMm(landscapeTemplateHtml)).toBe(148);
    expect(resolveDesignWidthMm("<div class='receipt-container'></div>")).toBeNull();
  });

  it("overrides the hard-coded landscape @page when portrait is selected", () => {
    const result = applyPageSetup(landscapeTemplateHtml, { paperSize: "A5", orientation: "PORTRAIT", marginMm: 0 }, "print");

    expect(result).toContain("@page { size: A5 portrait; margin: 0mm; }");
    expect(result.indexOf("data-page-setup")).toBeGreaterThan(result.indexOf("@page { size: A5 landscape"));
  });

  it("turns the wide receipt to fill a portrait A5 sheet at its real size", () => {
    const setup = pageSetup(landscapeTemplateHtml, { paperSize: "A5", orientation: "PORTRAIT", marginMm: 0 });

    expect(setup.zoom).toBe(1);
    expect(setup.orientation).toBe("portrait");
    expect(setup.css).toContain("rotate(90deg)");
    expect(setup.css).toContain("translate(148mm, 0mm)");
    expect(setup.css).not.toContain("zoom:");
  });

  it("prints the wide receipt upright on a landscape A5 sheet at 100%", () => {
    const setup = pageSetup(landscapeTemplateHtml, { paperSize: "A5", orientation: "LANDSCAPE", marginMm: 0 });

    expect(setup.zoom).toBe(1);
    expect(setup.orientation).toBe("landscape");
    expect(setup.css).toContain("@page { size: A5 landscape; margin: 0mm; }");
    expect(setup.css).not.toContain("zoom");
    expect(setup.css).not.toContain("rotate");
  });

  it("shrinks and turns the receipt only when margins leave less room than A5", () => {
    const setup = pageSetup(landscapeTemplateHtml, { paperSize: "A5", orientation: "PORTRAIT", marginMm: 5 });

    expect(setup.zoom).toBeCloseTo(138 / 148, 3);
    expect(setup.css).toContain("rotate(90deg) scale(0.9324)");
    expect(setup.css).toContain("translate(137.9976mm, 2.098mm)");
  });

  it("prints the A5 receipt at its real size at the page start on A4 portrait", () => {
    const setup = pageSetup(landscapeTemplateHtml, { paperSize: "A4", orientation: "PORTRAIT", marginMm: 0 });

    expect(setup.zoom).toBe(1);
    expect(setup.css).toContain("@page { size: A4 portrait; margin: 0mm; }");
    expect(setup.css).toContain("margin: 0 !important");
    expect(setup.css).not.toContain("zoom");
    expect(setup.css).not.toContain("rotate");
  });

  it("prints the A5 receipt at its real size at the page start on A4 landscape", () => {
    const setup = pageSetup(landscapeTemplateHtml, { paperSize: "A4", orientation: "LANDSCAPE", marginMm: 0 });

    expect(setup.zoom).toBe(1);
    expect(setup.css).toContain("@page { size: A4 landscape; margin: 0mm; }");
    expect(setup.css).not.toContain("zoom");
    expect(setup.css).not.toContain("rotate");
  });

  it("forces the container to the printable area when the design size is unknown", () => {
    const setup = pageSetup(unknownDesignHtml, { paperSize: "A4", orientation: "PORTRAIT", marginMm: 10 });

    expect(setup.zoom).toBe(1);
    expect(setup.css).toContain("width: 190mm !important");
    expect(setup.css).toContain("height: 277mm !important");
  });

  it("does not touch thermal or unknown paper sizes", () => {
    expect(applyPageSetup(landscapeTemplateHtml, { paperSize: "THERMAL_80", orientation: "PORTRAIT" }, "print")).toBe(landscapeTemplateHtml);
    expect(applyPageSetup(landscapeTemplateHtml, { paperSize: undefined, orientation: "PORTRAIT" }, "print")).toBe(landscapeTemplateHtml);
  });

  it("previews the turned receipt on a portrait sheet on screen", () => {
    const result = applyPageSetup(landscapeTemplateHtml, { paperSize: "A5", orientation: "PORTRAIT", marginMm: 0 }, "screen");

    expect(result).toContain("@media screen");
    expect(result).toContain("width: 148mm");
    expect(result).toContain("height: 210mm");
    expect(result).toContain("rotate(90deg)");
  });

  it("previews the receipt upright on a landscape sheet on screen", () => {
    const result = applyPageSetup(landscapeTemplateHtml, { paperSize: "A5", orientation: "LANDSCAPE", marginMm: 0 }, "screen");

    expect(result).toContain("@media screen");
    expect(result).not.toContain("rotate");
  });

  it("prefixes the style when the html has no head element", () => {
    const result = applyPageSetup("<div class=\"receipt-container\"></div>", { paperSize: "A5", orientation: "PORTRAIT" }, "print");

    expect(result.startsWith("<style data-page-setup>")).toBe(true);
  });

  const shippedTicket = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><style>${defaultReceiptCss}</style></head><body>${defaultReceiptHtml}</body></html>`;

  it("prints the shipped receipt upright on a portrait A5 sheet", () => {
    const result = applyPageSetup(shippedTicket, { paperSize: "A5", orientation: "PORTRAIT", marginMm: 0 }, "print");

    expect(result).toContain("@page { size: A5 portrait; margin: 0mm; }");
    expect(result).not.toContain("rotate");
    expect(result).not.toContain("zoom");
    expect(result.indexOf("data-page-setup")).toBeGreaterThan(result.indexOf("size: A5 portrait"));
  });

  it("turns the shipped receipt when a landscape sheet is selected", () => {
    const result = applyPageSetup(shippedTicket, { paperSize: "A5", orientation: "LANDSCAPE", marginMm: 0 }, "print");

    expect(result).toContain("@page { size: A5 landscape; margin: 0mm; }");
    expect(result).toContain("rotate(90deg)");
  });
});

describe("A5 receipt on a printer that stays on A4", () => {
  it("sends the job on the printer's larger paper", () => {
    expect(resolvePrintSheet("A5", "A4")).toBe("A4");
    expect(resolvePrintSheet("A5", "A5")).toBe("A5");
    expect(resolvePrintSheet("A5", null)).toBe("A5");
    expect(resolvePrintSheet("A4", "A5")).toBe("A4");
    expect(resolvePrintSheet("THERMAL_80", "A4")).toBeNull();
  });

  it("turns the upright receipt into the top of the sheet, for a half sheet fed across the tray", () => {
    const html = `<style>${defaultReceiptCss}</style>${defaultReceiptHtml}`;
    const result = applyPageSetup(html, { paperSize: "A4", orientation: "PORTRAIT", marginMm: 0 }, "print");

    expect(result).toContain("@page { size: A4 portrait; margin: 0mm; }");
    expect(result).toContain("translate(0.5mm, 148mm) rotate(-90deg)");
    expect(result).not.toContain("zoom");
  });
});
