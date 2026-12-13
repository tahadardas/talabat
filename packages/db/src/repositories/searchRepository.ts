import type Database from "better-sqlite3";
import { eq, or, like, and } from "drizzle-orm";
import { normalizeArabicSearchText, rankSearchResults, RankableItem, SmartSearchResult } from "@ready-mix/domain";
import { nowIso } from "@ready-mix/shared";
import type { AppDatabase } from "../database";
import {
  concreteGrades,
  customers,
  drivers,
  projects,
  vehicles,
  pumpTypes,
  delegates,
  castElements,
  mixtures
} from "../schema";
import { createId, metadata } from "./helpers";

interface SearchIndexInput {
  entityType: string;
  entityId: string;
  title: string;
  subtitle: string;
  searchText: string;
  route: string;
  metadataJson: string;
  lastIndexedAt: string;
}

interface SearchIndexStoredRow {
  id: string;
  entityType: string;
  entityId: string;
  title: string;
  subtitle: string;
  searchText: string;
  route: string;
  metadataJson: string;
  lastIndexedAt: string;
}

export interface GlobalSearchResult {
  id: string;
  entityType: string;
  entityId: string;
  title: string;
  subtitle: string;
  route: string;
  metadata: Record<string, unknown>;
  score: number;
}

export class SearchRepository {
  public constructor(
    private readonly db: AppDatabase,
    private readonly sqlite: Database.Database
  ) {}

  public globalSearch(query: string, limit = 30): GlobalSearchResult[] {
    const normalized = normalizeArabicSearchText(query);
    if (normalized.length < 2) {
      return [];
    }

    const tokens = normalized.split(" ").filter((t) => t.length > 0);
    const prefix = tokens.length > 0 ? tokens[0] : normalized;

    const rows = this.sqlite
      .prepare(
        `
        SELECT
          id,
          entity_type AS entityType,
          entity_id AS entityId,
          title,
          subtitle,
          search_text AS searchText,
          route,
          metadata_json AS metadataJson,
          last_indexed_at AS lastIndexedAt
        FROM search_index
        WHERE search_text LIKE ?
        LIMIT ?
        `
      )
      .all(`%${normalized}%`, Math.max(limit * 3, 30)) as SearchIndexStoredRow[];

    return rows
      .map((row) => this.toGlobalSearchResult(row, normalized, tokens))
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
  }

  public ensureSearchIndex(): void {
    const count = this.sqlite.prepare("SELECT COUNT(*) as cnt FROM search_index").get() as { cnt: number };
    if (count.cnt === 0) {
      this.rebuildGlobalSearchIndex();
    }
  }

  public upsertSearchIndex(row: SearchIndexInput): void {
    const existing = this.sqlite
      .prepare("SELECT id FROM search_index WHERE entity_type = ? AND entity_id = ?")
      .get(row.entityType, row.entityId) as { id: string } | undefined;

    if (existing) {
      this.sqlite
        .prepare(
          `
          UPDATE search_index
          SET title = ?, subtitle = ?, search_text = ?, route = ?, metadata_json = ?, last_indexed_at = ?
          WHERE entity_type = ? AND entity_id = ?
          `
        )
        .run(row.title, row.subtitle, row.searchText, row.route, row.metadataJson, row.lastIndexedAt, row.entityType, row.entityId);
    } else {
      this.sqlite
        .prepare(
          `
          INSERT INTO search_index (id, entity_type, entity_id, title, subtitle, search_text, route, metadata_json, last_indexed_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          `
        )
        .run(createId(), row.entityType, row.entityId, row.title, row.subtitle, row.searchText, row.route, row.metadataJson, row.lastIndexedAt);
    }
  }

  public deleteSearchIndex(entityType: string, entityId: string): void {
    this.sqlite
      .prepare("DELETE FROM search_index WHERE entity_type = ? AND entity_id = ?")
      .run(entityType, entityId);
  }

