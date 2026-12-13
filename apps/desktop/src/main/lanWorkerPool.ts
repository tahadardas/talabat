import { Worker } from "node:worker_threads";
import { cpus } from "node:os";

export interface HttpResponseData<T = any> {
  ok: boolean;
  status: number;
  data?: T;
  error?: string;
  durationMs: number;
}

export interface DiscoveredServerInfo {
  host: string;
  port: number;
  serverName: string;
  serverId: string;
  version: string;
  protocolVersion: number;
}

const WORKER_SCRIPT = `
const { parentPort } = require('node:worker_threads');
const http = require('node:http');

async function doFetch(urlStr, options = {}) {
  const start = Date.now();
  const timeoutMs = options.timeoutMs || 8000;
  const url = new URL(urlStr);

  return new Promise((resolve) => {
    const postData = options.body ? JSON.stringify(options.body) : null;
    const reqOptions = {
      hostname: url.hostname,
      port: url.port || 80,
      path: url.pathname + url.search,
      method: options.method || 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        ...(options.headers || {})
      },
      timeout: timeoutMs,
      agent: false
    };

    if (postData) {
      reqOptions.headers['Content-Length'] = Buffer.byteLength(postData);
    }

    const req = http.request(reqOptions, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        let parsed;
        try { parsed = JSON.parse(data); } catch { parsed = data; }
        resolve({
          ok: res.statusCode >= 200 && res.statusCode < 300,
          status: res.statusCode,
          data: parsed,
          durationMs: Date.now() - start
        });
      });
    });

    req.on('timeout', () => {
      req.destroy();
      resolve({ ok: false, status: 408, error: 'TIMEOUT', durationMs: Date.now() - start });
    });

    req.on('error', (err) => {
      resolve({ ok: false, status: 0, error: err.message, durationMs: Date.now() - start });
    });

    if (postData) {
      req.write(postData);
    }
    req.end();
  });
}

parentPort.on('message', async (task) => {
  const { id, type, payload } = task;
  try {
    if (type === 'HTTP_REQUEST') {
      const result = await doFetch(payload.url, payload.options);
      parentPort.postMessage({ id, success: true, result });
    } else if (type === 'PING_RANGE') {
      const { hosts, port, timeoutMs } = payload;
      const found = [];
      const promises = hosts.map(async (host) => {
        const res = await doFetch('http://' + host + ':' + port + '/api/health', { timeoutMs: timeoutMs || 1200 });
        if (res.ok && res.data && res.data.serverName) {
          found.push({
            host,
            port,
            serverName: res.data.serverName,
            serverId: res.data.serverId || '',
            version: res.data.appVersion || '',
            protocolVersion: res.data.protocolVersion || 1
          });
        }
      });
      await Promise.all(promises);
      parentPort.postMessage({ id, success: true, result: found });
    } else {
      parentPort.postMessage({ id, success: false, error: 'UNKNOWN_TASK_TYPE' });
    }
  } catch (err) {
    parentPort.postMessage({ id, success: false, error: err.message });
  }
});
`;

export class LanWorkerPool {
  private static instance: LanWorkerPool | null = null;
  private workers: Worker[] = [];
  private currentWorkerIdx = 0;
  private taskCounter = 0;
  private pendingTasks = new Map<number, { resolve: (val: any) => void; reject: (err: any) => void }>();
  private poolSize: number;

  public static getInstance(): LanWorkerPool {
    if (!this.instance) {
      this.instance = new LanWorkerPool();
    }
    return this.instance;
  }

  public constructor(poolSize?: number) {
    const defaultSize = Math.min(4, Math.max(2, cpus().length));
    this.poolSize = poolSize ?? defaultSize;
    this.initPool();
  }

  private initPool(): void {
    for (let i = 0; i < this.poolSize; i++) {
      try {
        const worker = new Worker(WORKER_SCRIPT, { eval: true });
        worker.on("message", (msg) => {
          const { id, success, result, error } = msg;
          const handler = this.pendingTasks.get(id);
          if (handler) {
            this.pendingTasks.delete(id);
            if (success) {
              handler.resolve(result);
            } else {
              handler.reject(new Error(error || "Worker task failed"));
            }
          }
        });
        worker.on("error", (err) => {
          console.error(`LanWorker ${i} error:`, err);
        });
        this.workers.push(worker);
      } catch (err) {
        console.warn("Could not spawn worker thread for LanWorkerPool:", err);
      }
    }
  }

  private nextWorker(): Worker | null {
    if (this.workers.length === 0) return null;
    const worker = this.workers[this.currentWorkerIdx];
    this.currentWorkerIdx = (this.currentWorkerIdx + 1) % this.workers.length;
    return worker ?? null;
  }

  private async dispatch<T>(type: string, payload: unknown): Promise<T> {
    const worker = this.nextWorker();
    if (!worker) {
      // Fallback: run on main thread using fetch
      return this.fallbackDispatch(type, payload);
    }

    const id = ++this.taskCounter;
    return new Promise((resolve, reject) => {
      this.pendingTasks.set(id, { resolve, reject });
      worker.postMessage({ id, type, payload });
    });
  }

  private async fallbackDispatch<T>(type: string, payload: any): Promise<T> {
    if (type === "HTTP_REQUEST") {
      const { url, options } = payload;
      const start = Date.now();
      const res = await fetch(url, {
        method: options?.method || "GET",
        headers: options?.headers || { "Content-Type": "application/json" },
        body: options?.body ? JSON.stringify(options.body) : undefined
      });
      const data = await res.json().catch(() => null);
      return {
        ok: res.ok,
        status: res.status,
        data,
        durationMs: Date.now() - start
      } as T;
    }
    return [] as unknown as T;
  }

  public async httpPost<T = any>(url: string, body: unknown, timeoutMs = 12000): Promise<HttpResponseData<T>> {
    return this.dispatch<HttpResponseData<T>>("HTTP_REQUEST", {
      url,
      options: { method: "POST", body, timeoutMs }
    });
  }

  public async httpGet<T = any>(url: string, timeoutMs = 8000): Promise<HttpResponseData<T>> {
    return this.dispatch<HttpResponseData<T>>("HTTP_REQUEST", {
      url,
      options: { method: "GET", timeoutMs }
    });
  }

  /**
   * Scans a subnet (e.g. 192.168.1.1 to 192.168.1.254) in parallel across the worker threads.
   */
  public async parallelSubnetScan(subnetBase: string, port = 3838, timeoutMs = 1200): Promise<DiscoveredServerInfo[]> {
    const allIps: string[] = [];
    for (let i = 1; i <= 254; i++) {
      allIps.push(`${subnetBase}.${i}`);
    }

    const workerCount = Math.max(1, this.workers.length);
    const chunkSize = Math.ceil(allIps.length / workerCount);
    const chunks: string[][] = [];

    for (let i = 0; i < allIps.length; i += chunkSize) {
      chunks.push(allIps.slice(i, i + chunkSize));
    }

    const promises = chunks.map((chunk) =>
      this.dispatch<DiscoveredServerInfo[]>("PING_RANGE", {
        hosts: chunk,
        port,
        timeoutMs
      }).catch(() => [])
    );

    const results = await Promise.all(promises);
    return results.flat();
  }

  public destroy(): void {
    for (const [, handler] of this.pendingTasks.entries()) {
      try {
        handler.reject(new Error("Worker task cancelled due to system sleep/reset"));
      } catch {}
    }
    this.pendingTasks.clear();
    for (const worker of this.workers) {
      try { worker.terminate(); } catch {}
    }
    this.workers = [];
  }

  public reset(): void {
    this.destroy();
    this.initPool();
  }
}
