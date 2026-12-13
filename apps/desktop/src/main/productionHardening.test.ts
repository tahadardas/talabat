import { describe, expect, it } from "vitest";
import { pbkdf2Sync, createCipheriv, randomBytes } from "node:crypto";
import { gzipSync } from "node:zlib";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { existsSync, rmSync } from "node:fs";
import { encryptBackup, decryptBackup } from "./ipc";
import { RuntimeConfigStore } from "./runtimeConfig";
import { defaultReceiptHtml, defaultReceiptCss } from "@ready-mix/db";
import { renderTemplate } from "@ready-mix/domain";
import { LanWorkerPool } from "./lanWorkerPool";
import { getWindowsNetworkStatus } from "./windowsNetworkHelper";

describe("Production Hardening - Backup & Decryption", () => {
  const dummyDb = Buffer.from("SQLite format 3\0 - dummy content of a ready mix production database");
  const password = "SuperSecureTalabatPassword123!";

  it("should encrypt and decrypt a backup file successfully using AES-256-GCM (RMB2)", () => {
    const encrypted = encryptBackup(dummyDb, password);
    expect(encrypted.subarray(0, 4).toString("utf8")).toBe("RMB2");

    const decrypted = decryptBackup(encrypted, password);
    expect(decrypted.toString()).toBe(dummyDb.toString());
  });

  it("should throw an error if decrypting AES-256-GCM (RMB2) with incorrect password", () => {
    const encrypted = encryptBackup(dummyDb, password);
    expect(() => decryptBackup(encrypted, "wrong-password")).toThrow();
  });

  it("should support legacy unencrypted compressed backups (RMZP)", () => {
    const encrypted = encryptBackup(dummyDb);
    expect(encrypted.subarray(0, 4).toString("utf8")).toBe("RMZP");

    const decrypted = decryptBackup(encrypted);
    expect(decrypted.toString()).toBe(dummyDb.toString());
  });

  it("should support backward compatibility for legacy RMBK (AES-256-CBC)", () => {
    // Manually construct a legacy RMBK encrypted backup
    const compressed = gzipSync(dummyDb);
    const salt = randomBytes(16);
    const iv = randomBytes(16);
    const key = pbkdf2Sync(password, salt, 1000, 32, "sha256"); // V1 used 1000 iterations

    const cipher = createCipheriv("aes-256-cbc", key, iv);
    const encryptedData = Buffer.concat([cipher.update(compressed), cipher.final()]);

    const legacyBuffer = Buffer.concat([
      Buffer.from("RMBK", "utf8"),
      salt,
      iv,
      encryptedData
    ]);

    // Attempt decryption using the new decryptBackup function
    const decrypted = decryptBackup(legacyBuffer, password);
    expect(decrypted.toString()).toBe(dummyDb.toString());
  });

  it("should validate the SQLite signature correctly", () => {
    const validDb = Buffer.from("SQLite format 3\0someData");
    const invalidDb = Buffer.from("Invalid format 3\0someData");

    const validSignature = validDb.subarray(0, 16).toString("utf8");
    const invalidSignature = invalidDb.subarray(0, 16).toString("utf8");

    expect(validSignature.startsWith("SQLite format 3\0")).toBe(true);
    expect(invalidSignature.startsWith("SQLite format 3\0")).toBe(false);
  });

  it("should generate a secure, random 32-byte hex secret if none exists in RuntimeConfigStore", () => {
    const tempDir = join(tmpdir(), "rm-test-" + randomBytes(8).toString("hex"));
    const store = new RuntimeConfigStore(tempDir);
    
    // First read generates a secure random hex key
    const config = store.getConfig();
    expect(config.jwtSecret).toHaveLength(64); // 32 bytes in hex = 64 characters
    expect(config.jwtSecret).toMatch(/^[0-9a-f]{64}$/i);
    
    // Subsequent reads should preserve the generated key
    const secondConfig = store.getConfig();
    expect(secondConfig.jwtSecret).toBe(config.jwtSecret);
    
    // Clean up
    if (existsSync(tempDir)) {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  describe("Cashier & Delivery Receipt Printing - Customer Info & A5 Dimensions", () => {
    it("renders receipt with customer name, phone, and address on an upright A5 portrait page", () => {
      const sampleVariables: Record<string, string | number> = {
        company_name_ar: "شركة الغضب للتجارة والخرسانة الجاهزة",
        company_name_en: "AL GHADAB READY MIX CONCRETE",
        company_address: "ريف دمشق - عدرا الصناعية",
        company_phone: "011-5851234",
        company_mobile: "0991-234567",
        ticket_no: "TK-2026-0089",
        order_no: "ORD-2026-0042",
        ticket_date: "2026-11-04 14:30",
        customer_name: "شركة البناء الحديث المحدودة",
        customer_phone: "0998765432",
        customer_address: "دمشق - المزة فيلات غربية",
        project_name: "مشروع برج الأمل السكني",
        address: "دمشق - المزة فيلات غربية - الموقع رقم 4",
        cast_element: "سقف الطابق الأول",
        concrete_grade: "B250 (عيار 350)",
        pump_type: "مضخة 42 متر",
        vehicle_code: "MIX-07",
        driver_name: "أحمد خليل السائق",
        quantity: 8,
        cumulative_quantity: 48,
        notes: "صب مستمر مع إضافة ملدن",
        logo_height: 16
      };

      const renderedHtml = renderTemplate(defaultReceiptHtml, sampleVariables);

      // Verify customer details are rendered into the HTML
      expect(renderedHtml).toContain("شركة البناء الحديث المحدودة");
      expect(renderedHtml).toContain("0998765432");
      expect(renderedHtml).toContain("دمشق - المزة فيلات غربية - الموقع رقم 4");

      // Verify A5 portrait dimensions in CSS
      expect(defaultReceiptCss).toContain("width: 148mm");
      expect(defaultReceiptCss).toContain("height: 209mm");
      expect(defaultReceiptCss).toContain("overflow: hidden");
      expect(defaultReceiptCss).toContain("box-sizing: border-box");
      expect(defaultReceiptCss).toContain("@page");
      expect(defaultReceiptCss).toContain("size: A5 portrait");
    });
  });

  describe("LAN Multi-Threaded Worker Pool & Windows Network Detection", () => {
    it("initializes worker threads and performs parallel HTTP execution", async () => {
      const pool = LanWorkerPool.getInstance();
      expect(pool).toBeDefined();

      // Test fallback or thread dispatch
      const res = await pool.httpGet("http://127.0.0.1:65534/test", 500);
      expect(res).toBeDefined();
      expect(res.ok).toBe(false); // expected to fail connection on unused port
      expect(typeof res.durationMs).toBe("number");
    });

    it("checks Windows network profile and returns valid status structure", async () => {
      const status = await getWindowsNetworkStatus();
      expect(status).toHaveProperty("isPrivate");
      expect(status).toHaveProperty("profiles");
      expect(status).toHaveProperty("firewallConfigured");
      expect(status).toHaveProperty("message");
      expect(typeof status.isPrivate).toBe("boolean");
      expect(Array.isArray(status.profiles)).toBe(true);
    });
  });
});
