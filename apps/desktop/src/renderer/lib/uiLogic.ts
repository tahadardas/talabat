export function normalizeQuickCreateQuery(query: string, minimumCharacters: number): string | null {
  const normalized = query.trim().replace(/\s+/g, " ");
  return normalized.length >= minimumCharacters ? normalized : null;
}

export function nextPage(currentPage: number, totalPages: number): number {
  return Math.min(Math.max(currentPage, 1) + 1, Math.max(totalPages, 1));
}

