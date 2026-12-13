import type Database from "better-sqlite3";
import type {
  CreateFleetMaintenanceInput,
  CreateFleetPartInput,
  CreateOdometerReadingInput,
  FleetAlertCandidate,
  FleetAttachmentInput,
  FleetAttachmentMeta,
  FleetCostReport,
  FleetCostReportFilters,
  FleetCostPeriodSummary,
  FleetCostVehicleSummary,
  FleetFuelEntryForReport,
  FleetFuelEntryInput,
  FleetFuelReportFilters,
  FleetLatestOdometer,
  FleetOdometerReading,
  FleetSettings,
  FleetSettingsInput,
  FleetVehicleOverview,
  FleetVehicleRef,
  RemoveFleetPartInput,
  UpdateFleetMaintenanceInput,
  UpdateFleetPartInput,
  VoidFleetRecordInput,
  VoidOdometerReadingInput
} from "@ready-mix/domain";
import type { AppDatabase } from "../database";
import {
  vehicleAssetParts,
  vehicleDailyFuelEntries,
  vehicleFleetAttachments,
  vehicleMaintenanceRecords,
  vehicleOdometerReadings,
  type VehicleAssetPart,
  type VehicleDailyFuelEntry,
  type VehicleMaintenanceRecord
} from "../schema";
import { createId, timestamps } from "./helpers";

export interface FleetAssetPartRow extends VehicleAssetPart {
  vehicleNo: string;
  plateNo: string;
  vehicleType: string;
  attachmentCount: number;
}

export interface FleetMaintenanceRow extends VehicleMaintenanceRecord {
  vehicleNo: string;
  plateNo: string;
  vehicleType: string;
  partsCost: number;
  partsCount: number;
  attachmentCount: number;
}

export interface FleetFuelLedgerRow {
  vehicleId: string;
  vehicleNo: string;
  plateNo: string;
  vehicleType: string;
  entryId: string | null;
  fuelDate: string;
  tripCount: number;
  ticketDistanceKm: number;
  manualDistanceKm: number;
  distanceKm: number;
  litersFilled: number;
  unitPrice: number;
  totalCost: number;
  status: string;
  station: string;
  supplierName: string;
  invoiceNo: string;
  fuelType: string;
  fueledByName: string;
  notes: string;
  version: number | null;
}

interface CostRow {
  vehicleId: string;
  date: string;
  cost: number;
}

const MAX_ATTACHMENT_BYTES = 1_572_864;

export class FleetAssetsRepository {
  public constructor(
    private readonly db: AppDatabase,
    private readonly sqlite: Database.Database
  ) {}

  public listOwnedVehicles(vehicleType = ""): FleetVehicleRef[] {
    return this.sqlite
      .prepare(
        `
          SELECT id, vehicle_no AS vehicleNo, plate_no AS plateNo, type
          FROM vehicles
          WHERE status = 'ACTIVE'
            AND ownership = 'owned'
            AND (? = '' OR type = ?)
          ORDER BY CAST(vehicle_no AS INTEGER), vehicle_no
        `
      )
      .all(vehicleType, vehicleType) as FleetVehicleRef[];
  }

  public listOwnedVehiclesForReport(vehicleType = ""): FleetVehicleRef[] {
    return this.sqlite
      .prepare(
        `
          SELECT id, vehicle_no AS vehicleNo, plate_no AS plateNo, type
          FROM vehicles
          WHERE ownership = 'owned'
            AND (? = '' OR type = ?)
          ORDER BY CAST(vehicle_no AS INTEGER), vehicle_no
        `
      )
      .all(vehicleType, vehicleType) as FleetVehicleRef[];
  }

  public hasFleetHistory(vehicleId: string): boolean {
    const row = this.sqlite
      .prepare(
        `
          SELECT EXISTS (
            SELECT 1 FROM vehicle_asset_parts WHERE vehicle_id = ?
            UNION ALL
            SELECT 1 FROM vehicle_maintenance_records WHERE vehicle_id = ?
            UNION ALL
            SELECT 1 FROM vehicle_daily_fuel_entries WHERE vehicle_id = ?
            UNION ALL
            SELECT 1 FROM vehicle_odometer_readings WHERE vehicle_id = ?
          ) AS hasHistory
        `
      )
      .get(vehicleId, vehicleId, vehicleId, vehicleId) as { hasHistory: number };
    return row.hasHistory === 1;
  }

  // -------------------------------------------------------------------------
  // Parts
  // -------------------------------------------------------------------------

  public listParts(vehicleId = "", status = "", search = ""): FleetAssetPartRow[] {
    const needle = `%${search.trim()}%`;
    return this.sqlite
      .prepare(
        `
          SELECT
            p.id,
            p.vehicle_id AS vehicleId,
            p.maintenance_record_id AS maintenanceRecordId,
            p.part_name AS partName,
            p.category,
            p.part_number AS partNumber,
            p.serial_number AS serialNumber,
            p.manufacturer,
            p.installed_at AS installedAt,
            p.installed_odometer_km AS installedOdometerKm,
            p.cost,
            p.supplier,
            p.warranty_until AS warrantyUntil,
            p.status,
            p.removed_at AS removedAt,
            p.removed_odometer_km AS removedOdometerKm,
            p.removal_reason AS removalReason,
            p.notes,
            p.created_by AS createdBy,
            p.updated_by AS updatedBy,
            p.created_at AS createdAt,
            p.updated_at AS updatedAt,
            p.voided_at AS voidedAt,
            p.voided_by AS voidedBy,
            p.void_reason AS voidReason,
            v.vehicle_no AS vehicleNo,
            v.plate_no AS plateNo,
            v.type AS vehicleType,
            (SELECT COUNT(*) FROM vehicle_fleet_attachments a WHERE a.entity_type = 'PART' AND a.entity_id = p.id) AS attachmentCount
          FROM vehicle_asset_parts p
          JOIN vehicles v ON v.id = p.vehicle_id
          WHERE (? = '' OR p.vehicle_id = ?)
            AND (? = 'ALL' OR (? = '' AND p.status <> 'VOIDED') OR p.status = ?)
            AND (
              ? = ''
              OR p.part_name LIKE ?
              OR p.part_number LIKE ?
              OR p.serial_number LIKE ?
              OR p.manufacturer LIKE ?
              OR p.supplier LIKE ?
              OR v.vehicle_no LIKE ?
              OR v.plate_no LIKE ?
            )
          ORDER BY CASE p.status WHEN 'INSTALLED' THEN 0 WHEN 'REMOVED' THEN 1 ELSE 2 END, p.installed_at DESC, p.created_at DESC
        `
      )
      .all(
        vehicleId,
        vehicleId,
        status,
        status,
        status,
        search.trim(),
        needle,
        needle,
        needle,
        needle,
        needle,
        needle,
        needle
      ) as FleetAssetPartRow[];
  }

