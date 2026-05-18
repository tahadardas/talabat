import { contextBridge, ipcRenderer } from "electron";

export interface ApiEnvelope<T = unknown> {
  token?: string;
  data?: T;
}

export interface ApiSuccess<T> {
  ok: true;
  data: T;
}

export interface ApiFailure {
  ok: false;
  error: {
    code: string;
    message: string;
  };
}

export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;

const api = {
  invoke<TOutput, TInput = unknown>(channel: string, envelope: ApiEnvelope<TInput> = {}): Promise<ApiResponse<TOutput>> {
    return ipcRenderer.invoke(channel, envelope) as Promise<ApiResponse<TOutput>>;
  }
};

contextBridge.exposeInMainWorld("readyMixApi", api);

export type ReadyMixApi = typeof api;
