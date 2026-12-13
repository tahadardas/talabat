import { createSocket } from "node:dgram";
import { networkInterfaces } from "node:os";
import { ipcMain } from "electron";
import {
  DISCOVERY_PORT,
  DISCOVERY_REQUEST_MARKER,
  DISCOVERY_RESPONSE_MARKER,
  SERVICE_NAME,
  type LanServerAnnouncement
} from "@ready-mix/shared";

interface DiscoveryResponse {
  service: string;
  serverName: string;
  serverId: string;
  host: string;
  port: number;
  version: string;
  protocolVersion: number;
  minimumClientVersion: string;
  maintenanceMode: boolean;
}

export interface LanDiscoveryService {
  discover(timeoutMs?: number): Promise<DiscoveryResponse[]>;
}

export function createLanDiscoveryService(): LanDiscoveryService {
  return {
    async discover(timeoutMs = 2500): Promise<DiscoveryResponse[]> {
      const results = new Map<string, DiscoveryResponse>();

      return new Promise<DiscoveryResponse[]>((resolve) => {
        const socket = createSocket("udp4");

        const timer = setTimeout(() => {
          socket.close();
          resolve(Array.from(results.values()));
        }, timeoutMs);

        socket.on("message", (msg, rinfo) => {
          try {
            const text = msg.toString("utf8");
            if (!text.includes(DISCOVERY_RESPONSE_MARKER)) return;
            const data = JSON.parse(text) as DiscoveryResponse & { marker?: string };
            if (data.marker !== DISCOVERY_RESPONSE_MARKER) return;
            if (data.service !== SERVICE_NAME) return;
            // The UDP source is the address that demonstrably reached this
            // client. Prefer it over an advertised adapter address, which may
            // belong to a VPN, Hyper-V, Docker, or another unreachable NIC.
            const reachableResponse = { ...data, host: rinfo.address };
            const key = data.serverId || `${rinfo.address}:${data.port}`;
            results.set(key, reachableResponse);
          } catch {
            // ignore malformed
          }
        });

        socket.on("error", () => {
          clearTimeout(timer);
          socket.close();
          resolve(Array.from(results.values()));
        });

        try {
          socket.bind(0, () => {
            // SO_BROADCAST must be enabled after bind; Windows rejects it with
            // EBADF while the socket is still unbound.
            try {
              socket.setBroadcast(true);
            } catch {
              // Still try the per-interface broadcast targets below.
            }
            const request = Buffer.from(JSON.stringify({ marker: DISCOVERY_REQUEST_MARKER, timestamp: Date.now() }));
            for (const target of getBroadcastAddresses()) {
              try {
                socket.send(request, DISCOVERY_PORT, target, () => undefined);
              } catch {
                // A single unreachable interface must not abort discovery.
              }
            }
          });
        } catch {
          clearTimeout(timer);
          socket.close();
          resolve(Array.from(results.values()));
        }
      });
    }
  };
}

export function getBroadcastAddresses(interfaces = networkInterfaces()): string[] {
  const targets = new Set<string>(["255.255.255.255"]);
  for (const entries of Object.values(interfaces)) {
    for (const entry of entries ?? []) {
      if (entry.family !== "IPv4" || entry.internal || !entry.netmask) continue;
      const address = entry.address.split(".").map(Number);
      const mask = entry.netmask.split(".").map(Number);
      if (address.length !== 4 || mask.length !== 4) continue;
      if ([...address, ...mask].some((part) => !Number.isInteger(part) || part < 0 || part > 255)) continue;
      targets.add(
        address
          .map((part, index) => {
            const maskPart = mask[index] ?? 255;
            return ((part ?? 0) & maskPart) | (~maskPart & 255);
          })
          .join(".")
      );
    }
  }
  return Array.from(targets);
}

export function registerLanDiscoveryIpc(discovery: LanDiscoveryService): void {
  ipcMain.handle("lan.discover", async () => {
    return discovery.discover(2500);
  });
}