  public createPart(input: CreateFleetPartInput, actorUserId: string): VehicleAssetPart {
    this.assertOwnedVehicle(input.vehicleId);
    this.assertMaintenanceLink(input.vehicleId, input.maintenanceRecordId ?? null);
    this.assertPartDates(input.installedAt, input.warrantyUntil ?? null, null);
    const row: VehicleAssetPart = {
      id: createId(),
      vehicleId: input.vehicleId,
      maintenanceRecordId: input.maintenanceRecordId ?? null,
      partName: input.partName,
      category: input.category,
      partNumber: input.partNumber,
      serialNumber: input.serialNumber,
      manufacturer: input.manufacturer,
      installedAt: input.installedAt,
      installedOdometerKm: input.installedOdometerKm,
      cost: input.cost,
      supplier: input.supplier,
      warrantyUntil: input.warrantyUntil ?? null,
      status: "INSTALLED",
      removedAt: null,
      removedOdometerKm: null,
      removalReason: "",
      notes: input.notes,
      createdBy: actorUserId,
      updatedBy: actorUserId,
      voidedAt: null,
      voidedBy: null,
      voidReason: "",
      ...timestamps()
    };
    try {
      this.db.insert(vehicleAssetParts).values(row).run();
    } catch (error) {
      throw this.translatePartError(error);
    }
    this.syncOdometer(row.vehicleId, row.installedAt, row.installedOdometerKm, "PART", "PART", row.id, actorUserId, `تركيب قطعة: ${row.partName}`);
    return row;
  }

  public updatePart(partId: string, input: UpdateFleetPartInput, actorUserId: string): VehicleAssetPart {
    const current = this.getPartOrThrow(partId);
    if (current.status === "VOIDED") {
      throw new Error("لا يمكن تعديل قطعة ملغاة.");
    }
    this.assertMaintenanceLink(current.vehicleId, input.maintenanceRecordId ?? null);
    this.assertPartDates(input.installedAt, input.warrantyUntil ?? null, current.status === "REMOVED" ? current.removedAt : null);
    try {
      this.sqlite
        .prepare(
          `
            UPDATE vehicle_asset_parts SET
              maintenance_record_id = ?, part_name = ?, category = ?, part_number = ?, serial_number = ?,
              manufacturer = ?, installed_at = ?, installed_odometer_km = ?, cost = ?, supplier = ?,
              warranty_until = ?, notes = ?, updated_by = ?, updated_at = ?
            WHERE id = ? AND status <> 'VOIDED'
          `
        )
        .run(
          input.maintenanceRecordId ?? null,
          input.partName,
          input.category,
          input.partNumber,
          input.serialNumber,
          input.manufacturer,
          input.installedAt,
          input.installedOdometerKm,
          input.cost,
          input.supplier,
          input.warrantyUntil ?? null,
          input.notes,
          actorUserId,
          new Date().toISOString(),
          partId
        );
    } catch (error) {
      throw this.translatePartError(error);
    }
    this.syncOdometer(current.vehicleId, input.installedAt, input.installedOdometerKm, "PART", "PART", partId, actorUserId, `تركيب قطعة: ${input.partName}`);
    return this.getPartOrThrow(partId);
  }

  public removePart(partId: string, input: RemoveFleetPartInput, actorUserId: string): VehicleAssetPart {
    const current = this.getPartOrThrow(partId);
    if (current.status === "VOIDED") {
      throw new Error("لا يمكن فك قطعة ملغاة.");
    }
    if (current.status !== "INSTALLED") {
      throw new Error("هذه القطعة مفكوكة مسبقاً ولا يمكن فكها مرة أخرى.");
    }
    if (input.removedAt < current.installedAt || input.removedOdometerKm < current.installedOdometerKm) {
      throw new Error("تاريخ أو عداد فك القطعة لا يمكن أن يسبق بيانات تركيبها.");
    }

    this.sqlite
      .prepare(
        `
          UPDATE vehicle_asset_parts
          SET status = 'REMOVED', removed_at = ?, removed_odometer_km = ?, removal_reason = ?, updated_by = ?, updated_at = ?
          WHERE id = ? AND status = 'INSTALLED'
        `
      )
      .run(input.removedAt, input.removedOdometerKm, input.removalReason, actorUserId, new Date().toISOString(), partId);
    return this.getPartOrThrow(partId);
  }

  public voidPart(partId: string, input: VoidFleetRecordInput, actorUserId: string): VehicleAssetPart {
    const current = this.getPartOrThrow(partId);
    if (current.status === "VOIDED") {
      throw new Error("هذه القطعة ملغاة مسبقاً.");
    }
    const now = new Date().toISOString();
    this.sqlite
      .prepare(
        `
          UPDATE vehicle_asset_parts SET
            status = 'VOIDED', removed_at = NULL, removed_odometer_km = NULL, removal_reason = '',
            voided_at = ?, voided_by = ?, void_reason = ?, updated_by = ?, updated_at = ?
          WHERE id = ? AND status <> 'VOIDED'
        `
      )
      .run(now, actorUserId, input.voidReason, actorUserId, now, partId);
    this.clearLinkedOdometer("PART", partId, actorUserId, `إلغاء قطعة: ${input.voidReason}`);
    return this.getPartOrThrow(partId);
  }

  // -------------------------------------------------------------------------
  // Maintenance
  // -------------------------------------------------------------------------

  public listMaintenance(vehicleId = "", fromDate = "", toDate = "", status = "", search = ""): FleetMaintenanceRow[] {
    const needle = `%${search.trim()}%`;
    return this.sqlite
      .prepare(
        `
          SELECT
            m.id,
            m.vehicle_id AS vehicleId,
            m.maintenance_type AS maintenanceType,
            m.title,
            m.performed_at AS performedAt,
            m.odometer_km AS odometerKm,
            m.workshop,
            m.invoice_no AS invoiceNo,
            m.cost,
            m.description,
            m.next_due_date AS nextDueDate,
            m.next_due_odometer_km AS nextDueOdometerKm,
            m.created_by AS createdBy,
            m.updated_by AS updatedBy,
            m.created_at AS createdAt,
            m.updated_at AS updatedAt,
            m.status,
            m.voided_at AS voidedAt,
            m.voided_by AS voidedBy,
            m.void_reason AS voidReason,
            m.legacy_source AS legacySource,
            m.legacy_id AS legacyId,
            v.vehicle_no AS vehicleNo,
            v.plate_no AS plateNo,
            v.type AS vehicleType,
            COALESCE((
              SELECT SUM(p.cost) FROM vehicle_asset_parts p
              WHERE p.maintenance_record_id = m.id AND p.status <> 'VOIDED'
            ), 0) AS partsCost,
            COALESCE((
              SELECT COUNT(*) FROM vehicle_asset_parts p
              WHERE p.maintenance_record_id = m.id AND p.status <> 'VOIDED'
            ), 0) AS partsCount,
            (SELECT COUNT(*) FROM vehicle_fleet_attachments a WHERE a.entity_type = 'MAINTENANCE' AND a.entity_id = m.id) AS attachmentCount
          FROM vehicle_maintenance_records m
          JOIN vehicles v ON v.id = m.vehicle_id
          WHERE (? = '' OR m.vehicle_id = ?)
            AND (? = '' OR m.performed_at >= ?)
            AND (? = '' OR m.performed_at <= ?)
            AND (? = 'ALL' OR (? = '' AND m.status <> 'VOIDED') OR m.status = ?)
            AND (
              ? = ''
              OR m.title LIKE ?
              OR m.workshop LIKE ?
              OR m.invoice_no LIKE ?
              OR m.description LIKE ?
              OR v.vehicle_no LIKE ?
              OR v.plate_no LIKE ?
            )
          ORDER BY m.performed_at DESC, m.created_at DESC
        `
      )
      .all(
        vehicleId,
        vehicleId,
        fromDate,
        fromDate,
        toDate,
        toDate,
        status,
        status,
        status,
        search.trim(),
        needle,
        needle,
        needle,
        needle,
        needle,
        needle
      ) as FleetMaintenanceRow[];
  }

