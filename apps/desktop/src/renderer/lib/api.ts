import type { ApiResponse } from "../../preload";

export interface AppApiClient {
  invoke<TOutput, TInput = unknown>(channel: string, token?: string, data?: TInput): Promise<TOutput>;
}

export class LocalIpcApiClient implements AppApiClient {
  public async invoke<TOutput, TInput = unknown>(channel: string, token?: string, data?: TInput): Promise<TOutput> {
    const response = (await window.readyMixApi.invoke<TOutput, TInput>(channel, { token, data })) as ApiResponse<TOutput>;
    return unwrapApiResponse(response);
  }
}

export class RemoteHttpApiClient implements AppApiClient {
  public constructor(private readonly baseUrl: string) {}

  public async invoke<TOutput, TInput = unknown>(channel: string, token?: string, data?: TInput): Promise<TOutput> {
    let httpResponse: Response;
    try {
      httpResponse = await fetch(`${this.normalizedBaseUrl()}/api/invoke`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ channel, token, data })
      });
    } catch {
      throw new Error("السيرفر غير متاح");
    }

    if (!httpResponse.ok) {
      throw new Error(httpResponse.status === 401 ? "بيانات الدخول غير صحيحة" : "تعذر تنفيذ الطلب على السيرفر");
    }

    const response = (await httpResponse.json()) as ApiResponse<TOutput>;
    return unwrapApiResponse(response);
  }

  private normalizedBaseUrl(): string {
    return this.baseUrl.replace(/\/+$/, "");
  }
}

let activeApiClient: AppApiClient = new LocalIpcApiClient();

export function setAppApiClient(client: AppApiClient): void {
  activeApiClient = client;
}

export function getAppApiClient(): AppApiClient {
  return activeApiClient;
}

export async function invokeApi<TOutput, TInput = unknown>(
  channel: string,
  token?: string,
  data?: TInput
): Promise<TOutput> {
  return activeApiClient.invoke<TOutput, TInput>(channel, token, data);
}

function unwrapApiResponse<TOutput>(response: ApiResponse<TOutput>): TOutput {
  if (!response.ok) {
    throw new Error(response.error.message);
  }
  return response.data;
}
