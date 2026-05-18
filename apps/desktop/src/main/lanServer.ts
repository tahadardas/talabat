import { networkInterfaces } from "node:os";
import Fastify, { type FastifyInstance } from "fastify";
import type { AppService } from "./appService";
import { createServiceApiDispatcher, type ApiInvokeRequest } from "./serviceApiHandlers";

export interface LanServerStatus {
  running: boolean;
  host: string;
  port: number;
  ips: string[];
  url: string;
  message: string;
}

export class LanHttpApiServer {
  private server: FastifyInstance | null = null;
  private currentPort = 3838;

  public constructor(private readonly service: AppService) {}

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

    server.addHook("onRequest", async (_request, reply) => {
      reply.header("Access-Control-Allow-Origin", "*");
      reply.header("Access-Control-Allow-Headers", "Content-Type, Authorization");
      reply.header("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    });

    server.options("/*", async (_request, reply) => reply.code(204).send());
    server.get("/health", async () => this.status());
    server.get("/api/health", async () => this.status());
    server.post("/api/invoke", async (request, reply) => {
      const payload = request.body as Partial<ApiInvokeRequest> | undefined;
      if (!payload || typeof payload.channel !== "string") {
        return reply.code(400).send({
          ok: false,
          error: {
            code: "INVALID_PAYLOAD",
            message: "طلب API غير صالح."
          }
        });
      }

      return reply.send(await dispatcher({ channel: payload.channel, token: payload.token, data: payload.data }));
    });

    try {
      await server.listen({ host: "0.0.0.0", port });
      this.server = server;
      return this.status();
    } catch (error) {
      this.server = null;
      const message = (error as { code?: string }).code === "EADDRINUSE"
        ? `المنفذ ${port} مستخدم حالياً. اختر منفذاً آخر.`
        : `تعذر تشغيل سيرفر الشبكة الداخلية: ${(error as Error).message}`;
      throw new Error(message);
    }
  }

  public async stop(): Promise<LanServerStatus> {
    if (this.server) {
      await this.server.close();
      this.server = null;
    }
    return this.status();
  }

  public status(): LanServerStatus {
    const ips = getLanIpv4Addresses();
    const primaryHost = ips[0] ?? "127.0.0.1";
    return {
      running: Boolean(this.server),
      host: "0.0.0.0",
      port: this.currentPort,
      ips,
      url: `http://${primaryHost}:${this.currentPort}`,
      message: this.server ? "السيرفر يعمل على الشبكة الداخلية." : "السيرفر متوقف."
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
