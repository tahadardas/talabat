import type Database from "better-sqlite3";
import { eq } from "drizzle-orm";
import type { AppDatabase } from "../database";
import type { CreateLeasedOutTicketInput } from "@ready-mix/domain";
import { leasedOutTickets, type LeasedOutTicket } from "../schema";
import { createId, timestamps } from "./helpers";
import { SettingsRepository } from "./settingsRepository";

export interface LeasedOutTicketDetailsRow {
  id: string;
  ticketNo: number;
  ticketDate: string;
  vehicleId: string;
  vehicleNo: string;
  plateNo: string;
  vehicleType: string;
  customerName: string;
  deliveredQuantityM3: number;
  fuelConsumedLiters: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export class LeasedOutRepository {
  public constructor(
    private readonly db: AppDatabase,
    private readonly sqlite: Database.Database
  ) {}

  public listLeasedOutTickets(filters: {
    fromDate?: string;
    toDate?: string;
    vehicleId?: string;
    customerName?: string;
  } = {}): LeasedOutTicketDetailsRow[] {
    const conditions: string[] = [];
    const params: (string | number)[] = [];

    if (filters.fromDate) {
      conditions.push("lt.ticket_date >= ?");
      params.push(filters.fromDate);
    }
    if (filters.toDate) {
      conditions.push("lt.ticket_date <= ?");
      params.push(filters.toDate);
    }
    if (filters.vehicleId) {
      conditions.push("lt.vehicle_id = ?");
      params.push(filters.vehicleId);
    }
    if (filters.customerName) {
      conditions.push("lt.customer_name LIKE ?");
      params.push(`%${filters.customerName}%`);
    }

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const sqlQuery = `
      SELECT
        lt.id,
        lt.ticket_no AS ticketNo,
        lt.ticket_date AS ticketDate,
        lt.vehicle_id AS vehicleId,
        v.vehicle_no AS vehicleNo,
        v.plate_no AS plateNo,
        v.type AS vehicleType,
        lt.customer_name AS customerName,
        lt.delivered_quantity_m3 AS deliveredQuantityM3,
        lt.fuel_consumed_liters AS fuelConsumedLiters,
        lt.notes,
        lt.created_at AS createdAt,
        lt.updated_at AS updatedAt
      FROM leased_out_tickets lt
      INNER JOIN vehicles v ON v.id = lt.vehicle_id
      ${whereSql}
      ORDER BY lt.ticket_date DESC, lt.ticket_no DESC
    `;

    return this.sqlite.prepare(sqlQuery).all(...params) as LeasedOutTicketDetailsRow[];
  }

  public createLeasedOutTicket(
    input: CreateLeasedOutTicketInput,
    actorUserId: string
  ): LeasedOutTicket {
    const settingsRepo = new SettingsRepository(this.db);
    const ticketNo = settingsRepo.allocateCounter("LEASED_OUT_TICKET");

    const row: LeasedOutTicket = {
      id: createId(),
      ticketNo,
      ticketDate: input.ticketDate,
      vehicleId: input.vehicleId,
      customerName: input.customerName,
      deliveredQuantityM3: input.deliveredQuantityM3,
      fuelConsumedLiters: input.fuelConsumedLiters,
      notes: input.notes,
      createdBy: actorUserId,
      ...timestamps()
    };

    this.db.insert(leasedOutTickets).values(row).run();
    return row;
  }

  public getLeasedOutTicket(id: string): LeasedOutTicket | undefined {
    return this.db.select().from(leasedOutTickets).where(eq(leasedOutTickets.id, id)).get();
  }

  public deleteLeasedOutTicket(id: string): boolean {
    this.db.delete(leasedOutTickets).where(eq(leasedOutTickets.id, id)).run();
    return true;
  }
}
