/**
 * Normalizes Arabic text for search purposes.
 * This is for indexing and matching, not for display.
 */
export function normalizeArabicSearchText(value: string | null | undefined): string {
  if (value === null || value === undefined) return "";

  let normalized = value.trim().toLowerCase();

  // Remove double spaces
  normalized = normalized.replace(/\s+/g, " ");

  // Remove Arabic diacritics (Tashkeel)
  normalized = normalized.replace(/[\u064B-\u0652]/g, "");

  // Remove tatweel (ـ)
  normalized = normalized.replace(/\u0640/g, "");

  // Unify Alef shapes (أ، إ، آ => ا)
  normalized = normalized.replace(/[أإآ]/g, "ا");

  // Unify Alef maksura / Kurdish ye if present
  normalized = normalized.replace(/[ٱ]/g, "ا");

  // Unify Teh Marbuta (ة => ه) for more lenient search
  normalized = normalized.replace(/ة/g, "ه");

  // Unify Yaa (ى => ي)
  normalized = normalized.replace(/ى/g, "ي");

  // Normalize Arabic/Persian digits to ASCII digits
  normalized = normalized.replace(/[٠١٢٣٤٥٦٧٨٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
  normalized = normalized.replace(/[۰۱۲۳۴۵۶۷۸۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));

  return normalized;
}
