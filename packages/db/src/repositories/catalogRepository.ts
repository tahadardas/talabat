import { eq, sql } from "drizzle-orm";
import { normalizeArabicSearchText } from "@ready-mix/domain";
import type {
  CreateConcreteGradeInput,
  CreateCustomerInput,
  CreateDelegateInput,
  CreateDriverInput,
  CreateProjectInput,
  CreateVehicleInput
} from "@ready-mix/domain";
import type { AppDatabase } from "../database";
import {
  concreteGrades,
  customers,
  delegates,
  drivers,
  projects,
  pumpTypes,
  vehicles,
  castElements,
  mixtures,
  orders,
  deliveryTickets,
  leasedOutTickets,
  vehicleOilChanges,
  vehicleAssetParts,
  vehicleMaintenanceRecords,
  vehicleDailyFuelEntries,
  type ConcreteGrade,
  type Customer,
  type Delegate,
  type Driver,
  type Project,
  type PumpType,
  type Vehicle,
  type CastElement,
  type Mixture
} from "../schema";
import { buildDeleteSafetyResult, formatBlockerMessage, type DeleteBlocker, type DeleteSafetyResult } from "./deleteSafety";
import { createId, timestamps, updatedAt } from "./helpers";

export interface ProjectWithCustomer extends Project {
  customerName: string;
}

export interface VehicleWithDriver extends Vehicle {
  defaultDriverName: string | null;
  pumpTypeName: string | null;
  ownershipLabel: string;
  typeLabel: string;
}

export type CatalogDeleteEntityType =
  | "customer"
  | "project"
  | "driver"
  | "vehicle"
  | "grade"
  | "concreteGrade"
  | "mixture"
  | "pump_type"
  | "delegate"
  | "cast_element";

interface LinkedRow {
  id: string;
  label: string;
}

export class CatalogRepository {
  public constructor(private readonly db: AppDatabase) {}

  public listCustomers(): Customer[] {
    return this.db.select().from(customers).all();
  }

  public createCustomer(input: CreateCustomerInput): Customer {
    const row: Customer = {
      id: createId(),
      status: "ACTIVE",
      version: 1,
      ...input,
      ...timestamps(),
      searchName: normalizeArabicSearchText(input.name),
      usageCount: 0,
      lastUsedAt: null,
      legacySource: null,
      importedAt: null
    };
    this.db.insert(customers).values(row).run();
    return row;
  }

  public updateCustomer(id: string, input: Partial<CreateCustomerInput>): Customer {
    const updateData: any = { ...input, updatedAt: updatedAt() };
    if (input.name) {
      updateData.searchName = normalizeArabicSearchText(input.name);
    }
    this.db.update(customers).set(updateData).where(eq(customers.id, id)).run();
    return this.getCustomerOrThrow(id);
  }

  public incrementCustomerUsage(id: string): void {
    this.db
      .update(customers)
      .set({
        usageCount: sql`${customers.usageCount} + 1`,
        lastUsedAt: new Date().toISOString()
      })
      .where(eq(customers.id, id))
      .run();
  }

  public disableCustomer(id: string): Customer {
    this.db.update(customers).set({ status: "DISABLED", updatedAt: updatedAt() }).where(eq(customers.id, id)).run();
    return this.getCustomerOrThrow(id);
  }

  public getCustomerOrThrow(id: string): Customer {
    const row = this.db.select().from(customers).where(eq(customers.id, id)).get();
    if (!row) {
      throw new Error("Customer not found.");
    }
    return row;
  }

  public listProjects(): ProjectWithCustomer[] {
    return this.db
      .select({
        id: projects.id,
        customerId: projects.customerId,
        name: projects.name,
        area: projects.area,
        address: projects.address,
        status: projects.status,
        version: projects.version,
        createdAt: projects.createdAt,
        updatedAt: projects.updatedAt,
        customerName: customers.name,
        searchName: projects.searchName,
        usageCount: projects.usageCount,
        lastUsedAt: projects.lastUsedAt,
        importedAt: projects.importedAt,
        legacySource: projects.legacySource
      })
      .from(projects)
      .innerJoin(customers, eq(projects.customerId, customers.id))
      .all();
  }

