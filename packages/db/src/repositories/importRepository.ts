import { eq, and, desc, or, sql } from "drizzle-orm";
import { AppDatabase } from "../database";
import { importBatches, importErrors, NewImportBatch, NewImportError } from "../schema/import";
import { orders, deliveryTickets } from "../schema/operations";
import { customers, projects, drivers, vehicles, concreteGrades } from "../schema/catalog";
import { cementStockMovements } from "../schema/cement";
import { documentCounters } from "../schema/settings";
import { createId, updatedAt } from "./helpers";
import { normalizeArabicSearchText } from "@ready-mix/domain";

export interface LegacyImportSummary {
  createdCustomers: number;
  createdProjects: number;
  createdDrivers: number;
  createdVehicles: number;
  createdGrades: number;
}

function cleanText(value: unknown, fallback = ""): string {
  const text = value === null || value === undefined ? "" : String(value).trim();
  return text || fallback;
}

export class ImportRepository {
  constructor(private readonly db: AppDatabase) {}

  public async createBatch(batch: NewImportBatch): Promise<string> {
    const id = createId();
    await this.db.insert(importBatches).values({ ...batch, id }).run();
    return id;
  }

  public async updateBatch(id: string, updates: Partial<NewImportBatch>): Promise<void> {
    await this.db.update(importBatches).set({ ...updates, updatedAt: updatedAt() }).where(eq(importBatches.id, id)).run();
  }

  public async addError(error: NewImportError): Promise<void> {
    await this.db.insert(importErrors).values({ ...error, id: createId() }).run();
  }

  public async getBatch(id: string) {
    return this.db.select().from(importBatches).where(eq(importBatches.id, id)).get();
  }

  public async listBatches() {
    return this.db.select().from(importBatches).orderBy(desc(importBatches.startedAt)).all();
  }

  public async getErrors(batchId: string) {
    return this.db.select().from(importErrors).where(eq(importErrors.importBatchId, batchId)).all();
  }

