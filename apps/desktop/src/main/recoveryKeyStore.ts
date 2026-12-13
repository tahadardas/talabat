import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import type { RuntimeConfigStore } from "./runtimeConfig";

const protectedFileName = "recovery.key.protected";
const entropyHex = "9f3c21be7a5d4e08c6d1fa2b90ce4713";

function toPowerShellByteArray(data: Buffer): string {
  return (data.toString("hex").match(/../g) ?? []).map((byte) => `0x${byte}`).join(",");
}

const entropyLiteral = toPowerShellByteArray(Buffer.from(entropyHex, "utf8"));

function protectWithDpapi(plainText: string): Buffer {
  const hex = Buffer.from(plainText, "utf8").toString("hex");
  const script = [
    "$ErrorActionPreference='Stop'",
    "Add-Type -AssemblyName System.Security",
    `$entropy = [byte[]](${entropyLiteral})`,
    `$plain = [byte[]](${toPowerShellByteArray(Buffer.from(hex, "utf8"))})`,
    "$encrypted = [System.Security.Cryptography.ProtectedData]::Protect($plain, $entropy, 'CurrentUser')",
    "[Convert]::ToBase64String($encrypted)"
  ].join("; ");
  const output = execFileSync(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script],
    { encoding: "utf8", windowsHide: true, timeout: 30000 }
  );
  return Buffer.from(output.trim(), "base64");
}

function unprotectWithDpapi(protectedData: Buffer): string {
  const b64 = protectedData.toString("base64").trim();
  const script = [
    "$ErrorActionPreference='Stop'",
    "Add-Type -AssemblyName System.Security",
    `$entropy = [byte[]](${entropyLiteral})`,
    `$cipher = [Convert]::FromBase64String('${b64.replace(/[^A-Za-z0-9+/=]/g, "")}')`,
    "$plain = [System.Security.Cryptography.ProtectedData]::Unprotect($cipher, $entropy, 'CurrentUser')",
    "[System.Text.Encoding]::UTF8.GetString($plain)"
  ].join("; ");
  const output = execFileSync(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script],
    { encoding: "utf8", windowsHide: true, timeout: 30000 }
  );
  return Buffer.from(output.trim(), "hex").toString("utf8");
}

export interface KeyProtector {
  isAvailable(): boolean;
  encrypt(plainText: string): Buffer;
  decrypt(protectedData: Buffer): string;
}

export function createSafeStorageProtector(safeStorage: {
  isEncryptionAvailable(): boolean;
  encryptString(value: string): Buffer;
  decryptString(encrypted: Buffer): string;
}): KeyProtector {
  return {
    isAvailable: () => safeStorage.isEncryptionAvailable(),
    encrypt: (plainText) => safeStorage.encryptString(plainText),
    decrypt: (protectedData) => safeStorage.decryptString(protectedData)
  };
}

export const dpapiProtector: KeyProtector = {
  isAvailable: () => process.platform === "win32",
  encrypt: protectWithDpapi,
  decrypt: unprotectWithDpapi
};

function generateRecoveryKey(): string {
  return randomBytes(8).toString("hex");
}

export class RecoveryKeyStore {
  private cached: string | null = null;
  private readonly protectedFilePath: string;

  public constructor(
    userDataPath: string,
    private readonly runtimeStore: RuntimeConfigStore,
    private readonly protector?: KeyProtector,
    private readonly legacyProtector?: KeyProtector
  ) {
    this.protectedFilePath = join(userDataPath, protectedFileName);
  }

  private readProtectedFile(): string | null {
    if (!existsSync(this.protectedFilePath)) {
      return null;
    }
    const data = readFileSync(this.protectedFilePath);
    try {
      return this.protector!.decrypt(data);
    } catch {
      if (this.legacyProtector?.isAvailable()) {
        const legacy = this.legacyProtector.decrypt(data);
        writeFileSync(this.protectedFilePath, this.protector!.encrypt(legacy));
        return legacy;
      }
      throw new Error("تعذر فك تشفير مفتاح الاسترجاع المحفوظ.");
    }
  }

  public getKey(): string {
    if (this.cached) {
      return this.cached;
    }

    if (this.protector?.isAvailable()) {
      this.cached = this.readProtectedFile();
      if (this.cached) {
        this.clearLegacyPlaintext();
        return this.cached;
      }
      const legacy = this.runtimeStore.getConfig().recoveryKey;
      this.cached = legacy || generateRecoveryKey();
      writeFileSync(this.protectedFilePath, this.protector.encrypt(this.cached));
      this.clearLegacyPlaintext();
      return this.cached;
    }

    const current = this.runtimeStore.getConfig().recoveryKey;
    if (current) {
      this.cached = current;
      return current;
    }
    this.cached = generateRecoveryKey();
    this.runtimeStore.saveConfig({ recoveryKey: this.cached });
    return this.cached;
  }

  public setKey(key: string): void {
    const trimmed = key.trim();
    if (!trimmed) {
      throw new Error("مفتاح الاسترجاع لا يمكن أن يكون فارغاً.");
    }

    if (this.protector?.isAvailable()) {
      writeFileSync(this.protectedFilePath, this.protector.encrypt(trimmed));
      this.cached = trimmed;
      this.clearLegacyPlaintext();
      return;
    }

    this.runtimeStore.saveConfig({ recoveryKey: trimmed });
    this.cached = trimmed;
  }

  private clearLegacyPlaintext(): void {
    if (this.runtimeStore.getConfig().recoveryKey) {
      this.runtimeStore.saveConfig({ recoveryKey: "" });
    }
  }
}