  public rebuildGlobalSearchIndex(): void {
    const lastIndexedAt = nowIso();
    const rows: SearchIndexInput[] = [
      ...this.orderIndexRows(lastIndexedAt),
      ...this.ticketIndexRows(lastIndexedAt),
      ...this.customerIndexRows(lastIndexedAt),
      ...this.projectIndexRows(lastIndexedAt),
      ...this.vehicleIndexRows(lastIndexedAt),
      ...this.driverIndexRows(lastIndexedAt),
      ...this.cementMovementIndexRows(lastIndexedAt),
      ...this.cementPurchaseIndexRows(lastIndexedAt),
      ...this.printTemplateIndexRows(lastIndexedAt)
    ];

    const insert = this.sqlite.prepare(
      `
      INSERT INTO search_index (
        id,
        entity_type,
        entity_id,
        title,
        subtitle,
        search_text,
        route,
        metadata_json,
        last_indexed_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `
    );

    this.sqlite.transaction(() => {
      this.sqlite.prepare("DELETE FROM search_index").run();
      for (const row of rows) {
        insert.run(
          createId(),
          row.entityType,
          row.entityId,
          row.title,
          row.subtitle,
          row.searchText,
          row.route,
          row.metadataJson,
          row.lastIndexedAt
        );
      }
    })();
  }

  public searchCustomers(query: string): SmartSearchResult[] {
    const normalized = normalizeArabicSearchText(query);
    const rows = this.db
      .select()
      .from(customers)
      .where(
        and(
          eq(customers.status, "ACTIVE"),
          or(
            like(customers.searchName, `%${normalized}%`),
            like(customers.name, `%${query}%`)
          )
        )
      )
      .limit(50)
      .all();

    const items: RankableItem[] = rows.map(r => ({
      id: r.id,
      name: r.name,
      searchName: r.searchName || undefined,
      usageCount: r.usageCount,
      lastUsedAt: r.lastUsedAt || undefined,
      description: `آخر استخدام: ${r.lastUsedAt ? r.lastUsedAt.split('T')[0] : 'أبداً'}`
    }));

    return rankSearchResults(items, query);
  }

  public searchProjects(query: string, customerId?: string): SmartSearchResult[] {
    const normalized = normalizeArabicSearchText(query);
    const whereClause = customerId 
      ? and(eq(projects.status, "ACTIVE"), eq(projects.customerId, customerId))
      : eq(projects.status, "ACTIVE");

    const rows = this.db
      .select()
      .from(projects)
      .where(
        and(
          whereClause,
          or(
            like(projects.searchName, `%${normalized}%`),
            like(projects.name, `%${query}%`)
          )
        )
      )
      .limit(50)
      .all();

    const items: RankableItem[] = rows.map(r => ({
      id: r.id,
      name: r.name,
      searchName: r.searchName || undefined,
      usageCount: r.usageCount,
      lastUsedAt: r.lastUsedAt || undefined,
      description: r.area || r.address || undefined
    }));

    return rankSearchResults(items, query);
  }

  public searchDrivers(query: string): SmartSearchResult[] {
    const normalized = normalizeArabicSearchText(query);
    const rows = this.db
      .select()
      .from(drivers)
      .where(
        and(
          eq(drivers.status, "ACTIVE"),
          or(
            like(drivers.searchName, `%${normalized}%`),
            like(drivers.name, `%${query}%`)
          )
        )
      )
      .limit(50)
      .all();

    const items: RankableItem[] = rows.map(r => ({
      id: r.id,
      name: r.name,
      searchName: r.searchName || undefined,
      usageCount: r.usageCount,
      lastUsedAt: r.lastUsedAt || undefined
    }));

    return rankSearchResults(items, query);
  }

