import { eq, sql } from "drizzle-orm";
import type { AppDatabase } from "../database";
import {
  companySettings,
  documentCounters,
  printTemplates,
  printTemplateVersions,
  deliveryTickets,
  orders,
  leasedOutTickets,
  type CompanySettings,
  type DocumentCounterRow,
  type PrintTemplate,
  type PrintTemplateVersion
} from "../schema";
import { allocateDocumentNumber, type PrintOrientation, type PrintPaperSize } from "@ready-mix/domain";
import { createId, timestamps, updatedAt } from "./helpers";

export interface CompanySettingsInput {
  companyNameAr: string;
  companyNameEn: string;
  logoPath: string;
  phone: string;
  mobile: string;
  address: string;
  defaultPaperSize: PrintPaperSize;
  defaultOrientation: PrintOrientation;
  defaultMarginMm: number;
  oilChangeWarningKm: number;
  oilChangeDueKm: number;
}

export interface PrintTemplateInput {
  code: string;
  name: string;
  documentType: string;
  paperSize: PrintPaperSize;
  orientation: PrintOrientation;
  marginMm: number;
  logoHeight: number;
  isDefault: boolean;
  htmlContent: string;
  cssContent: string;
  createdBy: string | null;
}

export class SettingsRepository {
  public constructor(private readonly db: AppDatabase) {}

  public getCompanySettings(): CompanySettings | undefined {
    return this.db.select().from(companySettings).limit(1).get();
  }

  public updateCompanySettings(id: string, input: CompanySettingsInput): CompanySettings {
    this.db
      .update(companySettings)
      .set({ ...input, updatedAt: updatedAt() })
      .where(eq(companySettings.id, id))
      .run();
    const row = this.db.select().from(companySettings).where(eq(companySettings.id, id)).get();
    if (!row) {
      throw new Error("Company settings not found.");
    }
    return row;
  }

  public allocateCounter(counterKey: "ORDER" | "TICKET" | "LEASED_OUT_TICKET"): number {
    let result = 0;
    this.db.transaction((tx) => {
      const row = tx.select().from(documentCounters).where(eq(documentCounters.counterKey, counterKey)).get();
      if (!row) {
        throw new Error(`Missing document counter: ${counterKey}`);
      }

      let nextValue = row.nextValue;

      // Self-healing: Check actual max value in DB to avoid UNIQUE constraint violations
      if (counterKey === "TICKET") {
        const maxTicket = tx.select({ maxVal: sql<number>`max(${deliveryTickets.ticketNo})` }).from(deliveryTickets).get();
        const currentMax = maxTicket?.maxVal ?? 0;
        nextValue = Math.max(nextValue, currentMax + 1);
      } else if (counterKey === "ORDER") {
        const maxOrder = tx.select({ maxVal: sql<number>`max(${orders.orderNo})` }).from(orders).get();
        const currentMax = maxOrder?.maxVal ?? 0;
        nextValue = Math.max(nextValue, currentMax + 1);
      } else if (counterKey === "LEASED_OUT_TICKET") {
        const maxTicket = tx.select({ maxVal: sql<number>`max(${leasedOutTickets.ticketNo})` }).from(leasedOutTickets).get();
        const currentMax = maxTicket?.maxVal ?? 0;
        nextValue = Math.max(nextValue, currentMax + 1);
      }

      const allocated = allocateDocumentNumber({ key: row.counterKey, nextValue });
      tx.update(documentCounters)
        .set({ nextValue: allocated.nextCounterValue, updatedAt: updatedAt() })
        .where(eq(documentCounters.id, row.id))
        .run();
      result = allocated.documentNo;
    });
    return result;
  }

  public listCounters(): DocumentCounterRow[] {
    return this.db.select().from(documentCounters).all();
  }

  public listTemplates(): PrintTemplate[] {
    return this.db.select().from(printTemplates).all();
  }

  public getDefaultTemplate(documentType: string): { template: PrintTemplate; version: PrintTemplateVersion } | undefined {
    const template = this.db
      .select()
      .from(printTemplates)
      .where(eq(printTemplates.documentType, documentType))
      .all()
      .find((row) => row.isDefault && row.status === "ACTIVE");

    if (!template) {
      return undefined;
    }

    const version = this.db
      .select()
      .from(printTemplateVersions)
      .where(eq(printTemplateVersions.templateId, template.id))
      .all()
      .sort((a, b) => b.versionNo - a.versionNo)[0];

    return version ? { template, version } : undefined;
  }

  public getTemplateVersion(templateId: string): PrintTemplateVersion | undefined {
    return this.db
      .select()
      .from(printTemplateVersions)
      .where(eq(printTemplateVersions.templateId, templateId))
      .all()
      .sort((a, b) => b.versionNo - a.versionNo)[0];
  }

  public createTemplate(input: PrintTemplateInput): { template: PrintTemplate; version: PrintTemplateVersion } {
    const stamp = timestamps();
    const template: PrintTemplate = {
      id: createId(),
      code: input.code,
      name: input.name,
      documentType: input.documentType,
      paperSize: input.paperSize,
      orientation: input.orientation,
      marginMm: input.marginMm,
      logoHeight: input.logoHeight,
      isDefault: input.isDefault,
      status: "ACTIVE",
      ...stamp
    };
    const version: PrintTemplateVersion = {
      id: createId(),
      templateId: template.id,
      versionNo: 1,
      htmlContent: input.htmlContent,
      cssContent: input.cssContent,
      createdBy: input.createdBy,
      createdAt: stamp.createdAt
    };

    this.db.insert(printTemplates).values(template).run();
    this.db.insert(printTemplateVersions).values(version).run();
    return { template, version };
  }

  public addTemplateVersion(
    templateId: string,
    input: Pick<PrintTemplateInput, "name" | "paperSize" | "orientation" | "marginMm" | "logoHeight" | "isDefault" | "htmlContent" | "cssContent" | "createdBy">
  ): { template: PrintTemplate; version: PrintTemplateVersion } {
    const current = this.db.select().from(printTemplates).where(eq(printTemplates.id, templateId)).get();
    if (!current) {
      throw new Error("Print template not found.");
    }
    const previousVersion = this.getTemplateVersion(templateId);
    const versionNo = (previousVersion?.versionNo ?? 0) + 1;

    this.db
      .update(printTemplates)
      .set({
        name: input.name,
        paperSize: input.paperSize,
        orientation: input.orientation,
        marginMm: input.marginMm,
        logoHeight: input.logoHeight,
        isDefault: input.isDefault,
        updatedAt: updatedAt()
      })
      .where(eq(printTemplates.id, templateId))
      .run();

    const version: PrintTemplateVersion = {
      id: createId(),
      templateId,
      versionNo,
      htmlContent: input.htmlContent,
      cssContent: input.cssContent,
      createdBy: input.createdBy,
      createdAt: new Date().toISOString()
    };
    this.db.insert(printTemplateVersions).values(version).run();

    const template = this.db.select().from(printTemplates).where(eq(printTemplates.id, templateId)).get();
    if (!template) {
      throw new Error("Print template not found after update.");
    }
    return { template, version };
  }
}
