import { normalizeArabicSearchText } from "@ready-mix/domain";
import type { SmartSearchResult } from "./SmartCombobox";

const MAX_OPTIONS = 50;

export function filterSmartOptions(options: SmartSearchResult[], query: string): SmartSearchResult[] {
  const normalized = normalizeArabicSearchText(query);
  if (!normalized) return options.slice(0, MAX_OPTIONS);
  return options
    .filter((option) => normalizeArabicSearchText(option.label).includes(normalized))
    .slice(0, MAX_OPTIONS);
}