  public searchVehicles(query: string): SmartSearchResult[] {
    const normalized = normalizeArabicSearchText(query);
    const rows = this.db
      .select({
        id: vehicles.id,
        vehicleNo: vehicles.vehicleNo,
        plateNo: vehicles.plateNo,
        modelName: vehicles.modelName,
        type: vehicles.type,
        ownership: vehicles.ownership,
        usageCount: vehicles.usageCount,
        lastUsedAt: vehicles.lastUsedAt,
        defaultDriverId: vehicles.defaultDriverId,
        defaultDriverName: drivers.name
      })
      .from(vehicles)
      .leftJoin(drivers, eq(vehicles.defaultDriverId, drivers.id))
      .where(
        and(
          eq(vehicles.status, "ACTIVE"),
          or(
            like(vehicles.searchVehicleNo, `%${normalized}%`),
            like(vehicles.searchPlateNo, `%${normalized}%`),
            like(vehicles.searchModelName, `%${normalized}%`),
            like(vehicles.vehicleNo, `%${query}%`),
            like(vehicles.plateNo, `%${query}%`),
            like(vehicles.modelName, `%${query}%`)
          )
        )
      )
      .limit(50)
      .all();

    const items: RankableItem[] = rows.map(r => ({
      id: r.id,
      name: `${r.vehicleNo} (${r.plateNo})${r.modelName ? ` — ${r.modelName}` : ""}`,
      searchName: `${normalizeArabicSearchText(r.vehicleNo)} ${normalizeArabicSearchText(r.plateNo)} ${normalizeArabicSearchText(r.modelName)}`,
      usageCount: r.usageCount,
      lastUsedAt: r.lastUsedAt || undefined,
      description: `${r.modelName ? `${r.modelName} | ` : ""}${r.type} | ${r.ownership === "rented" ? "إيجار" : "ملك"} ${r.defaultDriverName ? "| سائق: " + r.defaultDriverName : ""}`,
      metadata: { defaultDriverId: r.defaultDriverId, ownership: r.ownership, modelName: r.modelName }
    }));

    return rankSearchResults(items, query);
  }

  public getAreaSuggestions(query: string): string[] {
    // Suggest from existing projects
    const projectAreas = this.db
      .select({ area: projects.area })
      .from(projects)
      .where(like(projects.area, `%${query}%`))
      .limit(10)
      .all()
      .map(r => r.area);

    // Note: orders table doesn't have area, so we only use projects
    return Array.from(new Set(projectAreas.filter(Boolean)));
  }

  public getPumpTypeSuggestions(query: string): SmartSearchResult[] {
    const normalized = normalizeArabicSearchText(query);
    const rows = this.db
      .select()
      .from(pumpTypes)
      .where(
        and(
          eq(pumpTypes.status, "ACTIVE"),
          or(
            like(pumpTypes.searchName, `%${normalized}%`),
            like(pumpTypes.name, `%${query}%`)
          )
        )
      )
      .limit(50)
      .all();

    const items: RankableItem[] = rows.map(r => ({
      id: r.id,
      name: r.name,
      searchName: r.searchName || undefined,
      usageCount: r.usageCount,
      lastUsedAt: r.lastUsedAt || undefined
    }));

    return rankSearchResults(items, query);
  }

  public searchGrades(query: string): SmartSearchResult[] {
    const normalized = normalizeArabicSearchText(query);
    const rows = this.db
      .select()
      .from(concreteGrades)
      .where(
        and(
          eq(concreteGrades.status, "ACTIVE"),
          or(
            like(concreteGrades.searchName, `%${normalized}%`),
            like(concreteGrades.name, `%${query}%`)
          )
        )
      )
      .limit(50)
      .all();

    const items: RankableItem[] = rows.map(r => ({
      id: r.id,
      name: r.name,
      searchName: r.searchName || undefined,
      usageCount: r.usageCount,
      lastUsedAt: r.lastUsedAt || undefined
    }));

    return rankSearchResults(items, query);
  }

