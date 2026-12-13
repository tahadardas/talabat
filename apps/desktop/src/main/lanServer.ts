import { createSocket, type Socket } from "node:dgram";
import { networkInterfaces } from "node:os";
import Fastify, { type FastifyInstance } from "fastify";
import {
  APP_VERSION,
  DISCOVERY_PORT,
  DISCOVERY_REQUEST_MARKER,
  DISCOVERY_RESPONSE_MARKER,
  MINIMUM_CLIENT_VERSION,
  PROTOCOL_VERSION,
  SERVICE_NAME
} from "@ready-mix/shared";
import type { AppService } from "./appService";
import {
  createServiceApiDispatcher,
  type ApiInvokeRequest,
  type ApiEnvelope
} from "./serviceApiHandlers";
import type { RuntimeConfig, RuntimeConfigStore } from "./runtimeConfig";

export interface LanServerStatus {
  running: boolean;
  host: string;
  port: number;
  ips: string[];
  url: string;
  message: string;
  appName: string;
  appVersion: string;
  apiVersion: string;
  mode: string;
  databaseReady: boolean;
  serverTime: string;
  protocolVersion: number;
  minimumClientVersion: string;
  serverName: string;
  serverId: string;
  service: string;
  maintenanceMode: boolean;
}

const rateLimits = new Map<string, { count: number; resetTime: number }>();

export class LanHttpApiServer {
  private server: FastifyInstance | null = null;
  private udpSocket: Socket | null = null;
  private currentPort = 3838;

  public constructor(
    private readonly service: AppService,
    private readonly runtimeStore?: RuntimeConfigStore
  ) {}