  public createProject(input: CreateProjectInput): Project {
    const row: Project = {
      id: createId(),
      status: "ACTIVE",
      version: 1,
      ...input,
      ...timestamps(),
      searchName: normalizeArabicSearchText(input.name),
      usageCount: 0,
      lastUsedAt: null,
      importedAt: null,
      legacySource: null
    };
    this.db.insert(projects).values(row).run();
    return row;
  }

  public updateProject(id: string, input: Partial<CreateProjectInput>): Project {
    const updateData: any = { ...input, updatedAt: updatedAt() };
    if (input.name) {
      updateData.searchName = normalizeArabicSearchText(input.name);
    }
    this.db.update(projects).set(updateData).where(eq(projects.id, id)).run();
    return this.getProjectOrThrow(id);
  }

  public incrementProjectUsage(id: string): void {
    this.db
      .update(projects)
      .set({
        usageCount: sql`${projects.usageCount} + 1`,
        lastUsedAt: new Date().toISOString()
      })
      .where(eq(projects.id, id))
      .run();
  }

  public disableProject(id: string): Project {
    this.db.update(projects).set({ status: "DISABLED", updatedAt: updatedAt() }).where(eq(projects.id, id)).run();
    return this.getProjectOrThrow(id);
  }

  public getProjectOrThrow(id: string): Project {
    const row = this.db.select().from(projects).where(eq(projects.id, id)).get();
    if (!row) {
      throw new Error("Project not found.");
    }
    return row;
  }

  public listDrivers(): Driver[] {
    return this.db.select().from(drivers).all();
  }

  public createDriver(input: CreateDriverInput): Driver {
    const row: Driver = {
      id: createId(),
      status: "ACTIVE",
      version: 1,
      ...input,
      ...timestamps(),
      searchName: normalizeArabicSearchText(input.name),
      usageCount: 0,
      lastUsedAt: null,
      importedAt: null,
      legacySource: null
    };
    this.db.insert(drivers).values(row).run();
    return row;
  }

  public updateDriver(id: string, input: Partial<CreateDriverInput>): Driver {
    const updateData: any = { ...input, updatedAt: updatedAt() };
    if (input.name) {
      updateData.searchName = normalizeArabicSearchText(input.name);
    }
    this.db.update(drivers).set(updateData).where(eq(drivers.id, id)).run();
    return this.getDriverOrThrow(id);
  }

  public incrementDriverUsage(id: string): void {
    this.db
      .update(drivers)
      .set({
        usageCount: sql`${drivers.usageCount} + 1`,
        lastUsedAt: new Date().toISOString()
      })
      .where(eq(drivers.id, id))
      .run();
  }

  public disableDriver(id: string): Driver {
    this.db.update(drivers).set({ status: "DISABLED", updatedAt: updatedAt() }).where(eq(drivers.id, id)).run();
    return this.getDriverOrThrow(id);
  }

  public getDriverOrThrow(id: string): Driver {
    const row = this.db.select().from(drivers).where(eq(drivers.id, id)).get();
    if (!row) {
      throw new Error("Driver not found.");
    }
    return row;
  }