  public searchDelegates(query: string): SmartSearchResult[] {
    const normalized = normalizeArabicSearchText(query);
    const rows = this.db
      .select()
      .from(delegates)
      .where(
        and(
          eq(delegates.status, "ACTIVE"),
          or(
            like(delegates.searchName, `%${normalized}%`),
            like(delegates.name, `%${query}%`)
          )
        )
      )
      .limit(50)
      .all();

    const items: RankableItem[] = rows.map(r => ({
      id: r.id,
      name: r.name,
      searchName: r.searchName || undefined,
      usageCount: r.usageCount,
      lastUsedAt: r.lastUsedAt || undefined,
      description: r.phone || undefined
    }));

    return rankSearchResults(items, query);
  }

  public searchCastElements(query: string): SmartSearchResult[] {
    const normalized = normalizeArabicSearchText(query);
    const rows = this.db
      .select()
      .from(castElements)
      .where(
        and(
          eq(castElements.status, "ACTIVE"),
          or(
            like(castElements.searchName, `%${normalized}%`),
            like(castElements.name, `%${query}%`)
          )
        )
      )
      .limit(50)
      .all();

    const items: RankableItem[] = rows.map(r => ({
      id: r.id,
      name: r.name,
      searchName: r.searchName || undefined,
      usageCount: r.usageCount,
      lastUsedAt: r.lastUsedAt || undefined
    }));

    return rankSearchResults(items, query);
  }

  public searchMixtures(query: string): SmartSearchResult[] {
    const normalized = normalizeArabicSearchText(query);
    const rows = this.db
      .select()
      .from(mixtures)
      .where(
        and(
          eq(mixtures.status, "ACTIVE"),
          or(
            like(mixtures.searchName, `%${normalized}%`),
            like(mixtures.name, `%${query}%`)
          )
        )
      )
      .limit(50)
      .all();

    const items: RankableItem[] = rows.map(r => ({
      id: r.id,
      name: r.name,
      searchName: r.searchName || undefined,
      usageCount: r.usageCount,
      lastUsedAt: r.lastUsedAt || undefined,
      description: `الإسمنت: ${r.cementKgPerM3} كغ/م³`
    }));

    return rankSearchResults(items, query);
  }

  private orderIndexRows(lastIndexedAt: string): SearchIndexInput[] {
    const rows = this.sqlite
      .prepare(
        `
        SELECT
          o.id,
          o.order_no AS orderNo,
          o.order_date AS orderDate,
          o.posting_status AS postingStatus,
          o.pump_type AS pumpType,
          o.requested_quantity_m3 AS requestedQuantityM3,
          c.name AS customerName,
          p.name AS projectName,
          p.area AS projectArea,
          p.address AS projectAddress,
          COALESCE(g.name, m.name, '') AS materialName
        FROM orders o
        INNER JOIN customers c ON c.id = o.customer_id
        INNER JOIN projects p ON p.id = o.project_id
        LEFT JOIN concrete_grades g ON g.id = o.concrete_grade_id
        LEFT JOIN mixtures m ON m.id = o.mixture_id
        `
      )
      .all() as Array<{
      id: string;
      orderNo: number;
      orderDate: string;
      postingStatus: string;
      pumpType: string;
      requestedQuantityM3: number;
      customerName: string;
      projectName: string;
      projectArea: string;
      projectAddress: string;
      materialName: string;
    }>;

    return rows.map((row) =>
      this.makeIndexRow({
        entityType: "orders",
        entityId: row.id,
        title: `طلبية رقم ${row.orderNo}`,
        subtitle: `الزبون: ${row.customerName} | المشروع: ${row.projectName} | التاريخ: ${row.orderDate}`,
        route: "orders",
        metadataValue: {
          orderId: row.id,
          orderNo: row.orderNo,
          orderDate: row.orderDate,
          postingStatus: row.postingStatus
        },
        searchParts: [
          "طلبية",
          row.orderNo,
          row.orderDate,
          row.postingStatus,
          row.customerName,
          row.projectName,
          row.projectArea,
          row.projectAddress,
          row.materialName,
          row.pumpType,
          row.requestedQuantityM3
        ],
        lastIndexedAt
      })
    );
  }