  public async start(port = 3838): Promise<LanServerStatus> {
    if (this.server && this.currentPort === port) {
      return this.status();
    }
    if (this.server) {
      await this.stop();
    }

    this.currentPort = port;
    const dispatcher = createServiceApiDispatcher(this.service);
    const server = Fastify({ logger: false });

    this.startUdpDiscovery();

    // Rate Limiting hook
    server.addHook("onRequest", async (request, reply) => {
      const now = Date.now();
      const clientIp = request.ip;
      let record = rateLimits.get(clientIp);
      if (!record || record.resetTime < now) {
        record = { count: 0, resetTime: now + 60000 };
      }
      record.count++;
      rateLimits.set(clientIp, record);

      if (rateLimits.size > 1000) {
        for (const [ip, entry] of rateLimits) {
          if (entry.resetTime < now) {
            rateLimits.delete(ip);
          }
        }
      }

      if (record.count > 150) {
        return reply.code(429).send({
          ok: false,
          error: {
            code: "TOO_MANY_REQUESTS",
            message: "تم تجاوز الحد المسموح به من الطلبات. يرجى الانتظار دقيقة."
          }
        });
      }
    });

    // CORS & IP Allowlist hook with Chromium Private Network Access (PNA) support
    server.addHook("onRequest", async (request, reply) => {
      const config = this.runtimeStore?.getConfig();

      const corsOrigin = config?.corsOrigin || "*";
      reply.header("Access-Control-Allow-Origin", corsOrigin);
      reply.header("Access-Control-Allow-Private-Network", "true");
      reply.header(
        "Access-Control-Allow-Headers",
        "Content-Type, Authorization, Access-Control-Request-Private-Network, X-Requested-With, Accept, Origin, Cache-Control"
      );
      reply.header("Access-Control-Allow-Methods", "GET, POST, OPTIONS, PUT, DELETE");
      reply.header("Access-Control-Max-Age", "86400");

      const allowed = config?.allowedIps || [];
      if (allowed.length > 0) {
        const clientIp = request.ip;
        const isLocalhost =
          clientIp === "127.0.0.1" ||
          clientIp === "::1" ||
          clientIp === "::ffff:127.0.0.1";

        if (!isLocalhost && !allowed.includes(clientIp)) {
          return reply.code(403).send({
            ok: false,
            error: {
              code: "IP_BLOCKED",
              message: "غير مسموح لهذا الجهاز بالاتصال بالسيرفر."
            }
          });
        }
      }
    });

    server.options("/*", async (_request, reply) => {
      const config = this.runtimeStore?.getConfig();
      reply.header("Access-Control-Allow-Origin", config?.corsOrigin || "*");
      reply.header("Access-Control-Allow-Private-Network", "true");
      reply.header(
        "Access-Control-Allow-Headers",
        "Content-Type, Authorization, Access-Control-Request-Private-Network, X-Requested-With, Accept, Origin, Cache-Control"
      );
      reply.header("Access-Control-Allow-Methods", "GET, POST, OPTIONS, PUT, DELETE");
      reply.header("Access-Control-Max-Age", "86400");
      return reply.code(204).send();
    });

    server.get("/health", async () => this.status());
    server.get("/api/health", async () => this.status());

    server.post("/api/client/health", async (request, reply) => {
      const body = request.body as { deviceToken?: string; deviceId?: string; clientVersion?: string; protocolVersion?: number } | undefined;
      if (!body || typeof body.deviceToken !== "string" || typeof body.deviceId !== "string") {
        return reply.code(400).send({
          ok: false,
          error: { code: "INVALID_PAYLOAD", message: "بيانات الجهاز غير صالحة." }
        });
      }

      try {
        this.service.verifyLanDevice(body.deviceToken, request.ip, body.clientVersion, body.protocolVersion);
      } catch (error) {
        const err = error as { code?: string; message?: string };
        return reply.code(403).send({
          ok: false,
          error: { code: err.code ?? "DEVICE_VERIFICATION_FAILED", message: err.message ?? "فشل التحقق من الجهاز." }
        });
      }

      const status = this.status();
      return reply.send({
        ok: true,
        data: {
          reachable: true,
          trusted: true,
          maintenanceMode: status.maintenanceMode,
          serverId: status.serverId,
          serverName: status.serverName,
          appVersion: status.appVersion,
          protocolVersion: status.protocolVersion,
          minimumClientVersion: status.minimumClientVersion,
          serverTime: status.serverTime
        }
      });
    });

    // Discovery endpoints - expose non-sensitive server identity only
    server.get("/discover", async () => this.getDiscoveryInfo());
    server.post("/discover", async () => this.getDiscoveryInfo());

    // Pairing request endpoint - client receives ONLY pairingId, never the code
    server.post("/api/pair/request", async (request, reply) => {
      const body = request.body as { deviceName?: string; clientVersion?: string; protocolVersion?: number } | undefined;
      if (!body || typeof body.deviceName !== "string") {
        return reply.code(400).send({
          ok: false,
          error: { code: "INVALID_PAYLOAD", message: "بيانات الربط غير صالحة." }
        });
      }
      try {
        const result = this.service.requestPairing({
          deviceName: body.deviceName,
          clientVersion: body.clientVersion,
          protocolVersion: body.protocolVersion,
          requestedIp: request.ip
        });
        return reply.send({
          ok: true,
          data: {
            pairingId: result.pairingId,
            serverName: result.serverName,
            expiresAt: result.expiresAt,
            deviceName: result.deviceName
          }
        });
      } catch (error) {
        const err = error as { code?: string; message?: string; statusCode?: number };
        return reply.code(err.statusCode ?? 400).send({
          ok: false,
          error: { code: err.code ?? "PAIRING_ERROR", message: err.message ?? "حدث خطأ في طلب الربط." }
        });
      }
    });

    // Pairing verify endpoint
    server.post("/api/pair/verify", async (request, reply) => {
      const body = request.body as {
        pairingId?: string;
        code?: string;
        deviceId?: string;
        deviceName?: string;
        clientVersion?: string;
        protocolVersion?: number;
      } | undefined;
      if (!body || typeof body.pairingId !== "string" || typeof body.code !== "string") {
        return reply.code(400).send({
          ok: false,
          error: { code: "INVALID_PAYLOAD", message: "بيانات الربط غير صالحة." }
        });
      }
      try {
        const result = this.service.verifyPairing({
          pairingId: body.pairingId,
          code: body.code,
          deviceId: body.deviceId ?? "",
          deviceName: body.deviceName ?? "جهاز غير مسمى",
          clientVersion: body.clientVersion,
          protocolVersion: body.protocolVersion,
          requestedIp: request.ip
        });
        return reply.send({ ok: true, data: result });
      } catch (error) {
        const err = error as { code?: string; message?: string; statusCode?: number };
        const statusCode = err.code === "VERSION_INCOMPATIBLE" ? 426 : err.statusCode ?? 400;
        return reply.code(statusCode).send({
          ok: false,
          error: { code: err.code ?? "PAIRING_ERROR", message: err.message ?? "حدث خطأ في التحقق من الربط." }
        });
      }
    });

    server.post("/api/invoke", async (request, reply) => {
      const payload = request.body as Partial<ApiInvokeRequest> & {
        deviceToken?: string;
        deviceId?: string;
        clientVersion?: string;
        protocolVersion?: number;
      } | undefined;

      if (!payload || typeof payload.channel !== "string") {
        return reply.code(400).send({
          ok: false,
          error: {
            code: "INVALID_PAYLOAD",
            message: "طلب API غير صالح."
          }
        });
      }

      // Device verification: every invoke from a client must carry a valid device token.
      const deviceToken = payload.deviceToken;
      const clientVersion = payload.clientVersion;
      const protocolVersion = payload.protocolVersion;

      try {
        this.service.verifyLanDevice(deviceToken, request.ip, clientVersion, protocolVersion);
      } catch (error) {
        const err = error as { code?: string; message?: string; statusCode?: number };
        const statusCode = err.code === "VERSION_INCOMPATIBLE" ? 426 : err.statusCode ?? 403;
        return reply.code(statusCode).send({
          ok: false,
          error: { code: err.code ?? "DEVICE_VERIFICATION_FAILED", message: err.message ?? "فشل التحقق من الجهاز." }
        });
      }

      // Block dangerous channels
      const dangerousChannels = ["settings.backup", "settings.restore_confirm", "settings.restore", "settings.restore_select"];
      if (payload.channel.startsWith("runtime.") || dangerousChannels.includes(payload.channel)) {
        this.service.auditNetworkRequest(
          payload.token,
          "forbidden_channel_attempt",
          request.ip,
          { channel: payload.channel }
        );
        return reply.code(403).send({
          ok: false,
          error: {
            code: "FORBIDDEN_CHANNEL",
            message: "غير مسموح بتنفيذ هذه العملية الحساسة عبر الشبكة."
          }
        });
      }

      // Maintenance Mode Check for Mutation Channels
      const readOnlyChannels = [
        "cement.movements", "cement.balance", "cement.purchases",
        "maintenance.oilChanges", "maintenance.oilReport",
        "fleet.vehicles", "fleet.parts", "fleet.maintenance", "fleet.fuel.ledger", "fleet.fuel.report",
        "fleet.costs", "fleet.alerts", "fleet.overview", "fleet.odometer", "fleet.attachments",
        "fleet.settings", "fleet.exportExcel",
        "templates.version", "roles.permissions", "imports.batch", "imports.errors",
        "entities.checkDependencies", "entities.deleteBlockers", "entities.canDelete",
        "orders.deleteBlockers", "tickets.deleteBlockers", "tickets.printPrepare",
        // Must stay reachable, or a remote admin could never leave maintenance mode.
        "auth.login", "lan.maintenance.get", "lan.maintenance.set"
      ];
      const isReadChannel = readOnlyChannels.includes(payload.channel) ||
        payload.channel.endsWith(".list") ||
        payload.channel.endsWith(".get") ||
        payload.channel.endsWith(".summary") ||
        payload.channel.endsWith(".preview") ||
        payload.channel.endsWith(".search") ||
        (payload.channel.startsWith("reports.") && payload.channel !== "reports.ordersPostAll") ||
        payload.channel.startsWith("search.") ||
        payload.channel === "auth.me" ||
        payload.channel === "bootstrap.get";

      if (this.service.getMaintenanceMode().maintenanceMode && !isReadChannel) {
        return reply.code(503).send({
          ok: false,
          error: {
            code: "MAINTENANCE_MODE",
            message: "النظام تحت الصيانة مؤقتًا. تم تعطيل عمليات التعديل والحفظ."
          }
        });
      }

      // Idempotency Check
      const requestId = payload.requestId;
      if (requestId) {
        const cachedResult = this.service.getIdempotencyResult(requestId);
        if (cachedResult !== undefined) {
          return reply.send({ ok: true, data: cachedResult });
        }
      }

      // Hardening: limit user management / roles / permissions / legacy imports to Admins (roles.manage)
      if (
        payload.channel.startsWith("users.") ||
        payload.channel.startsWith("roles.") ||
        payload.channel.startsWith("permissions.") ||
        payload.channel === "imports.execute"
      ) {
        if (!payload.token) {
          return reply.code(401).send({
            ok: false,
            error: {
              code: "UNAUTHORIZED",
              message: "لم يتم توفير رمز الجلسة."
            }
          });
        }
        try {
          const user = this.service.currentUser(payload.token);
          if (!user.permissions.includes("roles.manage")) {
            return reply.code(403).send({
              ok: false,
              error: {
                code: "FORBIDDEN",
                message: "ليس لديك صلاحية لإجراء تعديلات إدارية."
              }
            });
          }
        } catch {
          return reply.code(401).send({
            ok: false,
            error: {
              code: "UNAUTHORIZED",
              message: "جلسة العمل غير صالحة."
            }
          });
        }
      }

      // Auditing sensitive actions
      const sensitiveActions = [
        "auth.login",
        "orders.create",
        "orders.update",
        "orders.unpost",
        "tickets.create",
        "tickets.cancel",
        "cement.purchase",
        "cement.adjust"
      ];
      if (sensitiveActions.includes(payload.channel)) {
        this.service.auditNetworkRequest(
          payload.token,
          payload.channel,
          request.ip,
          { clientIp: request.ip }
        );
      }

      const result = await dispatcher({
        channel: payload.channel,
        token: payload.token,
        data: payload.data
      });

      // Save Idempotency Result on Success
      if (result.ok && requestId) {
        this.service.saveIdempotencyResult(requestId, payload.channel, payload.token ?? null, result.data);
      }

      return reply.send(result);
    });

    try {
      await server.listen({ host: "0.0.0.0", port });
      this.server = server;
      return this.status();
    } catch (error) {
      this.server = null;
      this.stopUdpDiscovery();
      const message = (error as { code?: string }).code === "EADDRINUSE"
        ? `المنفذ ${port} مستخدم حالياً. اختر منفذاً آخر.`
        : `تعذر تشغيل سيرفر الشبكة الداخلية: ${(error as Error).message}`;
      throw new Error(message);
    }
  }