  public listVehicles(): VehicleWithDriver[] {
    return this.db
      .select({
        id: vehicles.id,
        vehicleNo: vehicles.vehicleNo,
        plateNo: vehicles.plateNo,
        modelName: vehicles.modelName,
        type: vehicles.type,
        typeLabel: sql<string>`CASE WHEN ${vehicles.type} = 'PUMP' THEN 'مضخة' WHEN ${vehicles.type} = 'MIXER' THEN 'جبالة' ELSE ${vehicles.type} END`,
        ownership: vehicles.ownership,
        ownershipLabel: sql<string>`CASE WHEN ${vehicles.ownership} = 'rented' THEN 'مستأجرة' ELSE 'مملوكة' END`,
        rentalOwnerName: vehicles.rentalOwnerName,
        rentalStartDate: vehicles.rentalStartDate,
        rentalEndDate: vehicles.rentalEndDate,
        defaultDriverId: vehicles.defaultDriverId,
        pumpTypeId: vehicles.pumpTypeId,
        pumpTypeName: pumpTypes.name,
        status: vehicles.status,
        version: vehicles.version,
        createdAt: vehicles.createdAt,
        updatedAt: vehicles.updatedAt,
        defaultDriverName: drivers.name,
        searchVehicleNo: vehicles.searchVehicleNo,
        searchPlateNo: vehicles.searchPlateNo,
        searchModelName: vehicles.searchModelName,
        usageCount: vehicles.usageCount,
        lastUsedAt: vehicles.lastUsedAt,
        importedAt: vehicles.importedAt,
        legacySource: vehicles.legacySource
      })
      .from(vehicles)
      .leftJoin(drivers, eq(vehicles.defaultDriverId, drivers.id))
      .leftJoin(pumpTypes, eq(vehicles.pumpTypeId, pumpTypes.id))
      .all();
  }

  public createVehicle(input: CreateVehicleInput): Vehicle {
    const row: Vehicle = {
      id: createId(),
      vehicleNo: input.vehicleNo,
      plateNo: input.plateNo,
      modelName: input.modelName,
      type: input.type,
      ownership: input.ownership,
      rentalOwnerName: input.rentalOwnerName,
      rentalStartDate: input.rentalStartDate,
      rentalEndDate: input.rentalEndDate,
      defaultDriverId: input.defaultDriverId ?? null,
      pumpTypeId: input.pumpTypeId ?? null,
      status: "ACTIVE",
      version: 1,
      ...timestamps(),
      searchVehicleNo: normalizeArabicSearchText(input.vehicleNo),
      searchPlateNo: normalizeArabicSearchText(input.plateNo),
      searchModelName: normalizeArabicSearchText(input.modelName),
      usageCount: 0,
      lastUsedAt: null,
      importedAt: null,
      legacySource: null
    };
    this.db.insert(vehicles).values(row).run();
    return row;
  }

  public updateVehicle(id: string, input: Partial<CreateVehicleInput>): Vehicle {
    const updateData: any = {
      ...input,
      defaultDriverId: input.defaultDriverId === undefined ? undefined : input.defaultDriverId,
      pumpTypeId: input.pumpTypeId === undefined ? undefined : input.pumpTypeId,
      updatedAt: updatedAt()
    };
    if (input.vehicleNo) updateData.searchVehicleNo = normalizeArabicSearchText(input.vehicleNo);
    if (input.plateNo) updateData.searchPlateNo = normalizeArabicSearchText(input.plateNo);
    if (input.modelName !== undefined) updateData.searchModelName = normalizeArabicSearchText(input.modelName);
    this.db.update(vehicles).set(updateData).where(eq(vehicles.id, id)).run();
    return this.getVehicleOrThrow(id);
  }

  public incrementVehicleUsage(id: string): void {
    this.db
      .update(vehicles)
      .set({
        usageCount: sql`${vehicles.usageCount} + 1`,
        lastUsedAt: new Date().toISOString()
      })
      .where(eq(vehicles.id, id))
      .run();
  }

  public disableVehicle(id: string): Vehicle {
    this.db.update(vehicles).set({ status: "DISABLED", updatedAt: updatedAt() }).where(eq(vehicles.id, id)).run();
    return this.getVehicleOrThrow(id);
  }

  public getVehicleOrThrow(id: string): Vehicle {
    const row = this.db.select().from(vehicles).where(eq(vehicles.id, id)).get();
    if (!row) {
      throw new Error("Vehicle not found.");
    }
    return row;
  }

  public listConcreteGrades(): ConcreteGrade[] {
    return this.db.select().from(concreteGrades).all();
  }

