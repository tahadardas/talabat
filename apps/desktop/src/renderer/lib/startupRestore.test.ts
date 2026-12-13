import { describe, expect, it } from "vitest";
import { isDeviceTrustRevoked, resolveStartupRestoreAction } from "./startupRestore";

const trustedClient = {
  serverHost: "192.168.1.15",
  deviceId: "stable-client-id",
  deviceToken: "saved-device-token"
};

describe("startup restore", () => {
  it("enters persisted local and server modes without showing setup again", () => {
    expect(resolveStartupRestoreAction({ mode: "LOCAL" }, null)).toBe("ENTER_LOCAL");
    expect(resolveStartupRestoreAction({ mode: "SERVER" }, null)).toBe("ENTER_SERVER");
  });

  it("restores a paired client from its saved device identity", () => {
    expect(resolveStartupRestoreAction({ mode: "CLIENT" }, trustedClient)).toBe("RESTORE_CLIENT");
  });

  it("requires pairing only when the saved trusted identity is incomplete", () => {
    expect(resolveStartupRestoreAction({ mode: "CLIENT" }, { ...trustedClient, deviceToken: "" })).toBe("SHOW_SETUP");
    expect(resolveStartupRestoreAction({ mode: "UNSET" }, trustedClient)).toBe("SHOW_SETUP");
  });

  it("distinguishes server trust revocation from a temporary outage", () => {
    expect(isDeviceTrustRevoked("الجهاز غير موثوق. يرجى إعادة ربطه بالسيرفر.")).toBe(true);
    expect(isDeviceTrustRevoked("تم حظر هذا الجهاز من قبل مدير النظام.")).toBe(true);
    expect(isDeviceTrustRevoked("فشل الاتصال بالسيرفر. تحقق من الشبكة.")).toBe(false);
  });
});
