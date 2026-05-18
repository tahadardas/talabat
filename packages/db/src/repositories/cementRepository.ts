import type Database from "better-sqlite3";
import { eq } from "drizzle-orm";
import type { CementDirection, CementMovementType } from "@ready-mix/domain";
import type { AppDatabase } from "../database";
import {
  cementPurchases,
  cementStockMovements,
  type CementPurchase,
  type CementStockMovement
} from "../schema";
import { createId, timestamps } from "./helpers";

export interface CementPurchaseInput {
  supplierName: string;
  purchaseDate: string;
  quantityKg: number;
  unitPrice: number;
  notes: string;
}

export interface CementAdjustmentInput {
  direction: CementDirection;
  quantityKg: number;
  notes: string;
}

export class CementRepository {
  public constructor(
    private readonly db: AppDatabase,
    private readonly sqlite: Database.Database
  ) {}

  public listMovements(): CementStockMovement[] {
    return this.db.select().from(cementStockMovements).all();
  }

  public createMovement(input: {
    occurredAt: string;
    direction: CementDirection;
    movementType: CementMovementType;
    quantityKg: number;
    orderId?: string | null;
    purchaseId?: string | null;
    notes: string;
    createdBy: string | null;
    affectsBalance?: boolean;
  }): CementStockMovement {
    const row: CementStockMovement = {
      id: createId(),
      occurredAt: input.occurredAt,
      direction: input.direction,
      movementType: input.movementType,
      quantityKg: input.quantityKg,
      orderId: input.orderId ?? null,
      purchaseId: input.purchaseId ?? null,
      notes: input.notes,
      createdBy: input.createdBy,
      createdAt: new Date().toISOString(),
      affectsBalance: input.affectsBalance ?? true,
      legacySource: null,
      importBatchId: null
    };
    this.db.insert(cementStockMovements).values(row).run();
    return row;
  }

  public createPurchase(input: CementPurchaseInput, actorUserId: string): { purchase: CementPurchase; movement: CementStockMovement } {
    const stamp = timestamps();
    const purchase: CementPurchase = {
      id: createId(),
      supplierName: input.supplierName,
      purchaseDate: input.purchaseDate,
      quantityKg: input.quantityKg,
      unitPrice: input.unitPrice,
      notes: input.notes,
      createdBy: actorUserId,
      ...stamp
    };
    this.db.insert(cementPurchases).values(purchase).run();
    const movement = this.createMovement({
      occurredAt: input.purchaseDate,
      direction: "IN",
      movementType: "PURCHASE",
      quantityKg: input.quantityKg,
      purchaseId: purchase.id,
      notes: input.notes,
      createdBy: actorUserId
    });
    return { purchase, movement };
  }

  public createAdjustment(input: CementAdjustmentInput, actorUserId: string): CementStockMovement {
    return this.createMovement({
      occurredAt: new Date().toISOString().slice(0, 10),
      direction: input.direction,
      movementType: "ADJUSTMENT",
      quantityKg: input.quantityKg,
      notes: input.notes,
      createdBy: actorUserId
    });
  }

  public balanceKg(): number {
    const row = this.sqlite
      .prepare(
        `
        SELECT COALESCE(SUM(CASE WHEN direction = 'IN' THEN quantity_kg ELSE -quantity_kg END), 0) AS balance
        FROM cement_stock_movements
        WHERE affects_balance = 1
      `
      )
      .get() as { balance: number };
    return row.balance;
  }

  public originalOrderPostingConsumption(orderId: string): number {
    const row = this.sqlite
      .prepare(
        `
        SELECT COALESCE(SUM(
          CASE
            WHEN movement_type = 'ORDER_POSTING' AND direction = 'OUT' THEN quantity_kg
            WHEN movement_type = 'ORDER_UNPOSTING' AND direction = 'IN' THEN -quantity_kg
            ELSE 0
          END
        ), 0) AS quantityKg
        FROM cement_stock_movements
        WHERE order_id = ?
      `
      )
      .get(orderId) as { quantityKg: number };
    return row.quantityKg;
  }

  public listPurchases(): CementPurchase[] {
    return this.db.select().from(cementPurchases).all();
  }

  public getPurchase(id: string): CementPurchase | undefined {
    return this.db.select().from(cementPurchases).where(eq(cementPurchases.id, id)).get();
  }

  public updatePurchase(id: string, input: Partial<CementPurchaseInput>): CementPurchase {
    this.db
      .update(cementPurchases)
      .set({ ...input, updatedAt: new Date().toISOString() })
      .where(eq(cementPurchases.id, id))
      .run();

    // If quantity changed, update the associated stock movement too
    if (input.quantityKg !== undefined) {
      this.sqlite
        .prepare(`UPDATE cement_stock_movements SET quantity_kg = ? WHERE purchase_id = ? AND movement_type = 'PURCHASE'`)
        .run(input.quantityKg, id);
    }
    // If purchase date changed, update the associated stock movement date too
    if (input.purchaseDate !== undefined) {
      this.sqlite
        .prepare(`UPDATE cement_stock_movements SET occurred_at = ? WHERE purchase_id = ? AND movement_type = 'PURCHASE'`)
        .run(input.purchaseDate, id);
    }

    const updated = this.getPurchase(id);
    if (!updated) {
      throw new Error("Cement purchase not found.");
    }
    return updated;
  }

  public getMovement(id: string): CementStockMovement | undefined {
    return this.db.select().from(cementStockMovements).where(eq(cementStockMovements.id, id)).get();
  }
}