  public createConcreteGrade(input: CreateConcreteGradeInput): ConcreteGrade {
    const row: ConcreteGrade = {
      id: createId(),
      status: "ACTIVE",
      ...input,
      ...timestamps(),
      searchName: normalizeArabicSearchText(input.name),
      usageCount: 0,
      lastUsedAt: null,
      importedAt: null,
      legacySource: null
    };
    this.db.insert(concreteGrades).values(row).run();
    return row;
  }

  public updateConcreteGrade(id: string, input: Partial<CreateConcreteGradeInput>): ConcreteGrade {
    const updateData: any = { ...input, updatedAt: updatedAt() };
    if (input.name) updateData.searchName = normalizeArabicSearchText(input.name);
    this.db.update(concreteGrades).set(updateData).where(eq(concreteGrades.id, id)).run();
    return this.getConcreteGradeOrThrow(id);
  }

  public incrementGradeUsage(id: string): void {
    this.db
      .update(concreteGrades)
      .set({
        usageCount: sql`${concreteGrades.usageCount} + 1`,
        lastUsedAt: new Date().toISOString()
      })
      .where(eq(concreteGrades.id, id))
      .run();
  }

  public disableConcreteGrade(id: string): ConcreteGrade {
    this.db
      .update(concreteGrades)
      .set({ status: "DISABLED", updatedAt: updatedAt() })
      .where(eq(concreteGrades.id, id))
      .run();
    return this.getConcreteGradeOrThrow(id);
  }

  public getConcreteGradeOrThrow(id: string): ConcreteGrade {
    const row = this.db.select().from(concreteGrades).where(eq(concreteGrades.id, id)).get();
    if (!row) {
      throw new Error("Concrete grade not found.");
    }
    return row;
  }

  public listPumpTypes(): PumpType[] {
    return this.db.select().from(pumpTypes).all();
  }

  public createPumpType(input: any): PumpType {
    const row: PumpType = { 
      id: createId(), 
      status: "ACTIVE", 
      ...input, 
      ...timestamps(),
      searchName: normalizeArabicSearchText(input.name),
      usageCount: 0,
      lastUsedAt: null
    };
    this.db.insert(pumpTypes).values(row).run();
    return row;
  }

  public updatePumpType(id: string, input: any): PumpType {
    const updateData = { ...input, updatedAt: updatedAt() };
    if (input.name) updateData.searchName = normalizeArabicSearchText(input.name);
    this.db.update(pumpTypes).set(updateData).where(eq(pumpTypes.id, id)).run();
    return this.getPumpTypeOrThrow(id);
  }

  public incrementPumpTypeUsage(id: string): void {
    this.db
      .update(pumpTypes)
      .set({
        usageCount: sql`${pumpTypes.usageCount} + 1`,
        lastUsedAt: new Date().toISOString()
      })
      .where(eq(pumpTypes.id, id))
      .run();
  }

  public disablePumpType(id: string): PumpType {
    this.db.update(pumpTypes).set({ status: "DISABLED", updatedAt: updatedAt() }).where(eq(pumpTypes.id, id)).run();
    return this.getPumpTypeOrThrow(id);
  }

  public getPumpTypeOrThrow(id: string): PumpType {
    const row = this.db.select().from(pumpTypes).where(eq(pumpTypes.id, id)).get();
    if (!row) {
      throw new Error("Pump type not found.");
    }
    return row;
  }

  public listDelegates(): Delegate[] {
    return this.db.select().from(delegates).all();
  }

  public createDelegate(input: CreateDelegateInput): Delegate {
    const row: Delegate = {
      id: createId(),
      ...input,
      status: "ACTIVE",
      ...timestamps(),
      searchName: normalizeArabicSearchText(input.name),
      usageCount: 0,
      lastUsedAt: null
    };
    this.db.insert(delegates).values(row).run();
    return row;
  }