  public createMaintenance(input: CreateFleetMaintenanceInput, actorUserId: string): VehicleMaintenanceRecord {
    this.assertOwnedVehicle(input.vehicleId);
    this.assertMaintenanceDates(input.performedAt, input.nextDueDate ?? null, input.odometerKm, input.nextDueOdometerKm ?? null);
    const row: VehicleMaintenanceRecord = {
      id: createId(),
      vehicleId: input.vehicleId,
      maintenanceType: input.maintenanceType,
      title: input.title,
      performedAt: input.performedAt,
      odometerKm: input.odometerKm,
      workshop: input.workshop,
      invoiceNo: input.invoiceNo,
      cost: input.cost,
      description: input.description,
      nextDueDate: input.nextDueDate ?? null,
      nextDueOdometerKm: input.nextDueOdometerKm ?? null,
      createdBy: actorUserId,
      updatedBy: actorUserId,
      status: "ACTIVE",
      voidedAt: null,
      voidedBy: null,
      voidReason: "",
      legacySource: null,
      legacyId: null,
      ...timestamps()
    };
    this.db.insert(vehicleMaintenanceRecords).values(row).run();
    this.syncOdometer(row.vehicleId, row.performedAt, row.odometerKm, "MAINTENANCE", "MAINTENANCE", row.id, actorUserId, row.title);
    return row;
  }

  public updateMaintenance(recordId: string, input: UpdateFleetMaintenanceInput, actorUserId: string): VehicleMaintenanceRecord {
    const current = this.getMaintenanceOrThrow(recordId);
    if (current.status === "VOIDED") {
      throw new Error("لا يمكن تعديل سجل صيانة ملغى.");
    }
    if (current.legacySource) {
      throw new Error("سجلات غيار الزيت القديمة تُدار من شاشة الصيانة والزيت ولا يمكن تعديلها من هنا.");
    }
    this.assertMaintenanceDates(input.performedAt, input.nextDueDate ?? null, input.odometerKm, input.nextDueOdometerKm ?? null);
    this.sqlite
      .prepare(
        `
          UPDATE vehicle_maintenance_records SET
            maintenance_type = ?, title = ?, performed_at = ?, odometer_km = ?, workshop = ?, invoice_no = ?,
            cost = ?, description = ?, next_due_date = ?, next_due_odometer_km = ?, updated_by = ?, updated_at = ?
          WHERE id = ? AND status = 'ACTIVE'
        `
      )
      .run(
        input.maintenanceType,
        input.title,
        input.performedAt,
        input.odometerKm,
        input.workshop,
        input.invoiceNo,
        input.cost,
        input.description,
        input.nextDueDate ?? null,
        input.nextDueOdometerKm ?? null,
        actorUserId,
        new Date().toISOString(),
        recordId
      );
    this.syncOdometer(current.vehicleId, input.performedAt, input.odometerKm, "MAINTENANCE", "MAINTENANCE", recordId, actorUserId, input.title);
    return this.getMaintenanceOrThrow(recordId);
  }

  public voidMaintenance(recordId: string, input: VoidFleetRecordInput, actorUserId: string): VehicleMaintenanceRecord {
    const current = this.getMaintenanceOrThrow(recordId);
    if (current.status === "VOIDED") {
      throw new Error("سجل الصيانة ملغى مسبقاً.");
    }
    if (current.legacySource) {
      throw new Error("سجلات غيار الزيت القديمة تُدار من شاشة الصيانة والزيت ولا يمكن إلغاؤها من هنا.");
    }
    const now = new Date().toISOString();
    this.sqlite.transaction(() => {
      this.sqlite
        .prepare(
          `
            UPDATE vehicle_maintenance_records SET
              status = 'VOIDED', voided_at = ?, voided_by = ?, void_reason = ?, updated_by = ?, updated_at = ?
            WHERE id = ? AND status = 'ACTIVE'
          `
        )
        .run(now, actorUserId, input.voidReason, actorUserId, now, recordId);
      this.sqlite
        .prepare("UPDATE vehicle_asset_parts SET maintenance_record_id = NULL, updated_by = ?, updated_at = ? WHERE maintenance_record_id = ?")
        .run(actorUserId, now, recordId);
      this.clearLinkedOdometer("MAINTENANCE", recordId, actorUserId, `إلغاء صيانة: ${input.voidReason}`);
    })();
    return this.getMaintenanceOrThrow(recordId);
  }

  // -------------------------------------------------------------------------
  // Fuel
  // -------------------------------------------------------------------------