  // Transactional import execution
  public async executeImport(
    batchId: string,
    data: {
      customers: any[];
      projects: any[];
      drivers: any[];
      vehicles: any[];
      grades: any[];
      orders: any[];
      tickets: any[];
      movements: any[];
    },
    options?: { cementStockMode?: "OPERATIONAL_ONLY" | "REBUILD_STOCK"; preserveLegacyNumbers?: boolean }
  ): Promise<LegacyImportSummary> {
    const affectsBalance = options?.cementStockMode === "REBUILD_STOCK";
    const now = new Date().toISOString();
    const summary: LegacyImportSummary = {
      createdCustomers: 0,
      createdProjects: 0,
      createdDrivers: 0,
      createdVehicles: 0,
      createdGrades: 0
    };

    this.db.transaction((tx) => {
      // Maps to track Frontend ID -> Actual DB ID
      const idMap = new Map<string, string>();

      // 1. Process Customers
      for (const c of data.customers) {
        const name = cleanText(c.name, "زبون غير معروف");
        const normalizedName = normalizeArabicSearchText(name);
        const existing = tx
          .select()
          .from(customers)
          .where(or(eq(customers.name, name), eq(customers.searchName, normalizedName)))
          .get();
        if (existing) {
          idMap.set(c.id, existing.id);
          if (!existing.searchName) {
            tx.update(customers).set({ searchName: normalizedName, updatedAt: now }).where(eq(customers.id, existing.id)).run();
          }
        } else {
          const id = c.id || createId();
          tx.insert(customers).values({
            id,
            name,
            phone: cleanText(c.phone),
            address: cleanText(c.address),
            taxNumber: cleanText(c.taxNumber),
            status: "ACTIVE",
            createdAt: c.createdAt || now,
            updatedAt: c.updatedAt || now,
            legacySource: c.legacySource || "IMPORT",
            importedAt: now,
            searchName: normalizedName
          }).run();
          idMap.set(c.id, id);
          summary.createdCustomers++;
        }
      }

      // 2. Process Projects
      for (const p of data.projects) {
        const customerId = idMap.get(p.customerId) || p.customerId;
        const name = cleanText(p.name, "مشروع عام");
        const normalizedName = normalizeArabicSearchText(name);
        const existing = tx
          .select()
          .from(projects)
          .where(and(eq(projects.customerId, customerId), or(eq(projects.name, name), eq(projects.searchName, normalizedName))))
          .get();
        if (existing) {
          idMap.set(p.id, existing.id);
          if (!existing.searchName) {
            tx.update(projects).set({ searchName: normalizedName, updatedAt: now }).where(eq(projects.id, existing.id)).run();
          }
        } else {
          const id = p.id || createId();
          tx.insert(projects).values({
            id,
            customerId,
            name,
            area: cleanText(p.area),
            address: cleanText(p.address),
            status: "ACTIVE",
            createdAt: p.createdAt || now,
            updatedAt: p.updatedAt || now,
            legacySource: p.legacySource || "IMPORT",
            importedAt: now,
            searchName: normalizedName
          }).run();
          idMap.set(p.id, id);
          summary.createdProjects++;
        }
      }

      // 3. Process Drivers (created automatically from imported ticket rows)
      for (const d of data.drivers ?? []) {
        const name = cleanText(d?.name);
        if (!name) {
          continue;
        }
        const normalizedName = normalizeArabicSearchText(name);
        const existing = tx
          .select()
          .from(drivers)
          .where(or(eq(drivers.name, name), eq(drivers.searchName, normalizedName)))
          .get();
        if (existing) {
          idMap.set(d.id, existing.id);
          if (!existing.searchName) {
            tx.update(drivers).set({ searchName: normalizedName, updatedAt: now }).where(eq(drivers.id, existing.id)).run();
          }
        } else {
          const id = d.id || createId();
          tx.insert(drivers).values({
            id,
            name,
            phone: cleanText(d.phone),
            licenseNo: cleanText(d.licenseNo),
            status: "ACTIVE",
            createdAt: d.createdAt || now,
            updatedAt: d.updatedAt || now,
            legacySource: d.legacySource || "IMPORT",
            importedAt: now,
            searchName: normalizedName
          }).run();
          idMap.set(d.id || id, id);
          summary.createdDrivers++;
        }
      }

      // 4. Process Vehicles (created automatically from imported ticket rows)
      for (const v of data.vehicles ?? []) {
        const vehicleNo = cleanText(v?.vehicleNo, cleanText(v?.plateNo));
        if (!vehicleNo) {
          continue;
        }
        const plateNo = cleanText(v.plateNo, vehicleNo);
        const modelName = cleanText(v.modelName);
        const existing = tx
          .select()
          .from(vehicles)
          .where(or(eq(vehicles.vehicleNo, vehicleNo), eq(vehicles.plateNo, plateNo)))
          .get();
        if (existing) {
          idMap.set(v.id, existing.id);
          if (!existing.searchVehicleNo) {
            tx.update(vehicles)
              .set({
                searchVehicleNo: normalizeArabicSearchText(existing.vehicleNo),
                searchPlateNo: normalizeArabicSearchText(existing.plateNo),
                searchModelName: normalizeArabicSearchText(existing.modelName),
                updatedAt: now
              })
              .where(eq(vehicles.id, existing.id))
              .run();
          }
        } else {
          const id = v.id || createId();
          tx.insert(vehicles).values({
            id,
            vehicleNo,
            plateNo,
            modelName,
            type: cleanText(v.type),
            ownership: v.ownership === "rented" ? "rented" : "owned",
            rentalOwnerName: cleanText(v.rentalOwnerName),
            status: "ACTIVE",
            createdAt: v.createdAt || now,
            updatedAt: v.updatedAt || now,
            legacySource: v.legacySource || "IMPORT",
            importedAt: now,
            searchVehicleNo: normalizeArabicSearchText(vehicleNo),
            searchPlateNo: normalizeArabicSearchText(plateNo),
            searchModelName: normalizeArabicSearchText(modelName)
          }).run();
          idMap.set(v.id || id, id);
          summary.createdVehicles++;
        }
      }

      // 5. Process Grades (created automatically from the imported ayar column)
      for (const g of data.grades ?? []) {
        const name = cleanText(g?.name);
        if (!name) {
          continue;
        }
        const normalizedName = normalizeArabicSearchText(name);
        const existing = tx
          .select()
          .from(concreteGrades)
          .where(or(eq(concreteGrades.name, name), eq(concreteGrades.searchName, normalizedName)))
          .get();
        if (existing) {
          idMap.set(g.id, existing.id);
          if (!existing.searchName) {
            tx.update(concreteGrades).set({ searchName: normalizedName, updatedAt: now }).where(eq(concreteGrades.id, existing.id)).run();
          }
        } else {
          const id = g.id || createId();
          const cementKg = Number(g.cementKgPerM3);
          tx.insert(concreteGrades).values({
            id,
            name,
            cementKgPerM3: Number.isFinite(cementKg) && cementKg > 0 ? Math.round(cementKg) : 350,
            status: "ACTIVE",
            createdAt: g.createdAt || now,
            updatedAt: g.updatedAt || now,
            legacySource: g.legacySource || "IMPORT",
            importedAt: now,
            searchName: normalizedName
          }).run();
          idMap.set(g.id || id, id);
          summary.createdGrades++;
        }
      }

      // 6. Process Orders
      for (const o of data.orders) {
        // Try finding by legacy ID first
        let existing = tx
          .select()
          .from(orders)
          .where(and(eq(orders.legacySource, o.legacySource), eq(orders.legacyOrderId, o.legacyOrderId)))
          .get();

        // If not found, check by order number (unique constraint)
        if (!existing && o.orderNo) {
          existing = tx.select().from(orders).where(eq(orders.orderNo, o.orderNo)).get();
        }

        if (existing) {
          idMap.set(o.id, existing.id);
        } else {
          const remapped = {
            ...o,
            customerId: idMap.get(o.customerId) || o.customerId,
            projectId: idMap.get(o.projectId) || o.projectId,
            concreteGradeId: idMap.get(o.concreteGradeId) || o.concreteGradeId
          };
          tx.insert(orders).values(remapped).onConflictDoNothing().run();
          idMap.set(o.id, o.id);

          // Generate cement stock movement for this order
          const dbGrade = tx.select().from(concreteGrades).where(eq(concreteGrades.id, remapped.concreteGradeId)).get();
          const cementKgPerM3 = dbGrade ? dbGrade.cementKgPerM3 : 350;

          // Find tickets associated with this specific order
          const orderTickets = data.tickets.filter(t => t.orderId === o.id);
          const totalDelivered = orderTickets.reduce((sum, t) => sum + (parseFloat(t.deliveredQuantityM3) || 0), 0);
          const quantityKg = totalDelivered * cementKgPerM3;

          if (quantityKg > 0) {
            tx.insert(cementStockMovements).values({
              id: createId(),
              occurredAt: remapped.orderDate,
              direction: "OUT",
              movementType: "ORDER_POSTING",
              quantityKg: quantityKg,
              orderId: remapped.id,
              notes: "ترحيل تلقائي عند استيراد البيانات التاريخية",
              affectsBalance: affectsBalance,
              legacySource: "IMPORT",
              importBatchId: batchId,
              createdBy: remapped.createdBy || null,
              createdAt: new Date().toISOString()
            }).run();
          }
        }
      }

      // 7. Process Tickets
      for (const t of data.tickets) {
        const remapped = {
          ...t,
          orderId: idMap.get(t.orderId) || t.orderId,
          vehicleId: idMap.get(t.vehicleId) || t.vehicleId,
          driverId: idMap.get(t.driverId) || t.driverId
        };
        tx.insert(deliveryTickets).values(remapped).onConflictDoNothing().run();
      }

      // 8. Process Movements (if any additional provided from frontend)
      for (const m of data.movements) {
        tx.insert(cementStockMovements).values(m).run();
      }

      // 9. Auto-initialize document counters to Max Imported Number + 1
      const maxOrderRow = tx.select({ val: sql<number>`MAX(${orders.orderNo})` }).from(orders).get();
      const maxTicketRow = tx.select({ val: sql<number>`MAX(${deliveryTickets.ticketNo})` }).from(deliveryTickets).get();

      const maxOrderNo = maxOrderRow?.val || 0;
      const maxTicketNo = maxTicketRow?.val || 0;

      if (maxOrderNo > 0) {
        tx.update(documentCounters)
          .set({ nextValue: maxOrderNo + 1, updatedAt: updatedAt() })
          .where(eq(documentCounters.counterKey, "ORDER"))
          .run();
      }
      if (maxTicketNo > 0) {
        tx.update(documentCounters)
          .set({ nextValue: maxTicketNo + 1, updatedAt: updatedAt() })
          .where(eq(documentCounters.counterKey, "TICKET"))
          .run();
      }

      // Update batch status
      tx.update(importBatches)
        .set({
          status: "COMPLETED",
          completedAt: new Date().toISOString(),
          updatedAt: updatedAt()
        })
        .where(eq(importBatches.id, batchId))
        .run();
    });

    return summary;
  }
}
