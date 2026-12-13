import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDatabaseContext, closeDatabaseContext, seedDatabase, type DatabaseContext } from "../src";
import { SearchRepository } from "../src/repositories/searchRepository";

describe("SearchRepository incremental index", () => {
  let context: DatabaseContext;
  let search: SearchRepository;

  beforeEach(() => {
    context = createDatabaseContext(":memory:");
    seedDatabase(context, { includeConcreteGradeDefaults: false });
    search = new SearchRepository(context.db, context.sqlite);
  });

  afterEach(() => {
    closeDatabaseContext(context);
  });

  describe("globalSearch", () => {
    it("does not mutate search_index table", () => {
      search.upsertSearchIndex({
        entityType: "customers",
        entityId: "cust-1",
        title: "زبون اختبار",
        subtitle: "هاتف اختباري",
        searchText: "زبون اختباري",
        route: "customers",
        metadataJson: "{}",
        lastIndexedAt: new Date().toISOString()
      });

      const beforeCount = context.sqlite.prepare("SELECT COUNT(*) as cnt FROM search_index").get() as { cnt: number };

      search.globalSearch("زبون");

      const afterCount = context.sqlite.prepare("SELECT COUNT(*) as cnt FROM search_index").get() as { cnt: number };
      expect(afterCount.cnt).toBe(beforeCount.cnt);
    });

    it("returns empty results when search_index is empty", () => {
      const results = search.globalSearch("test");
      expect(results).toHaveLength(0);
    });

    it("returns results after upserting index entries", () => {
      search.upsertSearchIndex({
        entityType: "customers",
        entityId: "cust-1",
        title: "زبون اختبار",
        subtitle: "هاتف اختباري",
        searchText: "زبون اختباري",
        route: "customers",
        metadataJson: "{}",
        lastIndexedAt: new Date().toISOString()
      });

      const results = search.globalSearch("زبون");
      expect(results.length).toBeGreaterThan(0);
      expect(results[0]!.entityType).toBe("customers");
      expect(results[0]!.entityId).toBe("cust-1");
    });
  });

  describe("upsertSearchIndex", () => {
    it("creates new entries", () => {
      const beforeCount = context.sqlite.prepare("SELECT COUNT(*) as cnt FROM search_index").get() as { cnt: number };
      expect(beforeCount.cnt).toBe(0);

      search.upsertSearchIndex({
        entityType: "customers",
        entityId: "cust-new",
        title: "زبون جديد",
        subtitle: "هاتف",
        searchText: "زبون جديد",
        route: "customers",
        metadataJson: "{}",
        lastIndexedAt: new Date().toISOString()
      });

      const afterCount = context.sqlite.prepare("SELECT COUNT(*) as cnt FROM search_index").get() as { cnt: number };
      expect(afterCount.cnt).toBe(1);
    });

    it("updates existing entries", () => {
      search.upsertSearchIndex({
        entityType: "customers",
        entityId: "cust-existing",
        title: "عنوان قديم",
        subtitle: "عنوان فرعي قديم",
        searchText: "نص قديم",
        route: "customers",
        metadataJson: "{}",
        lastIndexedAt: new Date().toISOString()
      });

      search.upsertSearchIndex({
        entityType: "customers",
        entityId: "cust-existing",
        title: "عنوان جديد",
        subtitle: "عنوان فرعي جديد",
        searchText: "نص جديد",
        route: "customers",
        metadataJson: "{}",
        lastIndexedAt: new Date().toISOString()
      });

      const count = context.sqlite.prepare("SELECT COUNT(*) as cnt FROM search_index").get() as { cnt: number };
      expect(count.cnt).toBe(1);

      const row = context.sqlite.prepare("SELECT title, subtitle, search_text FROM search_index WHERE entity_type = ? AND entity_id = ?").get("customers", "cust-existing") as { title: string; subtitle: string; search_text: string };
      expect(row.title).toBe("عنوان جديد");
      expect(row.subtitle).toBe("عنوان فرعي جديد");
      expect(row.search_text).toBe("نص جديد");
    });

    it("updates searchText with normalized Arabic", () => {
      search.upsertSearchIndex({
        entityType: "customers",
        entityId: "cust-ar",
        title: "مدرسة",
        subtitle: "",
        searchText: "مدرسه",
        route: "customers",
        metadataJson: "{}",
        lastIndexedAt: new Date().toISOString()
      });

      const row = context.sqlite.prepare("SELECT search_text FROM search_index WHERE entity_type = ? AND entity_id = ?").get("customers", "cust-ar") as { search_text: string };
      expect(row.search_text).toBe("مدرسه");
    });
  });

  describe("deleteSearchIndex", () => {
    it("removes entries", () => {
      search.upsertSearchIndex({
        entityType: "customers",
        entityId: "cust-delete",
        title: "للحذف",
        subtitle: "",
        searchText: "للحذف",
        route: "customers",
        metadataJson: "{}",
        lastIndexedAt: new Date().toISOString()
      });

      const beforeCount = context.sqlite.prepare("SELECT COUNT(*) as cnt FROM search_index").get() as { cnt: number };
      expect(beforeCount.cnt).toBe(1);

      search.deleteSearchIndex("customers", "cust-delete");

      const afterCount = context.sqlite.prepare("SELECT COUNT(*) as cnt FROM search_index").get() as { cnt: number };
      expect(afterCount.cnt).toBe(0);
    });

    it("is idempotent when deleting non-existent entry", () => {
      expect(() => search.deleteSearchIndex("customers", "nonexistent")).not.toThrow();
    });
  });

  describe("vehicle model search", () => {
    it("finds a vehicle by its normalized make and model", () => {
      const now = new Date().toISOString();
      context.sqlite.prepare(`
        INSERT INTO vehicles (
          id, vehicle_no, plate_no, model_name, search_model_name,
          type, ownership, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, 'MIXER', 'owned', 'ACTIVE', ?, ?)
      `).run("vehicle-model-search", "501", "دمشق-501", "مرسيدس بنز أكتروس", "مرسيدس بنز اكتروس", now, now);

      const results = search.searchVehicles("اكتروس");

      expect(results).toHaveLength(1);
      expect(results[0]).toMatchObject({ id: "vehicle-model-search", label: expect.stringContaining("مرسيدس بنز أكتروس") });
    });
  });
});
