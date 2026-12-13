import { describe, expect, it } from "vitest";
import { buildDelegateReportHtml } from "./DelegateReportPage";

const reportWithoutCommission: Parameters<typeof buildDelegateReportHtml>[0] = {
  companyNameAr: "شركة الاختبار",
  companyLogo: "",
  commissionPerM3: null,
  rows: [],
  byDelegate: [
    {
      delegateId: "delegate-1",
      delegateName: "أحمد & شركاؤه",
      totalOrderCount: 2,
      totalTicketCount: 3,
      totalDeliveredQuantityM3: 12,
      commissionAmount: null
    }
  ],
  byDelegateMaterial: [],
  byMaterial: [],
  totals: {
    delegateCount: 1,
    totalOrderCount: 2,
    totalTicketCount: 3,
    totalDeliveredQuantityM3: 12,
    totalCommission: null
  }
};

describe("delegate report printable document", () => {
  it("omits every commission label when the accountant leaves the rate empty", () => {
    const html = buildDelegateReportHtml(reportWithoutCommission, "2026-08-01", "2026-08-31");

    expect(html).not.toContain("عمولة المتر");
    expect(html).not.toContain("إجمالي العمولة");
    expect(html).not.toContain("إجمالي العمولات");
    expect(html).toContain("أحمد &amp; شركاؤه");
  });

  it("shows the rate and calculated commission when explicitly supplied", () => {
    const html = buildDelegateReportHtml(
      {
        ...reportWithoutCommission,
        commissionPerM3: 2.5,
        byDelegate: [{ ...reportWithoutCommission.byDelegate[0]!, commissionAmount: 30 }],
        totals: { ...reportWithoutCommission.totals, totalCommission: 30 }
      },
      "2026-08-01",
      "2026-08-31"
    );

    expect(html).toContain("عمولة المتر");
    expect(html).toContain("إجمالي العمولات");
    expect(html).toMatch(/>\s*30\s*</);
    expect(html).not.toMatch(/[٠-٩]/);
  });
});