  public updateDelegate(id: string, input: Partial<CreateDelegateInput>): Delegate {
    const updateData: any = { ...input, updatedAt: updatedAt() };
    if (input.name) updateData.searchName = normalizeArabicSearchText(input.name);
    this.db
      .update(delegates)
      .set(updateData)
      .where(eq(delegates.id, id))
      .run();
    const row = this.db.select().from(delegates).where(eq(delegates.id, id)).get();
    if (!row) throw new Error("Delegate not found.");
    return row;
  }

  public incrementDelegateUsage(id: string): void {
    this.db
      .update(delegates)
      .set({
        usageCount: sql`${delegates.usageCount} + 1`,
        lastUsedAt: new Date().toISOString()
      })
      .where(eq(delegates.id, id))
      .run();
  }

  public disableDelegate(id: string): Delegate {
    this.db.update(delegates).set({ status: "DISABLED", updatedAt: updatedAt() }).where(eq(delegates.id, id)).run();
    const row = this.db.select().from(delegates).where(eq(delegates.id, id)).get();
    if (!row) throw new Error("Delegate not found.");
    return row;
  }

  public listCastElements(): CastElement[] {
    return this.db.select().from(castElements).all();
  }

  public createCastElement(input: { name: string }): CastElement {
    const row: CastElement = {
      id: createId(),
      ...input,
      status: "ACTIVE",
      ...timestamps(),
      searchName: normalizeArabicSearchText(input.name),
      usageCount: 0,
      lastUsedAt: null
    };
    this.db.insert(castElements).values(row).run();
    return row;
  }

  public updateCastElement(id: string, input: Partial<{ name: string }>): CastElement {
    const updateData: any = { ...input, updatedAt: updatedAt() };
    if (input.name) updateData.searchName = normalizeArabicSearchText(input.name);
    this.db
      .update(castElements)
      .set(updateData)
      .where(eq(castElements.id, id))
      .run();
    const row = this.db.select().from(castElements).where(eq(castElements.id, id)).get();
    if (!row) throw new Error("Cast element not found.");
    return row;
  }

  public incrementCastElementUsage(id: string): void {
    this.db
      .update(castElements)
      .set({
        usageCount: sql`${castElements.usageCount} + 1`,
        lastUsedAt: new Date().toISOString()
      })
      .where(eq(castElements.id, id))
      .run();
  }

  public disableCastElement(id: string): CastElement {
    this.db.update(castElements).set({ status: "DISABLED", updatedAt: updatedAt() }).where(eq(castElements.id, id)).run();
    const row = this.db.select().from(castElements).where(eq(castElements.id, id)).get();
    if (!row) throw new Error("Cast element not found.");
    return row;
  }

  public listMixtures(): Mixture[] {
    return this.db.select().from(mixtures).all();
  }

  public createMixture(input: { name: string; cementKgPerM3: number }): Mixture {
    const row: Mixture = {
      id: createId(),
      ...input,
      status: "ACTIVE",
      ...timestamps(),
      searchName: normalizeArabicSearchText(input.name),
      usageCount: 0,
      lastUsedAt: null
    };
    this.db.insert(mixtures).values(row).run();
    return row;
  }

  public updateMixture(id: string, input: Partial<{ name: string; cementKgPerM3: number }>): Mixture {
    const updateData: any = { ...input, updatedAt: updatedAt() };
    if (input.name) updateData.searchName = normalizeArabicSearchText(input.name);
    this.db
      .update(mixtures)
      .set(updateData)
      .where(eq(mixtures.id, id))
      .run();
    const row = this.db.select().from(mixtures).where(eq(mixtures.id, id)).get();
    if (!row) throw new Error("Mixture not found.");
    return row;
  }

  public incrementMixtureUsage(id: string): void {
    this.db
      .update(mixtures)
      .set({
        usageCount: sql`${mixtures.usageCount} + 1`,
        lastUsedAt: new Date().toISOString()
      })
      .where(eq(mixtures.id, id))
      .run();
  }