  public listFuelLedger(fuelDate: string): FleetFuelLedgerRow[] {
    const factor = this.tripDistanceFactor();
    const tripRows = this.sqlite
      .prepare(
        `
          SELECT vehicle_id AS vehicleId, COUNT(*) AS tripCount, COALESCE(SUM(ticket_distance_snapshot_km), 0) AS ticketKm
          FROM delivery_tickets
          WHERE ticket_date = ? AND status = 'ACTIVE'
          GROUP BY vehicle_id
        `
      )
      .all(fuelDate) as Array<{ vehicleId: string; tripCount: number; ticketKm: number }>;
    const trips = new Map(tripRows.map((row) => [row.vehicleId, row]));

    const rows = this.sqlite
      .prepare(
        `
          SELECT
            v.id AS vehicleId,
            v.vehicle_no AS vehicleNo,
            v.plate_no AS plateNo,
            v.type AS vehicleType,
            f.id AS entryId,
            ? AS fuelDate,
            COALESCE(f.distance_km, 0) AS storedDistanceKm,
            COALESCE(f.manual_distance_km, 0) AS manualDistanceKm,
            COALESCE(f.liters_filled, 0) AS litersFilled,
            COALESCE(f.unit_price, 0) AS unitPrice,
            COALESCE(f.total_cost, 0) AS totalCost,
            COALESCE(f.status, '') AS status,
            COALESCE(f.station, '') AS station,
            COALESCE(f.supplier_name, '') AS supplierName,
            COALESCE(f.invoice_no, '') AS invoiceNo,
            COALESCE(f.fuel_type, 'DIESEL') AS fuelType,
            COALESCE(f.fueled_by_name, '') AS fueledByName,
            COALESCE(f.notes, '') AS notes,
            f.version
          FROM vehicles v
          LEFT JOIN vehicle_daily_fuel_entries f ON f.vehicle_id = v.id AND f.fuel_date = ?
          WHERE v.status = 'ACTIVE' AND v.ownership = 'owned'
          ORDER BY CAST(v.vehicle_no AS INTEGER), v.vehicle_no
        `
      )
      .all(fuelDate, fuelDate) as Array<Omit<FleetFuelLedgerRow, "tripCount" | "ticketDistanceKm" | "distanceKm"> & { storedDistanceKm: number }>;

    return rows.map((row) => {
      const trip = trips.get(row.vehicleId);
      const ticketDistanceKm = trip && trip.ticketKm > 0 ? roundDistance(trip.ticketKm * factor) : row.storedDistanceKm;
      return {
        vehicleId: row.vehicleId,
        vehicleNo: row.vehicleNo,
        plateNo: row.plateNo,
        vehicleType: row.vehicleType,
        entryId: row.entryId,
        fuelDate: row.fuelDate,
        tripCount: trip?.tripCount ?? 0,
        ticketDistanceKm,
        manualDistanceKm: row.manualDistanceKm,
        distanceKm: roundDistance(ticketDistanceKm + row.manualDistanceKm),
        litersFilled: row.litersFilled,
        unitPrice: row.unitPrice,
        totalCost: row.totalCost,
        status: row.status,
        station: row.station,
        supplierName: row.supplierName,
        invoiceNo: row.invoiceNo,
        fuelType: row.fuelType,
        fueledByName: row.fueledByName,
        notes: row.notes,
        version: row.version
      };
    });
  }

  public saveFuelLedger(entries: readonly FleetFuelEntryInput[], actorUserId: string): VehicleDailyFuelEntry[] {
    const now = new Date().toISOString();
    const factor = this.tripDistanceFactor();
    const upsert = this.sqlite.prepare(
      `
        INSERT INTO vehicle_daily_fuel_entries (
          id, vehicle_id, fuel_date, distance_km, manual_distance_km, liters_filled, unit_price, total_cost,
          station, supplier_name, invoice_no, fuel_type, fueled_by_name, notes,
          version, status, created_by, updated_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'ACTIVE', ?, ?, ?, ?)
        ON CONFLICT(vehicle_id, fuel_date) DO UPDATE SET
          distance_km = excluded.distance_km,
          manual_distance_km = excluded.manual_distance_km,
          liters_filled = excluded.liters_filled,
          unit_price = excluded.unit_price,
          total_cost = excluded.total_cost,
          station = excluded.station,
          supplier_name = excluded.supplier_name,
          invoice_no = excluded.invoice_no,
          fuel_type = excluded.fuel_type,
          fueled_by_name = excluded.fueled_by_name,
          notes = excluded.notes,
          status = 'ACTIVE',
          voided_at = NULL,
          voided_by = NULL,
          void_reason = '',
          version = vehicle_daily_fuel_entries.version + 1,
          updated_by = excluded.updated_by,
          updated_at = excluded.updated_at
        WHERE vehicle_daily_fuel_entries.version = ?
      `
    );

    const save = this.sqlite.transaction((rows: readonly FleetFuelEntryInput[]) => {
      rows.forEach((entry) => {
        this.assertOwnedVehicle(entry.vehicleId);
        const distanceKm = roundDistance(this.dailyDistanceKm(entry.vehicleId, entry.fuelDate) * factor);
        const totalCost = roundMoney(entry.litersFilled * entry.unitPrice);
        const result = upsert.run(
          createId(),
          entry.vehicleId,
          entry.fuelDate,
          distanceKm,
          entry.manualDistanceKm,
          entry.litersFilled,
          entry.unitPrice,
          totalCost,
          entry.station,
          entry.supplierName,
          entry.invoiceNo,
          entry.fuelType,
          entry.fueledByName,
          entry.notes,
          actorUserId,
          actorUserId,
          now,
          now,
          entry.expectedVersion
        );
        if (result.changes !== 1) {
          throw new Error("تم تعديل سجل هذه السيارة من جهاز آخر. حدّث دفتر المازوت ثم أعد إدخال التغيير.");
        }
      });
    });
    save(entries);

    if (entries.length === 0) {
      return [];
    }
    const keys = new Set(entries.map((entry) => `${entry.vehicleId}:${entry.fuelDate}`));
    return this.db
      .select()
      .from(vehicleDailyFuelEntries)
      .all()
      .filter((entry) => keys.has(`${entry.vehicleId}:${entry.fuelDate}`));
  }

  public voidFuelEntry(entryId: string, input: VoidFleetRecordInput, actorUserId: string): VehicleDailyFuelEntry {
    const current = this.db.select().from(vehicleDailyFuelEntries).all().find((entry) => entry.id === entryId);
    if (!current) {
      throw new Error("سجل المازوت المطلوب غير موجود.");
    }
    if (current.status === "VOIDED") {
      throw new Error("سجل المازوت ملغى مسبقاً.");
    }
    const now = new Date().toISOString();
    this.sqlite
      .prepare(
        `
          UPDATE vehicle_daily_fuel_entries SET
            status = 'VOIDED', voided_at = ?, voided_by = ?, void_reason = ?,
            version = version + 1, updated_by = ?, updated_at = ?
          WHERE id = ? AND status = 'ACTIVE'
        `
      )
      .run(now, actorUserId, input.voidReason, actorUserId, now, entryId);
    return this.db.select().from(vehicleDailyFuelEntries).all().find((entry) => entry.id === entryId)!;
  }

