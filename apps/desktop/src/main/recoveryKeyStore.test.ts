import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { RecoveryKeyStore, dpapiProtector, type KeyProtector } from "./recoveryKeyStore";
import { RuntimeConfigStore } from "./runtimeConfig";

let tempDir: string;
let store: RuntimeConfigStore;

const fakeProtector: KeyProtector = {
  isAvailable: () => true,
  encrypt: (plainText) => Buffer.from(`ENC:${plainText}`, "utf8"),
  decrypt: (protectedData) => {
    const text = protectedData.toString("utf8");
    if (!text.startsWith("ENC:")) {
      throw new Error("not an ENC blob");
    }
    return text.slice("ENC:".length);
  }
};

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), "ready-mix-recovery-"));
  store = new RuntimeConfigStore(tempDir);
});

afterEach(() => {
  rmSync(tempDir, { recursive: true, force: true });
});

describe("RecoveryKeyStore", () => {
  it("generates the key into the Windows-protected file, never as plaintext JSON", () => {
    const keys = new RecoveryKeyStore(tempDir, store, fakeProtector);

    const key = keys.getKey();

    expect(key).toMatch(/^[0-9a-f]{16}$/);
    const protectedFile = readFileSync(join(tempDir, "recovery.key.protected"));
    expect(protectedFile.toString("utf8")).toBe(`ENC:${key}`);
    expect(store.getConfig().recoveryKey).toBe("");
    expect(keys.getKey()).toBe(key);
  });

  it("migrates an existing plaintext key from runtime-config.json and clears the plaintext", () => {
    store.saveConfig({ recoveryKey: "legacy1234" });

    const keys = new RecoveryKeyStore(tempDir, store, fakeProtector);
    const key = keys.getKey();

    expect(key).toBe("legacy1234");
    expect(readFileSync(join(tempDir, "recovery.key.protected"), "utf8")).toBe("ENC:legacy1234");
    expect(store.getConfig().recoveryKey).toBe("");
  });

  it("reuses the protected file across restarts", () => {
    const keys = new RecoveryKeyStore(tempDir, store, fakeProtector);
    const first = keys.getKey();

    const restarted = new RecoveryKeyStore(tempDir, new RuntimeConfigStore(tempDir), fakeProtector);

    expect(restarted.getKey()).toBe(first);
  });

  it("saves updated keys through the protector and clears plaintext", () => {
    const keys = new RecoveryKeyStore(tempDir, store, fakeProtector);
    keys.getKey();

    keys.setKey("manual-key-99");

    expect(keys.getKey()).toBe("manual-key-99");
    expect(readFileSync(join(tempDir, "recovery.key.protected"), "utf8")).toBe("ENC:manual-key-99");
    expect(store.getConfig().recoveryKey).toBe("");
  });

  it("falls back to the config file when Windows protection is unavailable", () => {
    const unavailable: KeyProtector = {
      isAvailable: () => false,
      encrypt: () => {
        throw new Error("unavailable");
      },
      decrypt: () => {
        throw new Error("unavailable");
      }
    };

    const keys = new RecoveryKeyStore(tempDir, store, unavailable);
    const key = keys.getKey();

    expect(key).toMatch(/^[0-9a-f]{16}$/);
    expect(store.getConfig().recoveryKey).toBe(key);

    keys.setKey("fallback-key");
    expect(keys.getKey()).toBe("fallback-key");
  });

  it("re-protects a blob written by the previous safeStorage protector", () => {
    const legacyProtector: KeyProtector = {
      isAvailable: () => true,
      encrypt: (plainText) => Buffer.from(`LEGACY:${plainText}`, "utf8"),
      decrypt: (protectedData) => {
        const text = protectedData.toString("utf8");
        if (!text.startsWith("LEGACY:")) {
          throw new Error("not a legacy blob");
        }
        return text.slice("LEGACY:".length);
      }
    };

    const keys = new RecoveryKeyStore(tempDir, store, fakeProtector, legacyProtector);
    const key = keys.getKey();

    const legacyBlob = legacyProtector.encrypt(key);
    rmSync(join(tempDir, "recovery.key.protected"));
    writeFileSync(join(tempDir, "recovery.key.protected"), legacyBlob);

    const restarted = new RecoveryKeyStore(tempDir, new RuntimeConfigStore(tempDir), fakeProtector, legacyProtector);
    expect(restarted.getKey()).toBe(key);
    expect(readFileSync(join(tempDir, "recovery.key.protected"), "utf8")).toBe(`ENC:${key}`);
  });

  it.skipIf(process.platform !== "win32")("round-trips through real Windows DPAPI", () => {
    const keys = new RecoveryKeyStore(tempDir, store, dpapiProtector);
    const key = keys.getKey();

    expect(key).toMatch(/^[0-9a-f]{16}$/);
    const blob = readFileSync(join(tempDir, "recovery.key.protected")).toString("utf8");
    expect(blob).not.toContain(key);

    const restarted = new RecoveryKeyStore(tempDir, new RuntimeConfigStore(tempDir), dpapiProtector);
    expect(restarted.getKey()).toBe(key);
  });
});
