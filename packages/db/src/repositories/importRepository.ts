import { eq, and, desc, sql } from "drizzle-orm";
import { AppDatabase } from "../database";
import { importBatches, importErrors, NewImportBatch, NewImportError } from "../schema/import";
import { orders, deliveryTickets } from "../schema/operations";
import { customers, projects, drivers, vehicles, concreteGrades } from "../schema/catalog";
import { cementStockMovements } from "../schema/cement";
import { documentCounters } from "../schema/settings";
import { createId, timestamps, updatedAt } from "./helpers";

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
  ): Promise<void> {
    const affectsBalance = options?.cementStockMode === "REBUILD_STOCK";

    this.db.transaction((tx) => {
      // Maps to track Frontend ID -> Actual DB ID
      const idMap = new Map<string, string>();

      // 1. Process Customers
      for (const c of data.customers) {
        const existing = tx.select().from(customers).where(eq(customers.name, c.name)).get();
        if (existing) {
          idMap.set(c.id, existing.id);
        } else {
          tx.insert(customers).values(c).run();
          idMap.set(c.id, c.id);
        }
      }

      // 2. Process Projects
      for (const p of data.projects) {
        const customerId = idMap.get(p.customerId) || p.customerId;
        const existing = tx
          .select()
          .from(projects)
          .where(and(eq(projects.customerId, customerId), eq(projects.name, p.name)))
          .get();
        if (existing) {
          idMap.set(p.id, existing.id);
        } else {
          tx.insert(projects).values({ ...p, customerId }).run();
          idMap.set(p.id, p.id);
        }
      }

      // 3. Process Drivers
      for (const d of data.drivers) {
        const existing = tx.select().from(drivers).where(eq(drivers.name, d.name)).get();
        if (existing) {
          idMap.set(d.id, existing.id);
        } else {
          tx.insert(drivers).values(d).run();
          idMap.set(d.id, d.id);
        }
      }

      // 4. Process Vehicles
      for (const v of data.vehicles) {
        const existing = tx.select().from(vehicles).where(eq(vehicles.vehicleNo, v.vehicleNo)).get();
        if (existing) {
          idMap.set(v.id, existing.id);
        } else {
          tx.insert(vehicles).values(v).run();
          idMap.set(v.id, v.id);
        }
      }

      // 5. Process Grades
      for (const g of data.grades) {
        const existing = tx.select().from(concreteGrades).where(eq(concreteGrades.name, g.name)).get();
        if (existing) {
          idMap.set(g.id, existing.id);
        } else {
          tx.insert(concreteGrades).values(g).run();
          idMap.set(g.id, g.id);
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
  }
}