  public fuelEntriesForReport(filters: FleetFuelReportFilters): FleetFuelEntryForReport[] {
    const factor = this.tripDistanceFactor();
    const tripRows = this.sqlite
      .prepare(
        `
          SELECT vehicle_id AS vehicleId, ticket_date AS ticketDate, SUM(ticket_distance_snapshot_km) AS ticketKm
          FROM delivery_tickets
          WHERE ticket_date BETWEEN ? AND ? AND status = 'ACTIVE'
          GROUP BY vehicle_id, ticket_date
        `
      )
      .all(filters.fromDate, filters.toDate) as Array<{ vehicleId: string; ticketDate: string; ticketKm: number }>;
    const trips = new Map(tripRows.map((row) => [`${row.vehicleId}:${row.ticketDate}`, row.ticketKm]));

    const rows = this.sqlite
      .prepare(
        `
          SELECT
            f.vehicle_id AS vehicleId,
            f.fuel_date AS fuelDate,
            f.distance_km AS storedDistanceKm,
            f.manual_distance_km AS manualDistanceKm,
            f.liters_filled AS litersFilled,
            f.total_cost AS totalCost
          FROM vehicle_daily_fuel_entries f
          JOIN vehicles v ON v.id = f.vehicle_id
          WHERE f.fuel_date BETWEEN ? AND ?
            AND f.status = 'ACTIVE'
            AND v.ownership = 'owned'
            AND (? = '' OR v.type = ?)
          ORDER BY f.fuel_date, v.vehicle_no
        `
      )
      .all(filters.fromDate, filters.toDate, filters.vehicleType, filters.vehicleType) as Array<{
      vehicleId: string;
      fuelDate: string;
      storedDistanceKm: number;
      manualDistanceKm: number;
      litersFilled: number;
      totalCost: number;
    }>;

    return rows.map((row) => {
      const liveTicketKm = trips.get(`${row.vehicleId}:${row.fuelDate}`) ?? 0;
      const ticketDistanceKm = liveTicketKm > 0 ? roundDistance(liveTicketKm * factor) : row.storedDistanceKm;
      return {
        vehicleId: row.vehicleId,
        fuelDate: row.fuelDate,
        ticketDistanceKm,
        manualDistanceKm: row.manualDistanceKm,
        distanceKm: roundDistance(ticketDistanceKm + row.manualDistanceKm),
        litersFilled: row.litersFilled,
        totalCost: row.totalCost
      };
    });
  }

  // -------------------------------------------------------------------------
  // Cost report
  // -------------------------------------------------------------------------

  public costReport(filters: FleetCostReportFilters): FleetCostReport {
    const vehicles = this.listOwnedVehiclesForReport(filters.vehicleType);
    const entries = this.fuelEntriesForReport(filters);
    const maintenance = this.sqlite
      .prepare(
        `
          SELECT m.vehicle_id AS vehicleId, m.performed_at AS date, m.cost
          FROM vehicle_maintenance_records m
          JOIN vehicles v ON v.id = m.vehicle_id
          WHERE m.status = 'ACTIVE'
            AND m.performed_at BETWEEN ? AND ?
            AND v.ownership = 'owned'
            AND (? = '' OR v.type = ?)
        `
      )
      .all(filters.fromDate, filters.toDate, filters.vehicleType, filters.vehicleType) as CostRow[];
    const parts = this.sqlite
      .prepare(
        `
          SELECT p.vehicle_id AS vehicleId, p.installed_at AS date, p.cost
          FROM vehicle_asset_parts p
          JOIN vehicles v ON v.id = p.vehicle_id
          WHERE p.status <> 'VOIDED'
            AND p.installed_at BETWEEN ? AND ?
            AND v.ownership = 'owned'
            AND (? = '' OR v.type = ?)
        `
      )
      .all(filters.fromDate, filters.toDate, filters.vehicleType, filters.vehicleType) as CostRow[];

    const fuelByVehicle = new Map<string, FleetFuelEntryForReport[]>();
    entries.forEach((entry) => {
      const bucket = fuelByVehicle.get(entry.vehicleId) ?? [];
      bucket.push(entry);
      fuelByVehicle.set(entry.vehicleId, bucket);
    });
    const maintenanceByVehicle = groupCosts(maintenance);
    const partsByVehicle = groupCosts(parts);

    const byVehicle = vehicles.map((vehicle): FleetCostVehicleSummary => {
      const fuelEntries = fuelByVehicle.get(vehicle.id) ?? [];
      const fuelCost = sum(fuelEntries.map((entry) => entry.totalCost));
      const litersFilled = sum(fuelEntries.map((entry) => entry.litersFilled));
      const covered = fuelEntries.filter((entry) => entry.distanceKm > 0);
      const coveredDistance = sum(covered.map((entry) => entry.distanceKm));
      const coveredLiters = sum(covered.map((entry) => entry.litersFilled));
      const maintenanceRows = maintenanceByVehicle.get(vehicle.id) ?? [];
      const partsRows = partsByVehicle.get(vehicle.id) ?? [];
      const maintenanceCost = sum(maintenanceRows.map((row) => row.cost));
      const partsCost = sum(partsRows.map((row) => row.cost));
      return {
        ...vehicle,
        fuelCost,
        maintenanceCost,
        partsCost,
        totalCost: fuelCost + maintenanceCost + partsCost,
        maintenanceCount: maintenanceRows.length,
        partsCount: partsRows.length,
        fuelEntryCount: fuelEntries.length,
        totalDistanceKm: coveredDistance,
        litersFilled,
        litersPer100Km: coveredDistance > 0 ? (coveredLiters / coveredDistance) * 100 : null,
        costPerKm: coveredDistance > 0 ? (fuelCost / coveredDistance) : null
      };
    });

    const totals = {
      vehicleCount: byVehicle.length,
      fuelCost: sum(byVehicle.map((row) => row.fuelCost)),
      maintenanceCost: sum(byVehicle.map((row) => row.maintenanceCost)),
      partsCost: sum(byVehicle.map((row) => row.partsCost)),
      totalCost: sum(byVehicle.map((row) => row.totalCost)),
      totalDistanceKm: sum(byVehicle.map((row) => row.totalDistanceKm)),
      litersFilled: sum(byVehicle.map((row) => row.litersFilled)),
      litersPer100Km: null as number | null,
      costPerKm: null as number | null
    };
    totals.litersPer100Km = totals.totalDistanceKm > 0 ? (totals.litersFilled / totals.totalDistanceKm) * 100 : null;
    totals.costPerKm = totals.totalDistanceKm > 0 ? totals.fuelCost / totals.totalDistanceKm : null;

    const types = [...new Set(vehicles.map((vehicle) => vehicle.type || "غير محدد"))];
    const byType = types.map((vehicleType) => {
      const rows = byVehicle.filter((row) => (row.type || "غير محدد") === vehicleType);
      const typeDistance = sum(rows.map((row) => row.totalDistanceKm));
      const typeLiters = sum(rows.map((row) => row.litersFilled));
      return {
        vehicleType,
        vehicleCount: rows.length,
        fuelCost: sum(rows.map((row) => row.fuelCost)),
        maintenanceCost: sum(rows.map((row) => row.maintenanceCost)),
        partsCost: sum(rows.map((row) => row.partsCost)),
        totalCost: sum(rows.map((row) => row.totalCost)),
        totalDistanceKm: typeDistance,
        litersFilled: typeLiters,
        litersPer100Km: typeDistance > 0 ? (typeLiters / typeDistance) * 100 : null,
        costPerKm: typeDistance > 0 ? sum(rows.map((row) => row.fuelCost)) / typeDistance : null
      };
    });

    const months = new Map<string, FleetCostPeriodSummary>();
    const monthOf = (date: string) => date.slice(0, 7);
    const ensureMonth = (key: string) => {
      const existing = months.get(key);
      if (existing) {
        return existing;
      }
      const created: FleetCostPeriodSummary = { key, fuelCost: 0, maintenanceCost: 0, partsCost: 0, totalCost: 0 };
      months.set(key, created);
      return created;
    };
    entries.forEach((entry) => {
      const month = ensureMonth(monthOf(entry.fuelDate));
      month.fuelCost += entry.totalCost;
    });
    maintenance.forEach((row) => {
      const month = ensureMonth(monthOf(row.date));
      month.maintenanceCost += row.cost;
    });
    parts.forEach((row) => {
      const month = ensureMonth(monthOf(row.date));
      month.partsCost += row.cost;
    });
    const byMonth = [...months.values()]
      .map((month) => ({ ...month, totalCost: roundMoney(month.fuelCost + month.maintenanceCost + month.partsCost) }))
      .sort((left, right) => left.key.localeCompare(right.key));

    return {
      fromDate: filters.fromDate,
      toDate: filters.toDate,
      totals,
      byVehicle,
      byType,
      byMonth
    };
  }

