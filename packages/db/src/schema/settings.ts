import { integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import type { PrintOrientation, PrintPaperSize, RecordStatus } from "@ready-mix/domain";
import { users } from "./auth";

export const companySettings = sqliteTable("company_settings", {
  id: text("id").primaryKey(),
  companyNameAr: text("company_name_ar").notNull(),
  companyNameEn: text("company_name_en").notNull(),
  logoPath: text("logo_path").notNull().default(""),
  phone: text("phone").notNull().default(""),
  mobile: text("mobile").notNull().default(""),
  address: text("address").notNull().default(""),
  defaultPaperSize: text("default_paper_size").$type<PrintPaperSize>().notNull().default("A5"),
  defaultOrientation: text("default_orientation").$type<PrintOrientation>().notNull().default("PORTRAIT"),
  defaultMarginMm: integer("default_margin_mm").notNull().default(8),
  oilChangeWarningKm: integer("oil_change_warning_km").notNull().default(4500),
  oilChangeDueKm: integer("oil_change_due_km").notNull().default(5000),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull()
});

export const documentCounters = sqliteTable(
  "document_counters",
  {
    id: text("id").primaryKey(),
    counterKey: text("counter_key").notNull(),
    nextValue: integer("next_value").notNull(),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull()
  },
  (table) => ({
    keyUnique: uniqueIndex("document_counters_key_unique").on(table.counterKey)
  })
);

export const printTemplates = sqliteTable(
  "print_templates",
  {
    id: text("id").primaryKey(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    documentType: text("document_type").notNull(),
    paperSize: text("paper_size").$type<PrintPaperSize>().notNull(),
    orientation: text("orientation").$type<PrintOrientation>().notNull(),
    marginMm: integer("margin_mm").notNull().default(8),
    logoHeight: integer("logo_height").notNull().default(12),
    isDefault: integer("is_default", { mode: "boolean" }).notNull().default(false),
    status: text("status").$type<RecordStatus>().notNull().default("ACTIVE"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull()
  },
  (table) => ({
    codeUnique: uniqueIndex("print_templates_code_unique").on(table.code)
  })
);

export const printTemplateVersions = sqliteTable(
  "print_template_versions",
  {
    id: text("id").primaryKey(),
    templateId: text("template_id")
      .notNull()
      .references(() => printTemplates.id, { onDelete: "cascade" }),
    versionNo: integer("version_no").notNull(),
    htmlContent: text("html_content").notNull(),
    cssContent: text("css_content").notNull(),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: text("created_at").notNull()
  },
  (table) => ({
    versionUnique: uniqueIndex("print_template_versions_template_version_unique").on(table.templateId, table.versionNo)
  })
);

export type CompanySettings = typeof companySettings.$inferSelect;
export type DocumentCounterRow = typeof documentCounters.$inferSelect;
export type PrintTemplate = typeof printTemplates.$inferSelect;
export type PrintTemplateVersion = typeof printTemplateVersions.$inferSelect;
