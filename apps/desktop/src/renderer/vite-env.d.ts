/// <reference types="vite/client" />

import type { ReadyMixApi } from "../preload";

declare global {
  interface Window {
    readyMixApi: ReadyMixApi;
  }
}
