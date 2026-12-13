import { and, asc, desc, eq, like, lt } from "drizzle-orm";
import type { AppDatabase } from "../database";
import { auditLogs, users, type AuditLog } from "../schema";
import { createId, metadata } from "./helpers";

export interface AuditLogInput {
  actorUserId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: unknown;
}

export interface DeletionAuditRow extends AuditLog {
  actorUsername: string | null;
  actorDisplayName: string | null;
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

  public listEntityHistory(entityType: string, entityId: string, beforeCreatedAt: string, limit = 100): AuditLog[] {
    return this.db
      .select()
      .from(auditLogs)
      .where(and(eq(auditLogs.entityType, entityType), eq(auditLogs.entityId, entityId), lt(auditLogs.createdAt, beforeCreatedAt)))
      .orderBy(asc(auditLogs.createdAt))
      .limit(Math.min(Math.max(limit, 1), 500))
      .all();
  }

  public listDeletions(limit = 500): DeletionAuditRow[] {
    return this.db
      .select({
        id: auditLogs.id,
        actorUserId: auditLogs.actorUserId,
        action: auditLogs.action,
        entityType: auditLogs.entityType,
        entityId: auditLogs.entityId,
        metadataJson: auditLogs.metadataJson,
        createdAt: auditLogs.createdAt,
        actorUsername: users.username,
        actorDisplayName: users.displayName
      })
      .from(auditLogs)
      .leftJoin(users, eq(auditLogs.actorUserId, users.id))
      .where(like(auditLogs.action, "%.delete"))
      .orderBy(desc(auditLogs.createdAt))
      .limit(Math.min(Math.max(limit, 1), 1000))
      .all();
  }
}
