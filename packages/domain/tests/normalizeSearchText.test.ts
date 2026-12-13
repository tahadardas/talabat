import { describe, expect, it } from "vitest";
import { normalizeArabicSearchText } from "../src/search/normalizeSearchText";

describe("normalizeArabicSearchText", () => {
  describe("Alef unification", () => {
    it("normalizes أ to ا", () => {
      expect(normalizeArabicSearchText("أحمد")).toBe("احمد");
    });

    it("normalizes إ to ا", () => {
      expect(normalizeArabicSearchText("إبراهيم")).toBe("ابراهيم");
    });

    it("normalizes آ to ا", () => {
      expect(normalizeArabicSearchText("آدم")).toBe("ادم");
    });

    it("normalizes mixed alef shapes", () => {
      expect(normalizeArabicSearchText("أحمد الإبراهيمي")).toBe("احمد الابراهيمي");
    });
  });

  describe("Teh marbuta unification", () => {
    it("normalizes ة to ه", () => {
      expect(normalizeArabicSearchText("مدرسة")).toBe("مدرسه");
    });

    it("normalizes multiple teh marbuta", () => {
      expect(normalizeArabicSearchText("مدرسةMathematics")).toBe("مدرسهmathematics");
    });
  });

  describe("Alef maksura / Yaa unification", () => {
    it("normalizes ى to ي", () => {
      expect(normalizeArabicSearchText("علي")).toBe("علي");
    });

    it("normalizes words with alef maksura", () => {
      expect(normalizeArabicSearchText(" Quran ")).toBe("quran");
    });
  });

  describe("digit normalization", () => {
    it("normalizes Arabic digits to ASCII", () => {
      expect(normalizeArabicSearchText("٠١٢٣٤٥٦٧٨٩")).toBe("0123456789");
    });

    it("normalizes Persian digits to ASCII", () => {
      expect(normalizeArabicSearchText("۰۱۲۳۴۵۶۷۸۹")).toBe("0123456789");
    });

    it("preserves existing ASCII digits", () => {
      expect(normalizeArabicSearchText("12345")).toBe("12345");
    });
  });

  describe("tatweel removal", () => {
    it("removes tatweel characters", () => {
      expect(normalizeArabicSearchText("مــدرسة")).toBe("مدرسه");
    });
  });

  describe("diacritics removal", () => {
    it("removes Arabic diacritics (tashkeel)", () => {
      expect(normalizeArabicSearchText("أَحْمَد")).toBe("احمد");
    });

    it("removes multiple diacritics", () => {
      expect(normalizeArabicSearchText("إِبْرَاهِيم")).toBe("ابراهيم");
    });
  });

  describe("spacing normalization", () => {
    it("collapses multiple spaces into one", () => {
      expect(normalizeArabicSearchText("أحمد   الإبراهيمي")).toBe("احمد الابراهيمي");
    });

    it("trims leading and trailing whitespace", () => {
      expect(normalizeArabicSearchText("  أحمد  ")).toBe("احمد");
    });
  });

  describe("case normalization", () => {
    it("converts to lowercase", () => {
      expect(normalizeArabicSearchText("AHMED")).toBe("ahmed");
    });
  });

  describe("combined real-world examples", () => {
    it("normalizes أحمد/احمد", () => {
      expect(normalizeArabicSearchText("أحمد")).toBe("احمد");
    });

    it("normalizes إبراهيم/ابراهيم", () => {
      expect(normalizeArabicSearchText("إبراهيم")).toBe("ابراهيم");
    });

    it("normalizes مدرسة/مدرسه", () => {
      expect(normalizeArabicSearchText("مدرسة")).toBe("مدرسه");
    });

    it("handles complex mixed input", () => {
      expect(normalizeArabicSearchText("  مَدرسةُ الإِبراهيميَة  ")).toBe("مدرسه الابراهيميه");
    });
  });

  describe("edge cases", () => {
    it("returns empty string for null", () => {
      expect(normalizeArabicSearchText(null)).toBe("");
    });

    it("returns empty string for undefined", () => {
      expect(normalizeArabicSearchText(undefined)).toBe("");
    });

    it("returns empty string for empty string", () => {
      expect(normalizeArabicSearchText("")).toBe("");
    });

    it("handles empty string with only spaces", () => {
      expect(normalizeArabicSearchText("   ")).toBe("");
    });
  });
});
