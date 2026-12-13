import { describe, expect, it, vi, beforeEach } from "vitest";
import {
  APP_VERSION,
  PROTOCOL_VERSION,
  isClientVersionSupported,
  isProtocolCompatible,
  generateDeviceId,
  generateRequestId
} from "@ready-mix/shared";
import { NETWORK_ERROR_MESSAGES } from "../renderer/services/lanClient";
import { apiClient, RemoteHttpApiClient } from "../renderer/lib/apiClient";

describe("LAN Networking Security & Business Rules", () => {
  describe("Version Compatibility Enforcement", () => {
    it("accepts matching protocol version", () => {
      expect(isProtocolCompatible(PROTOCOL_VERSION)).toBe(true);
    });

    it("rejects mismatched protocol version", () => {
      expect(isProtocolCompatible(PROTOCOL_VERSION + 1)).toBe(false);
    });

    it("accepts equal or newer client versions", () => {
      expect(isClientVersionSupported("1.0.0", "1.0.0")).toBe(true);
      expect(isClientVersionSupported("1.1.0", "1.0.0")).toBe(true);
    });

    it("rejects outdated client versions", () => {
      expect(isClientVersionSupported("0.9.9", "1.0.0")).toBe(false);
    });
  });

  describe("Idempotency & Request Safety", () => {
    it("generates non-colliding request IDs", () => {
      const ids = new Set(Array.from({ length: 100 }, () => generateRequestId()));
      expect(ids.size).toBe(100);
    });

    it("generates 32-character hexadecimal device IDs", () => {
      const id = generateDeviceId();
      expect(id).toHaveLength(32);
      expect(id).toMatch(/^[0-9a-f]{32}$/);
    });
  });

  describe("Centralized Arabic Error Messages", () => {
    it("provides human-readable Arabic translations for all network codes", () => {
      expect(NETWORK_ERROR_MESSAGES.NETWORK_UNREACHABLE).toContain("فشل الاتصال بالسيرفر");
      expect(NETWORK_ERROR_MESSAGES.SESSION_EXPIRED).toContain("انتهت الجلسة");
      expect(NETWORK_ERROR_MESSAGES.PERMISSION_DENIED).toContain("ليس لديك صلاحية");
      expect(NETWORK_ERROR_MESSAGES.MAINTENANCE_MODE).toContain("تحت الصيانة");
      expect(NETWORK_ERROR_MESSAGES.VERSION_INCOMPATIBLE).toContain("غير متوافقة");
      expect(NETWORK_ERROR_MESSAGES.CONFLICT).toContain("تم تعديل هذا السجل من جهاز آخر");
      expect(NETWORK_ERROR_MESSAGES.DEVICE_NOT_TRUSTED).toContain("الجهاز غير موثوق");
      expect(NETWORK_ERROR_MESSAGES.DEVICE_BLOCKED).toContain("تم حظر هذا الجهاز");
      expect(NETWORK_ERROR_MESSAGES.PAIRING_INVALID).toContain("رمز الربط غير صحيح");
    });
  });

  describe("Client/Server Transport Routing", () => {
    beforeEach(() => {
      apiClient.setMode("UNSET");
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    });

    it("throws CLIENT_NOT_READY when remoteHttp is null in CLIENT mode", async () => {
      apiClient.setMode("CLIENT");
      await expect(apiClient.invoke("customers.list")).rejects.toThrow("CLIENT_NOT_READY");
    });

    it("routes runtime.* channels through local IPC even in CLIENT mode", async () => {
      apiClient.setMode("CLIENT", "http://192.168.1.100:3838");
      const error = await apiClient.invoke("runtime.getStatus").catch((e) => e.message);
      expect(error).not.toContain("CLIENT_NOT_READY");
    });

    it("routes business channels through remote HTTP in CLIENT mode", async () => {
      apiClient.setMode("CLIENT", "http://192.168.1.100:3838");
      const originalFetch = globalThis.fetch;
      globalThis.fetch = () => Promise.resolve(new Response("{}", { status: 200 })) as any;
      const error = await apiClient.invoke("customers.list").catch((e) => e.message);
      globalThis.fetch = originalFetch;
      expect(error).not.toContain("CLIENT_NOT_READY");
    });

    it("keeps printer operations on the client workstation", async () => {
      const invoke = vi.fn().mockResolvedValue({ ok: true, data: true });
      vi.stubGlobal("window", { readyMixApi: { invoke } });
      const remoteInvoke = vi.spyOn(RemoteHttpApiClient.prototype, "invoke");
      apiClient.setMode("CLIENT", "http://192.168.1.100:3838");

      await apiClient.invoke("print.html", "token", { html: "<p>اختبار</p>" });

      expect(invoke).toHaveBeenCalledWith("print.html", expect.objectContaining({ data: { html: "<p>اختبار</p>" } }));
      expect(remoteInvoke).not.toHaveBeenCalled();
    });

    it("propagates local printer failures instead of treating them as success", async () => {
      vi.stubGlobal("window", {
        readyMixApi: {
          invoke: vi.fn().mockResolvedValue({
            ok: false,
            error: { code: "PRINT_FAILED", message: "الطابعة غير متاحة." }
          })
        }
      });
      apiClient.setMode("CLIENT", "http://192.168.1.100:3838");

      await expect(apiClient.invoke("print.html", "token", { html: "<p>اختبار</p>" }))
        .rejects.toThrow("الطابعة غير متاحة");
    });

    it("authorizes accountant output remotely then exports it on the client workstation", async () => {
      const report = { companyNameAr: "شركة اختبار", orders: [], totals: {} };
      const localInvoke = vi.fn().mockResolvedValue({ ok: true, data: "D:/reports/accountant.xlsx" });
      vi.stubGlobal("window", { readyMixApi: { invoke: localInvoke } });
      const remoteInvoke = vi.spyOn(RemoteHttpApiClient.prototype, "invoke").mockResolvedValue(report);
      apiClient.setMode("CLIENT", "http://192.168.1.100:3838");

      const result = await apiClient.invoke("reports.exportExcel", "token", { fromDate: "2026-08-15", toDate: "2026-08-15" });

      expect(remoteInvoke).toHaveBeenCalledWith(
        "reports.exportExcel",
        "token",
        { fromDate: "2026-08-15", toDate: "2026-08-15" },
        undefined
      );
      expect(localInvoke).toHaveBeenCalledWith(
        "reports.exportExcelPrepared",
        expect.objectContaining({ data: { report, filters: { fromDate: "2026-08-15", toDate: "2026-08-15" } } })
      );
      expect(result).toBe("D:/reports/accountant.xlsx");
    });
  });
});
