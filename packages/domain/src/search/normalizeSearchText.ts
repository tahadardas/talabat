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
  
  // Unify Alef shapes (أ، إ، آ => ا)
  normalized = normalized.replace(/[أإآ]/g, "ا");
  
  // Unify Teh Marbuta (ة => ه) for more lenient search
  normalized = normalized.replace(/ة/g, "ه");
  
  // Unify Yaa (ى => ي)
  normalized = normalized.replace(/ى/g, "ي");

  return normalized;
}
