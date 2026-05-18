import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { app, BrowserWindow } from "electron";
import { closeDatabaseContext, createDatabaseContext, seedDatabase, type DatabaseContext } from "@ready-mix/db";
import { getFallbackLockPath, getProgramDataLockPath, prepareDatabaseLocation } from "./appPaths";
import { AppService } from "./appService";
import { createNodeDeviceLockStorage, verifyDeviceLock } from "./deviceLock";
import { registerIpcHandlers } from "./ipc";
import { LanHttpApiServer } from "./lanServer";
import { createLockedWindow, getLockedWindowPreloadPath } from "./lockedWindow";
import { RuntimeConfigStore } from "./runtimeConfig";

app.setName("ReadyMixTalabat");

let mainWindow: BrowserWindow | null = null;
let lanServer: LanHttpApiServer | null = null;
let databaseContext: DatabaseContext | null = null;
const currentDirectory = dirname(fileURLToPath(import.meta.url));

function resolveAppIconPath(): string | undefined {
  const candidates = [
    join(currentDirectory, "assets/logo.png"),
    resolve(process.cwd(), "logo.png"),
    resolve(process.cwd(), "../../logo.png"),
    resolve(process.cwd(), "../logo.png")
  ];

  return candidates.find((candidate) => existsSync(candidate));
}

function createWindow(): void {
  const icon = resolveAppIconPath();
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1180,
    minHeight: 720,
    title: "Ready Mix ERP",
    icon,
    backgroundColor: "#f7f9fc",
    webPreferences: {
      preload: join(currentDirectory, "../preload/index.js"),
      contextIsolation: true,
      nodeIntegration: false,
      devTools: !app.isPackaged
    }
  });

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  if (app.isPackaged) {
    mainWindow.webContents.on("devtools-opened", () => {
      mainWindow?.webContents.closeDevTools();
    });
  }

  if (process.env.ELECTRON_RENDERER_URL) {
    void mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    void mainWindow.loadFile(join(currentDirectory, "../renderer/index.html"));
  }
}

app.whenReady().then(async () => {
  const databaseLocation = prepareDatabaseLocation();
  const databasePath = databaseLocation.databasePath;
  const context = createDatabaseContext(databasePath);
  databaseContext = context;
  seedDatabase(context, { includeConcreteGradeDefaults: false });

  const lockResult = await verifyDeviceLock({
    databaseExistedAtStartup: databaseLocation.databaseExistedAtStartup,
    appVersion: app.getVersion(),
    storage: createNodeDeviceLockStorage({
      sqlite: context.sqlite,
      programDataLockPath: getProgramDataLockPath(),
      fallbackLockPath: getFallbackLockPath()
    })
  });

  if (!lockResult.ok) {
    createLockedWindow(lockResult, getLockedWindowPreloadPath(currentDirectory));
    return;
  }

  const service = new AppService(context, process.env.JWT_SECRET ?? "local-ready-mix-development-secret");
  const runtimeStore = new RuntimeConfigStore(app.getPath("userData"));
  lanServer = new LanHttpApiServer(service);
  const runtimeConfig = runtimeStore.getConfig();
  if (runtimeConfig.mode === "SERVER") {
    try {
      await lanServer.start(runtimeConfig.serverPort);
    } catch (error) {
      console.error("Failed to start LAN server", error);
    }
  }

  registerIpcHandlers(service, databasePath, context, { store: runtimeStore, lanServer });
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("before-quit", () => {
  void lanServer?.stop();
  if (databaseContext) {
    closeDatabaseContext(databaseContext);
    databaseContext = null;
  }
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