  // -------------------------------------------------------------------------
  // Alerts
  // -------------------------------------------------------------------------

  public listAlertCandidates(): FleetAlertCandidate[] {
    return this.sqlite
      .prepare(
        `
          SELECT
            'MAINTENANCE' AS recordType,
            m.id AS recordId,
            m.vehicle_id AS vehicleId,
            v.vehicle_no AS vehicleNo,
            v.plate_no AS plateNo,
            v.type AS vehicleType,
            m.title,
            m.next_due_date AS dueDate,
            m.next_due_odometer_km AS dueOdometerKm,
            (
              SELECT MAX(r.odometer_km) FROM vehicle_odometer_readings r
              WHERE r.vehicle_id = v.id AND r.status = 'ACTIVE'
            ) AS latestOdometerKm
          FROM vehicle_maintenance_records m
          JOIN vehicles v ON v.id = m.vehicle_id
          WHERE m.status = 'ACTIVE'
            AND (m.next_due_date IS NOT NULL OR m.next_due_odometer_km IS NOT NULL)
          UNION ALL
          SELECT
            'PART' AS recordType,
            p.id AS recordId,
            p.vehicle_id AS vehicleId,
            v.vehicle_no AS vehicleNo,
            v.plate_no AS plateNo,
            v.type AS vehicleType,
            p.part_name AS title,
            p.warranty_until AS dueDate,
            NULL AS dueOdometerKm,
            (
              SELECT MAX(r.odometer_km) FROM vehicle_odometer_readings r
              WHERE r.vehicle_id = v.id AND r.status = 'ACTIVE'
            ) AS latestOdometerKm
          FROM vehicle_asset_parts p
          JOIN vehicles v ON v.id = p.vehicle_id
          WHERE p.status = 'INSTALLED' AND p.warranty_until IS NOT NULL
        `
      )
      .all() as FleetAlertCandidate[];
  }

  public listVehicleOverviews(): FleetVehicleOverview[] {
    const rows = this.sqlite
      .prepare(
        `
          SELECT
            v.id, v.vehicle_no AS vehicleNo, v.plate_no AS plateNo, v.type,
            (SELECT MAX(r.odometer_km) FROM vehicle_odometer_readings r WHERE r.vehicle_id = v.id AND r.status = 'ACTIVE') AS latestOdometerKm,
            (SELECT r.reading_date FROM vehicle_odometer_readings r WHERE r.vehicle_id = v.id AND r.status = 'ACTIVE' ORDER BY r.odometer_km DESC, r.reading_date DESC LIMIT 1) AS latestReadingDate,
            (SELECT COUNT(*) FROM vehicle_asset_parts p WHERE p.vehicle_id = v.id AND p.status = 'INSTALLED') AS installedParts,
            (SELECT MAX(m.performed_at) FROM vehicle_maintenance_records m WHERE m.vehicle_id = v.id AND m.status = 'ACTIVE') AS lastMaintenanceAt,
            (SELECT MAX(f.fuel_date) FROM vehicle_daily_fuel_entries f WHERE f.vehicle_id = v.id AND f.status = 'ACTIVE') AS lastFuelDate,
            COALESCE((SELECT SUM(f.total_cost) FROM vehicle_daily_fuel_entries f WHERE f.vehicle_id = v.id AND f.status = 'ACTIVE'), 0) AS fuelCost,
            COALESCE((SELECT SUM(m.cost) FROM vehicle_maintenance_records m WHERE m.vehicle_id = v.id AND m.status = 'ACTIVE'), 0) AS maintenanceCost,
            COALESCE((SELECT SUM(p.cost) FROM vehicle_asset_parts p WHERE p.vehicle_id = v.id AND p.status <> 'VOIDED'), 0) AS partsCost
          FROM vehicles v
          WHERE v.ownership = 'owned'
          ORDER BY CAST(v.vehicle_no AS INTEGER), v.vehicle_no
        `
      )
      .all() as Array<FleetVehicleRef & Omit<FleetVehicleOverview, "vehicle" | "activeAlerts">>;

    return rows.map((row) => {
      const { id, vehicleNo, plateNo, type, ...rest } = row;
      return {
        vehicle: { id, vehicleNo, plateNo, type },
        ...rest,
        activeAlerts: 0
      };
    });
  }

  // -------------------------------------------------------------------------
  // Odometer
  // -------------------------------------------------------------------------

  public listOdometerReadings(vehicleId = "", includeVoided = false): FleetOdometerReading[] {
    return this.sqlite
      .prepare(
        `
          SELECT
            r.id,
            r.vehicle_id AS vehicleId,
            v.vehicle_no AS vehicleNo,
            v.plate_no AS plateNo,
            r.reading_date AS readingDate,
            r.odometer_km AS odometerKm,
            r.source,
            r.notes,
            r.status,
            r.created_at AS createdAt
          FROM vehicle_odometer_readings r
          JOIN vehicles v ON v.id = r.vehicle_id
          WHERE (? = '' OR r.vehicle_id = ?)
            AND (? = 1 OR r.status = 'ACTIVE')
          ORDER BY r.reading_date DESC, r.odometer_km DESC, r.created_at DESC
        `
      )
      .all(vehicleId, vehicleId, includeVoided ? 1 : 0) as FleetOdometerReading[];
  }

  public createOdometerReading(input: CreateOdometerReadingInput, actorUserId: string): FleetOdometerReading {
    this.assertOwnedVehicle(input.vehicleId);
    const latest = this.latestOdometerFor(input.vehicleId);
    if (latest.latestOdometerKm !== null && latest.latestReadingDate !== null && input.readingDate >= latest.latestReadingDate && input.odometerKm < latest.latestOdometerKm) {
      throw new Error(
        `قراءة العداد (${input.odometerKm}) أقل من آخر قراءة مسجلة (${latest.latestOdometerKm} في ${latest.latestReadingDate}). تحقق من الرقم أو صحّح السجل السابق أولاً.`
      );
    }
    const id = createId();
    const now = new Date().toISOString();
    this.sqlite
      .prepare(
        `
          INSERT INTO vehicle_odometer_readings (
            id, vehicle_id, reading_date, odometer_km, source, notes, status,
            created_by, updated_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, 'MANUAL', ?, 'ACTIVE', ?, ?, ?, ?)
        `
      )
      .run(id, input.vehicleId, input.readingDate, input.odometerKm, input.notes, actorUserId, actorUserId, now, now);
    return this.listOdometerReadings(input.vehicleId).find((row) => row.id === id)!;
  }

