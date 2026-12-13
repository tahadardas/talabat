import type { ApiResponse } from "../../preload";
import { getSharedLanClient } from "../services/lanClient";

const LOCAL_DEVICE_CHANNELS = new Set(["print.html", "print.exportPdf"]);
const REMOTE_REPORT_OUTPUT_CHANNELS: Record<string, string> = {
  "reports.exportExcel": "reports.exportExcelPrepared",
  "reports.exportPdf": "reports.exportPdfPrepared",
  "reports.print": "reports.printPrepared",
  "fleet.exportExcel": "fleet.exportExcelPrepared"
};

export interface AppApiClient {
  invoke<TOutput, TInput = unknown>(channel: string, token?: string, data?: TInput, requestId?: string): Promise<TOutput>;
}

export class LocalIpcApiClient implements AppApiClient {
  public async invoke<TOutput, TInput = unknown>(channel: string, token?: string, data?: TInput, requestId?: string): Promise<TOutput> {
    const response = (await window.readyMixApi.invoke<TOutput, TInput>(channel, { token, data, requestId })) as ApiResponse<TOutput>;
    return unwrapApiResponse(response);
  }
}

export class RemoteHttpApiClient implements AppApiClient {
  public constructor(baseUrl: string) {
    const lanClient = getSharedLanClient();
    try {
      const url = new URL(baseUrl);
      lanClient.updateSettings({
        serverHost: url.hostname,
        serverPort: Number(url.port) || 3838
      });
    } catch {
      // Runtime validation reports malformed URLs; this adapter owns no transport fallback.
    }
  }

  public async invoke<TOutput, TInput = unknown>(channel: string, token?: string, data?: TInput, requestId?: string): Promise<TOutput> {
    return getSharedLanClient().invoke<TOutput, TInput>(channel, token, data, requestId);
  }
}

function unwrapApiResponse<TOutput>(response: ApiResponse<TOutput>): TOutput {
  if (!response.ok) {
    throw new Error(response.error.message);
  }
  return response.data;
}

class ApiClient implements AppApiClient {
  private localIpc = new LocalIpcApiClient();
  private remoteHttp: RemoteHttpApiClient | null = null;
  private mode: "UNSET" | "LOCAL" | "SERVER" | "CLIENT" = "UNSET";

  public setMode(mode: "UNSET" | "LOCAL" | "SERVER" | "CLIENT", remoteUrl?: string): void {
    this.mode = mode;
    if (mode === "CLIENT" && remoteUrl) {
      this.remoteHttp = new RemoteHttpApiClient(remoteUrl);
    } else {
      this.remoteHttp = null;
    }
  }

  public getMode(): "UNSET" | "LOCAL" | "SERVER" | "CLIENT" {
    return this.mode;
  }

  public async invoke<TOutput, TInput = unknown>(channel: string, token?: string, data?: TInput, requestId?: string): Promise<TOutput> {
    if (channel.startsWith("runtime.") || LOCAL_DEVICE_CHANNELS.has(channel)) {
      return this.localIpc.invoke<TOutput, TInput>(channel, token, data, requestId);
    }

    if (this.mode === "CLIENT") {
      if (!this.remoteHttp) {
        throw new Error("CLIENT_NOT_READY");
      }
      const preparedChannel = REMOTE_REPORT_OUTPUT_CHANNELS[channel];
      if (preparedChannel) {
        const report = await this.remoteHttp.invoke<unknown, TInput>(channel, token, data, requestId);
        return this.localIpc.invoke<TOutput, { report: unknown; filters: TInput | undefined }>(
          preparedChannel,
          undefined,
          { report, filters: data }
        );
      }
      return this.remoteHttp.invoke<TOutput, TInput>(channel, token, data, requestId);
    }

    return this.localIpc.invoke<TOutput, TInput>(channel, token, data, requestId);
  }
}

export const apiClient = new ApiClient();

export async function invokeApi<TOutput, TInput = unknown>(
  channel: string,
  token?: string,
  data?: TInput,
  requestId?: string
): Promise<TOutput> {
  return apiClient.invoke<TOutput, TInput>(channel, token, data, requestId);
}

export async function invokeLocalApi<TOutput, TInput = unknown>(
  channel: string,
  data?: TInput
): Promise<TOutput> {
  return new LocalIpcApiClient().invoke<TOutput, TInput>(channel, undefined, data);
}
