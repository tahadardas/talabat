import type { ClientLanSettings, RuntimeConfig } from "../../main/runtimeConfig";

export type StartupRestoreAction = "SHOW_SETUP" | "ENTER_LOCAL" | "ENTER_SERVER" | "RESTORE_CLIENT";

export function resolveStartupRestoreAction(
  config: Pick<RuntimeConfig, "mode">,
  client: Pick<ClientLanSettings, "serverHost" | "deviceId" | "deviceToken"> | null
): StartupRestoreAction {
  if (config.mode === "LOCAL") return "ENTER_LOCAL";
  if (config.mode === "SERVER") return "ENTER_SERVER";
  if (config.mode === "CLIENT" && client?.serverHost.trim() && client.deviceId.trim() && client.deviceToken.trim()) {
    return "RESTORE_CLIENT";
  }
  return "SHOW_SETUP";
}

export function isDeviceTrustRevoked(message: string): boolean {
  return message.includes("غير موثوق") || message.includes("حظر هذا الجهاز");
}
