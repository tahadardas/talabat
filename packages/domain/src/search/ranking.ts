import { normalizeArabicSearchText } from "./normalizeSearchText";
import { SmartSearchResult } from "./smartSearchTypes";

export interface RankableItem {
  id: string;
  name: string;
  searchName?: string;
  usageCount?: number;
  lastUsedAt?: string;
  description?: string;
  metadata?: Record<string, any>;
}

export function rankSearchResults(
  items: RankableItem[],
  query: string
): SmartSearchResult[] {
  const normalizedQuery = normalizeArabicSearchText(query);
  
  const results: SmartSearchResult[] = items.map((item) => {
    const itemName = normalizeArabicSearchText(item.name);
    const itemSearchName = item.searchName || itemName;
    
    let score = 0;

    if (normalizedQuery) {
      // 1. Exact match
      if (itemSearchName === normalizedQuery) {
        score += 1000;
      }
      // 2. Starts with
      else if (itemSearchName.startsWith(normalizedQuery)) {
        score += 500;
      }
      // 3. Contains
      else if (itemSearchName.includes(normalizedQuery)) {
        score += 100;
      }
    } else {
      // If no query, we rank by usage only (default dropdown mode)
      score = 1;
    }

    // 4. Usage bonus (0.1 points per use, cap at 50)
    score += Math.min((item.usageCount || 0) * 0.1, 50);

    // 5. Recent usage bonus (if used in last 30 days)
    if (item.lastUsedAt) {
      const lastUsed = new Date(item.lastUsedAt).getTime();
      const now = Date.now();
      const diffDays = (now - lastUsed) / (1000 * 60 * 60 * 24);
      if (diffDays < 30) {
        score += (30 - diffDays); // Up to 30 points
      }
    }

    return {
      id: item.id,
      label: item.name,
      description: item.description,
      score,
      metadata: item.metadata
    };
  });

  return results
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score);
}
