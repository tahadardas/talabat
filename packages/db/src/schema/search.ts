import { index, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const searchIndex = sqliteTable(
  "search_index",
  {
    id: text("id").primaryKey(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    title: text("title").notNull(),
    subtitle: text("subtitle").notNull().default(""),
    searchText: text("search_text").notNull(),
    route: text("route").notNull(),
    metadataJson: text("metadata_json").notNull().default("{}"),
    lastIndexedAt: text("last_indexed_at").notNull()
  },
  (table) => ({
    entityUnique: uniqueIndex("search_index_entity_unique").on(table.entityType, table.entityId),
    searchTextIdx: index("search_index_search_text_idx").on(table.searchText),
    entityTypeIdx: index("search_index_entity_type_idx").on(table.entityType)
  })
);

export type SearchIndexRow = typeof searchIndex.$inferSelect;