  public async stop(): Promise<LanServerStatus> {
    this.stopUdpDiscovery();
    if (this.server) {
      await this.server.close();
      this.server = null;
    }
    return this.status();
  }

  public async refreshNetworkOnResume(): Promise<void> {
    this.stopUdpDiscovery();
    this.startUdpDiscovery();

    if (this.server && this.currentPort) {
      try {
        const addr = this.server.server.address();
        if (!addr) {
          await this.stop();
          await this.start(this.currentPort);
        }
      } catch {
        try {
          await this.stop();
          await this.start(this.currentPort);
        } catch (err) {
          console.error("Failed to restart LAN server on resume:", err);
        }
      }
    }
  }

  private startUdpDiscovery(): void {
    if (this.udpSocket) return;
    try {
      const socket = createSocket("udp4");
      socket.on("message", (msg, rinfo) => {
        try {
          const text = msg.toString("utf8");
          if (text.includes(DISCOVERY_REQUEST_MARKER)) {
            const info = JSON.stringify({ marker: DISCOVERY_RESPONSE_MARKER, ...this.getDiscoveryInfo() });
            socket.send(info, rinfo.port, rinfo.address);
          }
        } catch {}
      });
      socket.on("error", () => {
        try { socket.close(); } catch {}
        this.udpSocket = null;
      });
      socket.bind(DISCOVERY_PORT, () => {
        try {
          socket.setBroadcast(true);
        } catch {}
      });
      this.udpSocket = socket;
    } catch {
      this.udpSocket = null;
    }
  }

