import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DatabaseContext } from "@ready-mix/db";
import type { AppService } from "./appService";

const handle = vi.fn();

vi.mock("electron", () => ({
  app: { relaunch: vi.fn(), exit: vi.fn(), getPath: vi.fn(() => "") },
  clipboard: { writeText: vi.fn() },
  dialog: {},
  ipcMain: { handle },
  shell: { openPath: vi.fn() }
}));

describe("fleet local IPC registration", () => {
  beforeEach(() => {
    handle.mockClear();
  });

  it("registers every fleet channel used by the renderer", async () => {
    const { registerIpcHandlers } = await import("./ipc");
    registerIpcHandlers({} as AppService, "D:\\test\\database.sqlite", {} as DatabaseContext);

    const registered = new Set(handle.mock.calls.map(([channel]) => channel as string));
    expect(registered.size).toBeGreaterThan(0);
    expect([...registered]).toEqual(
      expect.arrayContaining([
        "fleet.vehicles",
        "fleet.parts",
        "fleet.parts.create",
        "fleet.parts.remove",
        "fleet.maintenance",
        "fleet.maintenance.create",
        "fleet.fuel.ledger",
        "fleet.fuel.save",
        "fleet.fuel.report"
      ])
    );
  }, 20_000);
});
