import { desc } from "drizzle-orm";
import type { AppDatabase } from "../database";
import { auditLogs, type AuditLog } from "../schema";
import { createId, metadata } from "./helpers";

export interface AuditLogInput {
  actorUserId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: unknown;
}

export class AuditRepository {
  public constructor(private readonly db: AppDatabase) {}

  public create(input: AuditLogInput): AuditLog {
    const row: AuditLog = {
      id: createId(),
      actorUserId: input.actorUserId,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      metadataJson: metadata(input.metadata),
      createdAt: new Date().toISOString()
    };

    this.db.insert(auditLogs).values(row).run();
    return row;
  }

  public list(limit = 200): AuditLog[] {
    return this.db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(limit).all();
  }
}
