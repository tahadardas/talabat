CREATE TABLE IF NOT EXISTS `search_index` (
  `id` TEXT PRIMARY KEY NOT NULL,
  `entity_type` TEXT NOT NULL,
  `entity_id` TEXT NOT NULL,
  `title` TEXT NOT NULL,
  `subtitle` TEXT NOT NULL DEFAULT '',
  `search_text` TEXT NOT NULL,
  `route` TEXT NOT NULL,
  `metadata_json` TEXT NOT NULL DEFAULT '{}',
  `last_indexed_at` TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS `search_index_entity_unique`
  ON `search_index` (`entity_type`, `entity_id`);

CREATE INDEX IF NOT EXISTS `search_index_search_text_idx`
  ON `search_index` (`search_text`);

CREATE INDEX IF NOT EXISTS `search_index_entity_type_idx`
  ON `search_index` (`entity_type`);