  private ticketIndexRows(lastIndexedAt: string): SearchIndexInput[] {
    const rows = this.sqlite
      .prepare(
        `
        SELECT
          t.id,
          t.ticket_no AS ticketNo,
          t.ticket_date AS ticketDate,
          t.status,
          t.order_id AS orderId,
          o.order_date AS orderDate,
          o.order_no AS orderNo,
          c.name AS customerName,
          p.name AS projectName,
          v.vehicle_no AS vehicleNo,
          v.plate_no AS plateNo,
          d.name AS driverName
        FROM delivery_tickets t
        INNER JOIN orders o ON o.id = t.order_id
        INNER JOIN customers c ON c.id = o.customer_id
        INNER JOIN projects p ON p.id = o.project_id
        INNER JOIN vehicles v ON v.id = t.vehicle_id
        INNER JOIN drivers d ON d.id = t.driver_id
        `
      )
      .all() as Array<{
      id: string;
      ticketNo: number;
      ticketDate: string;
      status: string;
      orderId: string;
      orderDate: string;
      orderNo: number;
      customerName: string;
      projectName: string;
      vehicleNo: string;
      plateNo: string;
      driverName: string;
    }>;

    return rows.map((row) =>
      this.makeIndexRow({
        entityType: "delivery_tickets",
        entityId: row.id,
        title: `إيصال رقم ${row.ticketNo}`,
        subtitle: `طلبية ${row.orderNo} | ${row.customerName} | السيارة ${row.vehicleNo}`,
        route: "orders",
        metadataValue: {
          ticketId: row.id,
          ticketNo: row.ticketNo,
          ticketDate: row.ticketDate,
          orderId: row.orderId,
          orderDate: row.orderDate,
          orderNo: row.orderNo,
          status: row.status
        },
        searchParts: [
          "إيصال",
          row.ticketNo,
          row.ticketDate,
          row.status,
          row.orderNo,
          row.customerName,
          row.projectName,
          row.vehicleNo,
          row.plateNo,
          row.driverName
        ],
        lastIndexedAt
      })
    );
  }

  private customerIndexRows(lastIndexedAt: string): SearchIndexInput[] {
    return this.sqlite
      .prepare("SELECT id, name, phone, address FROM customers WHERE status = 'ACTIVE'")
      .all()
      .map((row) => {
        const customer = row as { id: string; name: string; phone: string; address: string };
        return this.makeIndexRow({
          entityType: "customers",
          entityId: customer.id,
          title: customer.name,
          subtitle: [customer.phone, customer.address].filter(Boolean).join(" | "),
          route: "customers",
          metadataValue: { customerId: customer.id },
          searchParts: ["زبون", customer.name, customer.phone, customer.address],
          lastIndexedAt
        });
      });
  }

  private projectIndexRows(lastIndexedAt: string): SearchIndexInput[] {
    const rows = this.sqlite
      .prepare(
        `
        SELECT p.id, p.name, p.area, p.address, p.customer_id AS customerId, c.name AS customerName
        FROM projects p
        INNER JOIN customers c ON c.id = p.customer_id
        WHERE p.status = 'ACTIVE'
        `
      )
      .all() as Array<{ id: string; name: string; area: string; address: string; customerId: string; customerName: string }>;

    return rows.map((row) =>
      this.makeIndexRow({
        entityType: "projects",
        entityId: row.id,
        title: row.name,
        subtitle: `الزبون: ${row.customerName}${row.area ? ` | المنطقة: ${row.area}` : ""}`,
        route: "projects",
        metadataValue: { projectId: row.id, customerId: row.customerId },
        searchParts: ["مشروع", row.name, row.area, row.address, row.customerName],
        lastIndexedAt
      })
    );
  }