  public voidOdometerReading(readingId: string, input: VoidOdometerReadingInput, actorUserId: string): FleetOdometerReading {
    const row = this.sqlite
      .prepare("SELECT vehicle_id AS vehicleId, source, status FROM vehicle_odometer_readings WHERE id = ?")
      .get(readingId) as { vehicleId: string; source: string; status: string } | undefined;
    if (!row) {
      throw new Error("قراءة العداد المطلوبة غير موجودة.");
    }
    if (row.status === "VOIDED") {
      throw new Error("قراءة العداد ملغاة مسبقاً.");
    }
    if (row.source !== "MANUAL") {
      throw new Error("قراءات العداد المرتبطة بصيانة أو قطعة أو مازوت تُلغى من سجلها الأصلي.");
    }
    const now = new Date().toISOString();
    this.sqlite
      .prepare(
        `
          UPDATE vehicle_odometer_readings SET
            status = 'VOIDED', voided_at = ?, voided_by = ?, void_reason = ?, updated_by = ?, updated_at = ?
          WHERE id = ? AND status = 'ACTIVE'
        `
      )
      .run(now, actorUserId, input.voidReason, actorUserId, now, readingId);
    return this.listOdometerReadings(row.vehicleId, true).find((reading) => reading.id === readingId)!;
  }

  public latestOdometerFor(vehicleId: string): FleetLatestOdometer {
    const row = this.sqlite
      .prepare(
        `
          SELECT vehicle_id AS vehicleId, odometer_km AS latestOdometerKm, reading_date AS latestReadingDate, source
          FROM vehicle_odometer_readings
          WHERE vehicle_id = ? AND status = 'ACTIVE'
          ORDER BY odometer_km DESC, reading_date DESC, created_at DESC
          LIMIT 1
        `
      )
      .get(vehicleId) as FleetLatestOdometer | undefined;
    return row ?? { vehicleId, latestOdometerKm: null, latestReadingDate: null, source: null };
  }

  // -------------------------------------------------------------------------
  // Attachments
  // -------------------------------------------------------------------------

  public addAttachment(input: FleetAttachmentInput, actorUserId: string): FleetAttachmentMeta {
    this.assertOwnedVehicle(input.vehicleId);
    const entityVehicleId = this.attachmentEntityVehicle(input.entityType, input.entityId);
    if (!entityVehicleId) {
      throw new Error("السجل المرتبط بالمرفق غير موجود.");
    }
    if (entityVehicleId !== input.vehicleId) {
      throw new Error("المرفق يجب أن يتبع نفس سيارة السجل المرتبط.");
    }
    const actualSize = Buffer.byteLength(input.dataBase64, "base64");
    if (actualSize <= 0 || actualSize > MAX_ATTACHMENT_BYTES) {
      throw new Error("حجم المرفق يجب أن يكون بين 1 بايت و1.5 ميغابايت.");
    }
    const id = createId();
    const now = new Date().toISOString();
    this.sqlite
      .prepare(
        `
          INSERT INTO vehicle_fleet_attachments (
            id, vehicle_id, entity_type, entity_id, file_name, mime_type, size_bytes, data_base64, created_by, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `
      )
      .run(id, input.vehicleId, input.entityType, input.entityId, input.fileName, input.mimeType, actualSize, input.dataBase64, actorUserId, now);
    return {
      id,
      vehicleId: input.vehicleId,
      entityType: input.entityType,
      entityId: input.entityId,
      fileName: input.fileName,
      mimeType: input.mimeType,
      sizeBytes: actualSize,
      createdAt: now
    };
  }

  public listAttachments(entityType: string, entityId: string): FleetAttachmentMeta[] {
    return this.sqlite
      .prepare(
        `
          SELECT id, vehicle_id AS vehicleId, entity_type AS entityType, entity_id AS entityId,
                 file_name AS fileName, mime_type AS mimeType, size_bytes AS sizeBytes, created_at AS createdAt
          FROM vehicle_fleet_attachments
          WHERE entity_type = ? AND entity_id = ?
          ORDER BY created_at DESC
        `
      )
      .all(entityType, entityId) as FleetAttachmentMeta[];
  }

  public getAttachment(attachmentId: string): (FleetAttachmentMeta & { dataBase64: string }) | null {
    const row = this.sqlite
      .prepare(
        `
          SELECT id, vehicle_id AS vehicleId, entity_type AS entityType, entity_id AS entityId,
                 file_name AS fileName, mime_type AS mimeType, size_bytes AS sizeBytes, created_at AS createdAt,
                 data_base64 AS dataBase64
          FROM vehicle_fleet_attachments
          WHERE id = ?
        `
      )
      .get(attachmentId) as (FleetAttachmentMeta & { dataBase64: string }) | undefined;
    return row ?? null;
  }

  public deleteAttachment(attachmentId: string): FleetAttachmentMeta {
    const existing = this.listAttachmentsById(attachmentId);
    if (!existing) {
      throw new Error("المرفق المطلوب غير موجود.");
    }
    this.sqlite.prepare("DELETE FROM vehicle_fleet_attachments WHERE id = ?").run(attachmentId);
    return existing;
  }

  // -------------------------------------------------------------------------
  // Settings
  // -------------------------------------------------------------------------

  public getFleetSettings(): FleetSettings {
    const row = this.sqlite
      .prepare("SELECT trip_distance_factor AS tripDistanceFactor, updated_at AS updatedAt FROM fleet_settings WHERE id = 'default'")
      .get() as FleetSettings | undefined;
    return row ?? { tripDistanceFactor: 1, updatedAt: new Date().toISOString() };
  }

  public updateFleetSettings(input: FleetSettingsInput, actorUserId: string): FleetSettings {
    const now = new Date().toISOString();
    this.sqlite
      .prepare(
        `
          INSERT INTO fleet_settings (id, trip_distance_factor, updated_by, updated_at)
          VALUES ('default', ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            trip_distance_factor = excluded.trip_distance_factor,
            updated_by = excluded.updated_by,
            updated_at = excluded.updated_at
        `
      )
      .run(input.tripDistanceFactor, actorUserId, now);
    return this.getFleetSettings();
  }

  // -------------------------------------------------------------------------
  // Internals
  // -------------------------------------------------------------------------

  public tripDistanceFactor(): number {
    return this.getFleetSettings().tripDistanceFactor;
  }

  private listAttachmentsById(attachmentId: string): FleetAttachmentMeta | null {
    const row = this.sqlite
      .prepare(
        `
          SELECT id, vehicle_id AS vehicleId, entity_type AS entityType, entity_id AS entityId,
                 file_name AS fileName, mime_type AS mimeType, size_bytes AS sizeBytes, created_at AS createdAt
          FROM vehicle_fleet_attachments WHERE id = ?
        `
      )
      .get(attachmentId) as FleetAttachmentMeta | undefined;
    return row ?? null;
  }

