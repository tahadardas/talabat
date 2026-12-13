import { randomBytes } from "node:crypto";
import type { DatabaseContext } from "@ready-mix/db";
import { systemErrorLogs } from "@ready-mix/db";

export class CentralLogger {
  private static context: DatabaseContext | null = null;

  public static initialize(context: DatabaseContext) {
    this.context = context;
  }

  public static async logError(input: {
    errorCode: string;
    errorMessage: string;
    stackTrace?: string;
    module: "MAIN" | "RENDERER" | "DATABASE" | "SERVICE" | "IPC";
    page?: string;
    userId?: string;
    severity: "INFO" | "WARNING" | "ERROR" | "CRITICAL";
    metadata?: Record<string, unknown>;
  }) {
    console.error(`[${input.severity}] [${input.module}] ${input.errorMessage}`, input.stackTrace || "");
    if (!this.context) return;

    try {
      const logId = `err_${randomBytes(8).toString("hex")}`;
      await this.context.db.insert(systemErrorLogs).values({
        id: logId,
        errorCode: input.errorCode,
        errorMessage: input.errorMessage,
        stackTrace: input.stackTrace || null,
        module: input.module,
        page: input.page || null,
        userId: input.userId || null,
        severity: input.severity,
        metadataJson: JSON.stringify(input.metadata || {}),
        occurredAt: new Date().toISOString()
      });
    } catch (e) {
      console.error("Failed to write to system_error_logs:", e);
    }
  }
}