  private vehicleIndexRows(lastIndexedAt: string): SearchIndexInput[] {
    const rows = this.sqlite
      .prepare(
        `
        SELECT
          v.id,
          v.vehicle_no AS vehicleNo,
          v.plate_no AS plateNo,
          v.type,
          v.ownership,
          v.rental_owner_name AS rentalOwnerName,
          v.rental_start_date AS rentalStartDate,
          v.rental_end_date AS rentalEndDate,
          d.name AS driverName
        FROM vehicles v
        LEFT JOIN drivers d ON d.id = v.default_driver_id
        WHERE v.status = 'ACTIVE'
        `
      )
      .all() as Array<{
      id: string;
      vehicleNo: string;
      plateNo: string;
      type: string;
      ownership: string;
      rentalOwnerName: string;
      rentalStartDate: string;
      rentalEndDate: string;
      driverName: string | null;
    }>;

    return rows.map((row) =>
      this.makeIndexRow({
        entityType: "vehicles",
        entityId: row.id,
        title: `سيارة ${row.vehicleNo}`,
        subtitle: [
          `اللوحة: ${row.plateNo}`,
          row.ownership === "rented" ? "مستأجرة" : "مملوكة",
          row.rentalOwnerName ? `صاحبها: ${row.rentalOwnerName}` : "",
          row.driverName ? `السائق: ${row.driverName}` : ""
        ].filter(Boolean).join(" | "),
        route: "vehicles",
        metadataValue: { vehicleId: row.id, ownership: row.ownership },
        searchParts: [
          "سيارة",
          row.vehicleNo,
          row.plateNo,
          row.type,
          row.ownership,
          row.ownership === "rented" ? "مستأجرة إيجار" : "مملوكة ملك",
          row.rentalOwnerName,
          row.rentalStartDate,
          row.rentalEndDate,
          row.driverName
        ],
        lastIndexedAt
      })
    );
  }

  private driverIndexRows(lastIndexedAt: string): SearchIndexInput[] {
    return this.sqlite
      .prepare("SELECT id, name, phone, license_no AS licenseNo FROM drivers WHERE status = 'ACTIVE'")
      .all()
      .map((row) => {
        const driver = row as { id: string; name: string; phone: string; licenseNo: string };
        return this.makeIndexRow({
          entityType: "drivers",
          entityId: driver.id,
          title: driver.name,
          subtitle: driver.phone ? `الهاتف: ${driver.phone}` : "",
          route: "drivers",
          metadataValue: { driverId: driver.id },
          searchParts: ["سائق", driver.name, driver.phone, driver.licenseNo],
          lastIndexedAt
        });
      });
  }

  private cementMovementIndexRows(lastIndexedAt: string): SearchIndexInput[] {
    const rows = this.sqlite
      .prepare(
        `
        SELECT
          id,
          occurred_at AS occurredAt,
          direction,
          movement_type AS movementType,
          quantity_kg AS quantityKg,
          notes,
          order_id AS orderId,
          purchase_id AS purchaseId
        FROM cement_stock_movements
        WHERE affects_balance = 1
        `
      )
      .all() as Array<{
      id: string;
      occurredAt: string;
      direction: string;
      movementType: string;
      quantityKg: number;
      notes: string;
      orderId: string | null;
      purchaseId: string | null;
    }>;

    return rows.map((row) =>
      this.makeIndexRow({
        entityType: "cement_stock_movements",
        entityId: row.id,
        title: `حركة إسمنت ${row.direction} ${row.quantityKg} كغ`,
        subtitle: `${row.movementType} | ${row.occurredAt}`,
        route: "cement",
        metadataValue: {
          movementId: row.id,
          orderId: row.orderId,
          purchaseId: row.purchaseId
        },
        searchParts: ["إسمنت", "اسمنت", "حركة", row.direction, row.movementType, row.quantityKg, row.occurredAt, row.notes],
        lastIndexedAt
      })
    );
  }