  private stopUdpDiscovery(): void {
    if (this.udpSocket) {
      try {
        this.udpSocket.close();
      } catch {}
      this.udpSocket = null;
    }
  }

  public status(): LanServerStatus {
    const ips = getLanIpv4Addresses();
    const primaryHost = ips[0] ?? "127.0.0.1";
    const config = this.runtimeStore?.getConfig() || { mode: "UNSET" as const, serverId: "", serverName: "" };

    let appVersion = APP_VERSION;
    try {
      const { app } = require("electron");
      if (app && app.getVersion) {
        appVersion = app.getVersion();
      }
    } catch {}

    const serverId = config.serverId || "unknown-server";
    const serverName = config.serverName || "سيرفر الشبكة";

    return {
      running: Boolean(this.server),
      host: "0.0.0.0",
      port: this.currentPort,
      ips,
      url: `http://${primaryHost}:${this.currentPort}`,
      message: this.server ? "السيرفر يعمل على الشبكة الداخلية." : "السيرفر متوقف.",
      appName: "ReadyMixTalabat",
      appVersion,
      apiVersion: APP_VERSION,
      mode: config.mode,
      databaseReady: true,
      serverTime: new Date().toISOString(),
      protocolVersion: PROTOCOL_VERSION,
      minimumClientVersion: MINIMUM_CLIENT_VERSION,
      serverName,
      serverId,
      service: SERVICE_NAME,
      maintenanceMode: this.service.getMaintenanceMode().maintenanceMode
    };
  }

  private getDiscoveryInfo(): {
    service: string;
    serverName: string;
    serverId: string;
    host: string;
    port: number;
    version: string;
    protocolVersion: number;
    minimumClientVersion: string;
    maintenanceMode: boolean;
  } {
    const config = this.runtimeStore?.getConfig() || {
      mode: "UNSET",
      serverId: "",
      serverName: "",
      serverPort: 3838
    };
    return {
      service: SERVICE_NAME,
      serverName: config.serverName || "سيرفر الشبكة",
      serverId: config.serverId || "unknown-server",
      host: getLanIpv4Addresses()[0] || "127.0.0.1",
      port: this.currentPort,
      version: this.status().appVersion,
      protocolVersion: PROTOCOL_VERSION,
      minimumClientVersion: MINIMUM_CLIENT_VERSION,
      maintenanceMode: this.service.getMaintenanceMode().maintenanceMode
    };
  }
}

function getLanIpv4Addresses(): string[] {
  const addresses: string[] = [];

  for (const entries of Object.values(networkInterfaces())) {
    for (const entry of entries ?? []) {
      if (entry.family === "IPv4" && !entry.internal) {
        addresses.push(entry.address);
      }
    }
  }

  return addresses;
}