  public disableMixture(id: string): Mixture {
    this.db.update(mixtures).set({ status: "DISABLED", updatedAt: updatedAt() }).where(eq(mixtures.id, id)).run();
    const row = this.db.select().from(mixtures).where(eq(mixtures.id, id)).get();
    if (!row) throw new Error("Mixture not found.");
    return row;
  }

  public getDeleteBlockers(entityType: CatalogDeleteEntityType | string, id: string): DeleteSafetyResult {
    const normalizedType = this.normalizeDeleteEntityType(entityType);
    const blockers: DeleteBlocker[] = [];

    if (normalizedType === "customer") {
      this.pushBlocker(
        blockers,
        "orders",
        "طلبيات",
        this.db
          .select({ id: orders.id, label: sql<string>`'الطلبية رقم ' || ${orders.orderNo}` })
          .from(orders)
          .where(eq(orders.customerId, id))
          .all()
      );
      this.pushBlocker(
        blockers,
        "projects",
        "مشاريع",
        this.db.select({ id: projects.id, label: projects.name }).from(projects).where(eq(projects.customerId, id)).all()
      );
    }

    if (normalizedType === "project") {
      this.pushBlocker(
        blockers,
        "orders",
        "طلبيات",
        this.db
          .select({ id: orders.id, label: sql<string>`'الطلبية رقم ' || ${orders.orderNo}` })
          .from(orders)
          .where(eq(orders.projectId, id))
          .all()
      );
    }

    if (normalizedType === "driver") {
      this.pushBlocker(
        blockers,
        "delivery_tickets",
        "إيصالات",
        this.db
          .select({ id: deliveryTickets.id, label: sql<string>`'إيصال رقم ' || ${deliveryTickets.ticketNo}` })
          .from(deliveryTickets)
          .where(eq(deliveryTickets.driverId, id))
          .all()
      );
    }

    if (normalizedType === "vehicle") {
      this.pushBlocker(
        blockers,
        "delivery_tickets",
        "إيصالات",
        this.db
          .select({ id: deliveryTickets.id, label: sql<string>`'إيصال رقم ' || ${deliveryTickets.ticketNo}` })
          .from(deliveryTickets)
          .where(eq(deliveryTickets.vehicleId, id))
          .all()
      );
      this.pushBlocker(
        blockers,
        "leased_out_tickets",
        "إيصالات تأجير للغير",
        this.db
          .select({ id: leasedOutTickets.id, label: sql<string>`'إيصال تأجير رقم ' || ${leasedOutTickets.ticketNo}` })
          .from(leasedOutTickets)
          .where(eq(leasedOutTickets.vehicleId, id))
          .all()
      );
      this.pushBlocker(
        blockers,
        "vehicle_oil_changes",
        "سجلات صيانة وتغيير زيت",
        this.db
          .select({ id: vehicleOilChanges.id, label: sql<string>`'سجل صيانة بتاريخ ' || ${vehicleOilChanges.changedAt}` })
          .from(vehicleOilChanges)
          .where(eq(vehicleOilChanges.vehicleId, id))
          .all()
      );
      this.pushBlocker(
        blockers,
        "vehicle_asset_parts",
        "سجلات قطع الأصول",
        this.db
          .select({ id: vehicleAssetParts.id, label: sql<string>`'قطعة ' || ${vehicleAssetParts.partName}` })
          .from(vehicleAssetParts)
          .where(eq(vehicleAssetParts.vehicleId, id))
          .all()
      );
      this.pushBlocker(
        blockers,
        "vehicle_maintenance_records",
        "سجلات صيانة الأصول",
        this.db
          .select({ id: vehicleMaintenanceRecords.id, label: sql<string>`'صيانة ' || ${vehicleMaintenanceRecords.title}` })
          .from(vehicleMaintenanceRecords)
          .where(eq(vehicleMaintenanceRecords.vehicleId, id))
          .all()
      );
      this.pushBlocker(
        blockers,
        "vehicle_daily_fuel_entries",
        "سجلات دفتر المازوت",
        this.db
          .select({ id: vehicleDailyFuelEntries.id, label: sql<string>`'تعبئة بتاريخ ' || ${vehicleDailyFuelEntries.fuelDate}` })
          .from(vehicleDailyFuelEntries)
          .where(eq(vehicleDailyFuelEntries.vehicleId, id))
          .all()
      );
    }

    if (normalizedType === "grade") {
      this.pushBlocker(
        blockers,
        "orders",
        "طلبيات",
        this.db
          .select({ id: orders.id, label: sql<string>`'الطلبية رقم ' || ${orders.orderNo}` })
          .from(orders)
          .where(eq(orders.concreteGradeId, id))
          .all()
      );
    }

    if (normalizedType === "mixture") {
      this.pushBlocker(
        blockers,
        "orders",
        "طلبيات",
        this.db
          .select({ id: orders.id, label: sql<string>`'الطلبية رقم ' || ${orders.orderNo}` })
          .from(orders)
          .where(eq(orders.mixtureId, id))
          .all()
      );
    }

    if (normalizedType === "pump_type") {
      this.pushBlocker(
        blockers,
        "orders",
        "طلبيات",
        this.db
          .select({ id: orders.id, label: sql<string>`'الطلبية رقم ' || ${orders.orderNo}` })
          .from(orders)
          .where(eq(orders.pumpTypeId, id))
          .all()
      );
      this.pushBlocker(
        blockers,
        "vehicles",
        "سيارات ومضخات",
        this.db
          .select({ id: vehicles.id, label: sql<string>`'السيارة ' || ${vehicles.vehicleNo}` })
          .from(vehicles)
          .where(eq(vehicles.pumpTypeId, id))
          .all()
      );
    }

    if (normalizedType === "delegate") {
      this.pushBlocker(
        blockers,
        "orders",
        "طلبيات",
        this.db
          .select({ id: orders.id, label: sql<string>`'الطلبية رقم ' || ${orders.orderNo}` })
          .from(orders)
          .where(eq(orders.delegateId, id))
          .all()
      );
    }

    if (normalizedType === "cast_element") {
      this.pushBlocker(
        blockers,
        "orders",
        "طلبيات",
        this.db
          .select({ id: orders.id, label: sql<string>`'الطلبية رقم ' || ${orders.orderNo}` })
          .from(orders)
          .where(eq(orders.castElementId, id))
          .all()
      );
    }

    return buildDeleteSafetyResult(blockers);
  }