  private cementPurchaseIndexRows(lastIndexedAt: string): SearchIndexInput[] {
    const rows = this.sqlite
      .prepare(
        `
        SELECT id, supplier_name AS supplierName, purchase_date AS purchaseDate, quantity_kg AS quantityKg, notes
        FROM cement_purchases
        `
      )
      .all() as Array<{ id: string; supplierName: string; purchaseDate: string; quantityKg: number; notes: string }>;

    return rows.map((row) =>
      this.makeIndexRow({
        entityType: "cement_purchases",
        entityId: row.id,
        title: `شراء إسمنت من ${row.supplierName}`,
        subtitle: `${row.purchaseDate} | ${row.quantityKg} كغ`,
        route: "cement",
        metadataValue: { purchaseId: row.id },
        searchParts: ["إسمنت", "اسمنت", "شراء", "مورد", row.supplierName, row.purchaseDate, row.quantityKg, row.notes],
        lastIndexedAt
      })
    );
  }

  private printTemplateIndexRows(lastIndexedAt: string): SearchIndexInput[] {
    const rows = this.sqlite
      .prepare("SELECT id, code, name, document_type AS documentType, status FROM print_templates WHERE status = 'ACTIVE'")
      .all() as Array<{ id: string; code: string; name: string; documentType: string; status: string }>;

    return rows.map((row) =>
      this.makeIndexRow({
        entityType: "print_templates",
        entityId: row.id,
        title: `قالب ${row.name}`,
        subtitle: `${row.documentType} | ${row.code}`,
        route: "templates",
        metadataValue: { templateId: row.id },
        searchParts: ["قالب", "طباعة", row.name, row.code, row.documentType, row.status],
        lastIndexedAt
      })
    );
  }

  private makeIndexRow(input: {
    entityType: string;
    entityId: string;
    title: string;
    subtitle: string;
    route: string;
    metadataValue: Record<string, unknown>;
    searchParts: Array<string | number | null | undefined>;
    lastIndexedAt: string;
  }): SearchIndexInput {
    return {
      entityType: input.entityType,
      entityId: input.entityId,
      title: input.title,
      subtitle: input.subtitle,
      route: input.route,
      metadataJson: metadata(input.metadataValue),
      searchText: normalizeArabicSearchText([input.title, input.subtitle, ...input.searchParts].filter(Boolean).join(" ")),
      lastIndexedAt: input.lastIndexedAt
    };
  }

  private toGlobalSearchResult(row: SearchIndexStoredRow, normalizedQuery: string, queryTokens: string[]): GlobalSearchResult {
    const title = normalizeArabicSearchText(row.title);
    const text = row.searchText;
    const tokens = text.split(" ");
    let score = 10;

    if (title === normalizedQuery) {
      score += 1000;
    } else if (title.startsWith(normalizedQuery)) {
      score += 600;
    } else if (title.includes(normalizedQuery)) {
      score += 300;
    }

    if (tokens.includes(normalizedQuery)) {
      score += 250;
    } else if (text.includes(normalizedQuery)) {
      score += 100;
    }

    const matchedTokens = queryTokens.filter((t) => text.includes(t));
    if (matchedTokens.length === queryTokens.length && queryTokens.length > 1) {
      score += 400;
    } else if (matchedTokens.length > 0) {
      score += matchedTokens.length * 80;
    }

    return {
      id: row.id,
      entityType: row.entityType,
      entityId: row.entityId,
      title: row.title,
      subtitle: row.subtitle,
      route: row.route,
      metadata: this.parseMetadata(row.metadataJson),
      score
    };
  }

  private parseMetadata(value: string): Record<string, unknown> {
    try {
      const parsed = JSON.parse(value) as unknown;
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
}
