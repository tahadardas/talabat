export function normalizeArabicText(value: string | null | undefined): string {
  if (!value) return "";
  
  return value
    .trim()
    .replace(/\s+/g, " ") // Normalize multiple spaces
    .replace(/[أإآ]/g, "ا") // Normalize Alif
    .replace(/ة/g, "ه") // Normalize Teh Marbuta (careful here, but common in matching)
    .replace(/ى/g, "ي"); // Normalize Alef Maksura
}

export function cleanRawValue(value: any): string {
  if (value === null || value === undefined) return "";
  return String(value).trim();
}