  public canDeleteEntity(entityType: CatalogDeleteEntityType | string, id: string): DeleteSafetyResult {
    return this.getDeleteBlockers(entityType, id);
  }

  public checkDependencies(entityType: string, id: string): Record<string, { label: string; items: Array<{ id: string; label: string }> }> {
    const result = this.getDeleteBlockers(entityType, id);
    return Object.fromEntries(
      result.blockers.map((blocker) => [
        blocker.type,
        {
          label: blocker.label,
          items: blocker.examples.map((label, index) => ({ id: `${blocker.type}-${index}`, label }))
        }
      ])
    );
  }

  public deleteCustomer(id: string): void {
    const result = this.getDeleteBlockers("customer", id);
    if (!result.canDelete) {
      throw new Error(formatBlockerMessage("لا يمكن حذف الزبون لأنه مرتبط ببيانات تشغيلية.", result));
    }

    this.db.delete(customers).where(eq(customers.id, id)).run();
  }

  public deleteProject(id: string): void {
    const result = this.getDeleteBlockers("project", id);
    if (!result.canDelete) {
      throw new Error(formatBlockerMessage("لا يمكن حذف المشروع لأنه مرتبط بطلبيات.", result));
    }

    this.db.delete(projects).where(eq(projects.id, id)).run();
  }

  public deleteDriver(id: string): void {
    const result = this.getDeleteBlockers("driver", id);
    if (!result.canDelete) {
      throw new Error(formatBlockerMessage("لا يمكن حذف السائق لأنه مرتبط بإيصالات.", result));
    }

    this.db.transaction(() => {
      this.db.update(vehicles).set({ defaultDriverId: null, updatedAt: updatedAt() }).where(eq(vehicles.defaultDriverId, id)).run();
      this.db.delete(drivers).where(eq(drivers.id, id)).run();
    });
  }

