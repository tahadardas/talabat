import type Database from "better-sqlite3";
import type { DeliveryTicketForRules, LeasedOutTicketForRules, OilChangeRecordForRules, VehicleForOilReport } from "@ready-mix/domain";
import type { AppDatabase } from "../database";
import { vehicleOilChanges, type VehicleOilChange } from "../schema";
import { createId, timestamps } from "./helpers";

export interface OilChangeInput {
  vehicleId: string;
  changedAt: string;
  odometerKm: number;
  notes: string;
}

export class MaintenanceRepository {
  public constructor(
    private readonly db: AppDatabase,
    private readonly sqlite: Database.Database
  ) {}

  public listOilChanges(): VehicleOilChange[] {
    return this.db.select().from(vehicleOilChanges).all();
  }

  public createOilChange(input: OilChangeInput, actorUserId: string): VehicleOilChange {
    const row: VehicleOilChange = {
      id: createId(),
      vehicleId: input.vehicleId,
      changedAt: input.changedAt,
      odometerKm: input.odometerKm,
      notes: input.notes,
      createdBy: actorUserId,
      ...timestamps()
    };
    this.db.insert(vehicleOilChanges).values(row).run();
    return row;
  }

  public vehiclesForReport(): VehicleForOilReport[] {
    return this.sqlite
      .prepare(
        `
        SELECT id, vehicle_no AS vehicleNo, plate_no AS plateNo, type, pump_type_id AS pumpTypeId
        FROM vehicles
        WHERE status = 'ACTIVE'
          AND ownership = 'owned'
        ORDER BY vehicle_no ASC
      `
      )
      .all() as VehicleForOilReport[];
  }

  public oilChangesForRules(): OilChangeRecordForRules[] {
    return this.sqlite
      .prepare(
        `
        SELECT vehicle_id AS vehicleId, changed_at AS changedAt
        FROM vehicle_oil_changes
      `
      )
      .all() as OilChangeRecordForRules[];
  }

  public ticketsForOilReport(): DeliveryTicketForRules[] {
    return this.sqlite
      .prepare(
        `
        SELECT
          t.id,
          t.order_id AS orderId,
          t.delivered_quantity_m3 AS deliveredQuantityM3,
          t.ticket_distance_snapshot_km AS ticketDistanceSnapshotKm,
          t.status,
          t.print_status AS printStatus,
          t.print_count AS printCount,
          t.vehicle_id AS vehicleId,
          t.ticket_date AS ticketDate,
          t.created_at AS createdAt,
          o.pump_type_id AS pumpTypeId,
          o.pump_ownership AS pumpOwnership
        FROM delivery_tickets t
        LEFT JOIN orders o ON t.order_id = o.id
        WHERE t.vehicle_ownership = 'owned' AND t.status = 'ACTIVE'
      `
      )
      .all() as DeliveryTicketForRules[];
  }

  public leasedOutTicketsForOilReport(): LeasedOutTicketForRules[] {
    return this.sqlite
      .prepare(
        `
        SELECT
          id,
          vehicle_id AS vehicleId,
          ticket_date AS ticketDate,
          delivered_quantity_m3 AS deliveredQuantityM3
        FROM leased_out_tickets
      `
      )
      .all() as LeasedOutTicketForRules[];
  }
}
