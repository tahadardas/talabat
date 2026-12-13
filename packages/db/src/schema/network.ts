import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { users } from "./auth";

export const lanDevices = sqliteTable(
  "lan_devices",
  {
    id: text("id").primaryKey(),
    deviceId: text("device_id").notNull(),
    serverId: text("server_id").notNull(),
    deviceName: text("device_name").notNull(),
    deviceTokenHash: text("device_token_hash").notNull(),
    status: text("status").notNull().default("TRUSTED"), // TRUSTED | BLOCKED | UNTRUSTED
    lastIp: text("last_ip"),
    lastConnectedAt: text("last_connected_at"),
    lastUserId: text("last_user_id").references(() => users.id, { onDelete: "set null" }),
    clientVersion: text("client_version"),
    protocolVersion: integer("protocol_version"),
    trustedAt: text("trusted_at"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull()
  },
  (table) => ({
    deviceServerUnique: uniqueIndex("lan_devices_device_server_unique").on(table.deviceId, table.serverId),
    statusIdx: index("lan_devices_status_idx").on(table.status)
  })
);

export const pairingCodes = sqliteTable(
  "pairing_codes",
  {
    id: text("id").primaryKey(),
    codeHash: text("code_hash").notNull(),
    status: text("status").notNull().default("PENDING"), // PENDING | VERIFIED | EXPIRED | REVOKED
    deviceName: text("device_name").notNull(),
    clientVersion: text("client_version"),
    protocolVersion: integer("protocol_version"),
    requestedIp: text("requested_ip"),
    createdAt: text("created_at").notNull(),
    expiresAt: text("expires_at").notNull(),
    verifiedAt: text("verified_at"),
    updatedAt: text("updated_at").notNull()
  },
  (table) => ({
    statusIdx: index("pairing_codes_status_idx").on(table.status)
  })
);

export const systemSettings = sqliteTable(
  "system_settings",
  {
    key: text("key").primaryKey(),
    value: text("value").notNull(),
    updatedAt: text("updated_at").notNull(),
    updatedBy: text("updated_by").references(() => users.id, { onDelete: "set null" })
  }
);

export const idempotencyKeys = sqliteTable(
  "idempotency_keys",
  {
    id: text("id").primaryKey(),
    requestKey: text("request_key").notNull(),
    channel: text("channel").notNull(),
    actorUserId: text("actor_user_id").references(() => users.id, { onDelete: "set null" }),
    resultJson: text("result_json").notNull(),
    createdAt: text("created_at").notNull(),
    expiresAt: text("expires_at").notNull()
  },
  (table) => ({
    requestKeyUnique: uniqueIndex("idempotency_request_key_unique").on(table.requestKey)
  })
);

export type LanDevice = typeof lanDevices.$inferSelect;
export type PairingCode = typeof pairingCodes.$inferSelect;
export type SystemSetting = typeof systemSettings.$inferSelect;
export type IdempotencyKey = typeof idempotencyKeys.$inferSelect;