  private attachmentEntityVehicle(entityType: string, entityId: string): string | null {
    if (entityType === "MAINTENANCE") {
      const row = this.sqlite.prepare("SELECT vehicle_id AS vehicleId FROM vehicle_maintenance_records WHERE id = ?").get(entityId) as
        | { vehicleId: string }
        | undefined;
      return row?.vehicleId ?? null;
    }
    if (entityType === "PART") {
      const row = this.sqlite.prepare("SELECT vehicle_id AS vehicleId FROM vehicle_asset_parts WHERE id = ?").get(entityId) as
        | { vehicleId: string }
        | undefined;
      return row?.vehicleId ?? null;
    }
    return null;
  }

  private syncOdometer(
    vehicleId: string,
    readingDate: string,
    odometerKm: number,
    source: string,
    entityType: string,
    entityId: string,
    actorUserId: string,
    notes: string
  ): void {
    if (odometerKm <= 0) {
      this.clearLinkedOdometer(entityType, entityId, actorUserId, "قراءة العداد صُفّرت بعد تعديل السجل.");
      return;
    }
    const now = new Date().toISOString();
    this.sqlite
      .prepare(
        `
          INSERT INTO vehicle_odometer_readings (
            id, vehicle_id, reading_date, odometer_km, source, entity_type, entity_id, notes, status,
            created_by, updated_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?, ?, ?)
          ON CONFLICT(entity_type, entity_id) WHERE entity_type IS NOT NULL AND entity_id IS NOT NULL DO UPDATE SET
            reading_date = excluded.reading_date,
            odometer_km = excluded.odometer_km,
            source = excluded.source,
            notes = excluded.notes,
            status = 'ACTIVE',
            voided_at = NULL,
            voided_by = NULL,
            void_reason = '',
            updated_by = excluded.updated_by,
            updated_at = excluded.updated_at
        `
      )
      .run(createId(), vehicleId, readingDate, odometerKm, source, entityType, entityId, notes, actorUserId, actorUserId, now, now);
  }

  private clearLinkedOdometer(entityType: string, entityId: string, actorUserId: string, reason: string): void {
    const now = new Date().toISOString();
    this.sqlite
      .prepare(
        `
          UPDATE vehicle_odometer_readings SET
            status = 'VOIDED', voided_at = ?, voided_by = ?, void_reason = ?, updated_by = ?, updated_at = ?
          WHERE entity_type = ? AND entity_id = ? AND status = 'ACTIVE'
        `
      )
      .run(now, actorUserId, reason, actorUserId, now, entityType, entityId);
  }

  private assertMaintenanceLink(vehicleId: string, maintenanceRecordId: string | null): void {
    if (!maintenanceRecordId) {
      return;
    }
    const maintenance = this.sqlite
      .prepare("SELECT vehicle_id AS vehicleId, status FROM vehicle_maintenance_records WHERE id = ?")
      .get(maintenanceRecordId) as { vehicleId: string; status: string } | undefined;
    if (!maintenance || maintenance.vehicleId !== vehicleId) {
      throw new Error("سجل الصيانة المرتبط غير موجود أو يعود إلى سيارة أخرى.");
    }
    if (maintenance.status === "VOIDED") {
      throw new Error("لا يمكن ربط قطعة بسجل صيانة ملغى.");
    }
  }

  private assertPartDates(installedAt: string, warrantyUntil: string | null, removedAt: string | null): void {
    if (warrantyUntil && warrantyUntil < installedAt) {
      throw new Error("تاريخ انتهاء الكفالة لا يمكن أن يسبق تاريخ التركيب.");
    }
    if (removedAt && removedAt < installedAt) {
      throw new Error("تاريخ الفك لا يمكن أن يسبق تاريخ التركيب.");
    }
  }

  private assertMaintenanceDates(
    performedAt: string,
    nextDueDate: string | null,
    odometerKm: number,
    nextDueOdometerKm: number | null
  ): void {
    if (nextDueDate && nextDueDate < performedAt) {
      throw new Error("تاريخ الاستحقاق القادم لا يمكن أن يسبق تاريخ الصيانة.");
    }
    if (nextDueOdometerKm !== null && nextDueOdometerKm < odometerKm) {
      throw new Error("عداد الاستحقاق القادم لا يمكن أن يقل عن عداد الصيانة.");
    }
  }

  private translatePartError(error: unknown): Error {
    if (error instanceof Error && /UNIQUE constraint failed: vehicle_asset_parts\.serial_number/.test(error.message)) {
      return new Error("الرقم التسلسلي لهذه القطعة مستخدم في قطعة مثبّتة أخرى. تحقق من الرقم التسلسلي.");
    }
    return error instanceof Error ? error : new Error(String(error));
  }

  private getPartOrThrow(partId: string): VehicleAssetPart {
    const part = this.db.select().from(vehicleAssetParts).all().find((row) => row.id === partId);
    if (!part) {
      throw new Error("القطعة المطلوبة غير موجودة.");
    }
    return part;
  }

  private getMaintenanceOrThrow(recordId: string): VehicleMaintenanceRecord {
    const record = this.db.select().from(vehicleMaintenanceRecords).all().find((row) => row.id === recordId);
    if (!record) {
      throw new Error("سجل الصيانة المطلوب غير موجود.");
    }
    return record;
  }

  private dailyDistanceKm(vehicleId: string, fuelDate: string): number {
    const row = this.sqlite
      .prepare(
        `
          SELECT COALESCE(SUM(ticket_distance_snapshot_km), 0) AS distanceKm
          FROM delivery_tickets
          WHERE vehicle_id = ?
            AND ticket_date = ?
            AND status = 'ACTIVE'
        `
      )
      .get(vehicleId, fuelDate) as { distanceKm: number };
    return row.distanceKm;
  }

  private assertOwnedVehicle(vehicleId: string): void {
    const vehicle = this.sqlite
      .prepare("SELECT ownership, status FROM vehicles WHERE id = ?")
      .get(vehicleId) as { ownership: string; status: string } | undefined;
    if (!vehicle) {
      throw new Error("السيارة المطلوبة غير موجودة.");
    }
    if (vehicle.ownership !== "owned") {
      throw new Error("نظام الأصول والمازوت مخصص لسيارات الشركة فقط.");
    }
    if (vehicle.status !== "ACTIVE") {
      throw new Error("لا يمكن إضافة حركة جديدة لسيارة غير فعالة.");
    }
  }
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function roundDistance(value: number): number {
  return Math.round(value * 100) / 100;
}

function groupCosts(rows: readonly CostRow[]): Map<string, CostRow[]> {
  const grouped = new Map<string, CostRow[]>();
  rows.forEach((row) => {
    const bucket = grouped.get(row.vehicleId) ?? [];
    bucket.push(row);
    grouped.set(row.vehicleId, bucket);
  });
  return grouped;
}
