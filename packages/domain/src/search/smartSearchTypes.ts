export interface SmartSearchResult {
  id: string;
  label: string;
  description?: string;
  score: number;
  metadata?: Record<string, any>;
}

export interface SearchOptions {
  limit?: number;
  minChars?: number;
  extraFilter?: Record<string, any>;
}