  public deleteVehicle(id: string): void {
    const result = this.getDeleteBlockers("vehicle", id);
    if (!result.canDelete) {
      throw new Error(formatBlockerMessage("لا يمكن حذف السيارة لأنها مرتبطة ببيانات تشغيلية.", result));
    }

    this.db.delete(vehicles).where(eq(vehicles.id, id)).run();
  }

  public deleteConcreteGrade(id: string): void {
    const result = this.getDeleteBlockers("grade", id);
    if (!result.canDelete) {
      throw new Error(formatBlockerMessage("لا يمكن حذف العيار لأنه مرتبط بطلبيات.", result));
    }

    this.db.delete(concreteGrades).where(eq(concreteGrades.id, id)).run();
  }

  public deleteMixture(id: string): void {
    const result = this.getDeleteBlockers("mixture", id);
    if (!result.canDelete) {
      throw new Error(formatBlockerMessage("لا يمكن حذف الخلطة لأنها مرتبطة بطلبيات.", result));
    }

    this.db.delete(mixtures).where(eq(mixtures.id, id)).run();
  }

  public deletePumpType(id: string): void {
    const result = this.getDeleteBlockers("pump_type", id);
    if (!result.canDelete) {
      throw new Error(formatBlockerMessage("لا يمكن حذف نوع الصب لأنه مرتبط ببيانات تشغيلية.", result));
    }
    this.db.delete(pumpTypes).where(eq(pumpTypes.id, id)).run();
  }

  public deleteDelegate(id: string): void {
    const result = this.getDeleteBlockers("delegate", id);
    if (!result.canDelete) {
      throw new Error(formatBlockerMessage("لا يمكن حذف المندوب لأنه مرتبط بطلبيات.", result));
    }
    this.db.delete(delegates).where(eq(delegates.id, id)).run();
  }

  public deleteCastElement(id: string): void {
    const result = this.getDeleteBlockers("cast_element", id);
    if (!result.canDelete) {
      throw new Error(formatBlockerMessage("لا يمكن حذف العنصر المصبوب لأنه مرتبط بطلبيات.", result));
    }
    this.db.delete(castElements).where(eq(castElements.id, id)).run();
  }

  private normalizeDeleteEntityType(entityType: CatalogDeleteEntityType | string): Exclude<CatalogDeleteEntityType, "concreteGrade"> {
    if (entityType === "concreteGrade" || entityType === "concrete_grade" || entityType === "grades") {
      return "grade";
    }
    if (entityType === "customers") return "customer";
    if (entityType === "projects") return "project";
    if (entityType === "drivers") return "driver";
    if (entityType === "vehicles") return "vehicle";
    if (entityType === "mixtures") return "mixture";
    if (entityType === "pump_types" || entityType === "pumpType" || entityType === "pump-type") return "pump_type";
    if (entityType === "delegates") return "delegate";
    if (entityType === "cast_elements" || entityType === "castElement" || entityType === "cast-element") return "cast_element";
    if (
      entityType === "customer" ||
      entityType === "project" ||
      entityType === "driver" ||
      entityType === "vehicle" ||
      entityType === "grade" ||
      entityType === "mixture" ||
      entityType === "pump_type" ||
      entityType === "delegate" ||
      entityType === "cast_element"
    ) {
      return entityType;
    }
    throw new Error("نوع السجل غير مدعوم لفحص الحذف الآمن.");
  }

  private pushBlocker(blockers: DeleteBlocker[], type: string, label: string, rows: LinkedRow[]): void {
    if (rows.length === 0) {
      return;
    }

    blockers.push({
      type,
      label,
      count: rows.length,
      examples: rows.slice(0, 5).map((row) => row.label)
    });
  }
}
