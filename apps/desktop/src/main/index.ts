import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { app, BrowserWindow, powerMonitor, safeStorage } from "electron";
import { closeDatabaseContext, createDatabaseContext, seedDatabase, type DatabaseContext } from "@ready-mix/db";
import { getFallbackLockPath, getProgramDataLockPath, prepareDatabaseLocation, productionDatabaseDir } from "./appPaths";
import { AppService } from "./appService";
import { createNodeDeviceLockStorage, verifyDeviceLock } from "./deviceLock";
import { registerIpcHandlers } from "./ipc";
import { LanHttpApiServer } from "./lanServer";
import { createLanDiscoveryService, registerLanDiscoveryIpc } from "./lanDiscovery";
import { createLockedWindow, getLockedWindowPreloadPath } from "./lockedWindow";
import { RuntimeConfigStore } from "./runtimeConfig";
import type { RuntimeMode } from "./runtimeConfig";
import { RecoveryKeyStore, createSafeStorageProtector, dpapiProtector } from "./recoveryKeyStore";
import { BackupScheduler } from "./backupScheduler";
import { CentralLogger } from "./logger";

app.setName("Talabat Ready Mix");
// Native date and number inputs must show English digits even on an Arabic Windows.
app.commandLine.appendSwitch("lang", "en-GB");
// Prevent Chromium Private Network Access (PNA) blocks on LAN requests:
app.commandLine.appendSwitch(
  "disable-features",
  "BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights,PrivateNetworkAccessRespectPreflightResults"
);

// Keep the original data folder so existing installations retain their
// database, backups, runtime config, and device-lock fallback.
// TALABAT_USER_DATA_DIR lets automated runs use a throwaway profile so they
// never read or write the operator's real data.
const userDataOverride = process.env.TALABAT_USER_DATA_DIR?.trim();
app.setPath("userData", userDataOverride || join(app.getPath("appData"), "ReadyMixTalabat"));

let mainWindow: BrowserWindow | null = null;
let lanServer: LanHttpApiServer | null = null;
let databaseContext: DatabaseContext | null = null;
let databasePath = "";
let runtimeStoreRef: RuntimeConfigStore | null = null;
let recoveryKeysRef: RecoveryKeyStore | null = null;
let backupScheduler: BackupScheduler | null = null;
let activeMode: RuntimeMode = "UNSET";
const currentDirectory = dirname(fileURLToPath(import.meta.url));

function resolveAppIconPath(): string | undefined {
  const candidates = [
    join(process.resourcesPath, "brand/ready-mix-logo.png"),
    resolve(process.cwd(), "build/ready-mix-logo.png"),
    resolve(process.cwd(), "logo.png"),
    resolve(process.cwd(), "../../logo.png"),
    resolve(process.cwd(), "../logo.png")
  ];

  return candidates.find((candidate) => existsSync(candidate));
}

function readDefaultBrandLogoDataUrl(): string {
  const iconPath = resolveAppIconPath();
  if (!iconPath) return "";
  return `data:image/png;base64,${readFileSync(iconPath).toString("base64")}`;
}

function createWindow(): void {
  const icon = resolveAppIconPath();
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1180,
    minHeight: 720,
    title: "إدارة الخرسانة - Talabat Ready Mix",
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

// A second instance would open the same database and fight over the LAN port.
const hasSingleInstanceLock = app.requestSingleInstanceLock();
if (!hasSingleInstanceLock) {
  app.quit();
}
app.on("second-instance", () => {
  const window = mainWindow ?? BrowserWindow.getAllWindows()[0];
  if (!window) return;
  if (window.isMinimized()) window.restore();
  window.focus();
});

app.whenReady().then(async () => {
  if (!hasSingleInstanceLock) return;

  const databaseLocation = prepareDatabaseLocation(
    app.getPath("userData"),
    app.isPackaged ? process.env.READYMIX_PRODUCTION_DATA_DIR?.trim() || productionDatabaseDir : undefined
  );
  databasePath = databaseLocation.databasePath;
  const context = createDatabaseContext(databasePath);
  databaseContext = context;
  CentralLogger.initialize(context);

  process.on("uncaughtException", (error) => {
    CentralLogger.logError({
      errorCode: "UNCAUGHT_EXCEPTION",
      errorMessage: error.message,
      stackTrace: error.stack,
      module: "MAIN",
      severity: "CRITICAL"
    });
  });

  seedDatabase(context, { includeConcreteGradeDefaults: false, createDefaultAdmin: false });

  const storage = createNodeDeviceLockStorage({
    sqlite: context.sqlite,
    programDataLockPath: getProgramDataLockPath(),
    fallbackLockPath: getFallbackLockPath()
  });

  const lockResult = await verifyDeviceLock({
    databaseExistedAtStartup: databaseLocation.databaseExistedAtStartup,
    appVersion: app.getVersion(),
    storage
  });

  const startApplication = async (): Promise<void> => {
    const runtimeStore = new RuntimeConfigStore(app.getPath("userData"));
    runtimeStoreRef = runtimeStore;
    const recoveryKeys = new RecoveryKeyStore(
      app.getPath("userData"),
      runtimeStore,
      dpapiProtector,
      createSafeStorageProtector(safeStorage)
    );
    recoveryKeysRef = recoveryKeys;
    let jwtSecret = "";
    let runtimeConfig;
    try {
      runtimeConfig = runtimeStore.getConfig();
      if (app.isPackaged) {
        if (!runtimeConfig.jwtSecret || runtimeConfig.jwtSecret === "local-ready-mix-development-secret") {
          throw new Error("مفتاح الأمان غير صالح في بيئة الإنتاج.");
        }
        jwtSecret = runtimeConfig.jwtSecret;
      } else {
        jwtSecret = process.env.JWT_SECRET || runtimeConfig.jwtSecret || "local-ready-mix-development-secret";
      }
    } catch (error) {
      if (app.isPackaged) {
        const { dialog } = await import("electron");
        dialog.showErrorBox(
          "خطأ أمني حرج",
          "فشل تحميل أو إنشاء مفتاح أمان التشغيل الموثوق (JWT Secret).\nلا يمكن تشغيل البرنامج في بيئة الإنتاج بدون مفتاح أمان صالح لحماية الجلسات."
        );
        app.quit();
        return;
      } else {
        jwtSecret = "local-ready-mix-development-secret";
        runtimeConfig = { mode: "UNSET", serverPort: 3838, remoteUrl: "" };
      }
    }
    const configuredMode = runtimeConfig?.mode;
    activeMode =
      configuredMode === "SERVER" || configuredMode === "LOCAL" || configuredMode === "CLIENT"
        ? configuredMode
        : "UNSET";

    let recoveryKey = "";
    try {
      recoveryKey = recoveryKeys.getKey();
    } catch {
      if (app.isPackaged) {
        const { dialog } = await import("electron");
        dialog.showErrorBox(
          "خطأ في مفتاح الاسترجاع",
          "تعذر فك تشفير مفتاح الاسترجاع المحفوظ بمفتاح ويندوز على هذا الجهاز والحساب.\nأعد تشغيل الويندوز وحاول مجدداً. إذا استمرت المشكلة فقد تم حذف ملف recovery.key.protected عن طريق الخطأ."
        );
        app.quit();
        return;
      }
      recoveryKey = "";
    }

    const service = new AppService(context, jwtSecret, recoveryKey, {
      serverId: runtimeStore.getConfig().serverId,
      serverName: runtimeStore.getConfig().serverName,
      defaultBrandLogoDataUrl: readDefaultBrandLogoDataUrl()
    });
    service.getSearchRepository().ensureSearchIndex();
    lanServer = new LanHttpApiServer(service, runtimeStore);
    const discovery = createLanDiscoveryService();
    registerLanDiscoveryIpc(discovery);
    service.setServerInfo(runtimeStore.getConfig().serverId, runtimeStore.getConfig().serverName);
    service.subscribePairingRequests((request) => {
      for (const window of BrowserWindow.getAllWindows()) {
        if (!window.isDestroyed()) {
          window.webContents.send("pairing.requested", request);
        }
      }
    });
    if (runtimeConfig && runtimeConfig.mode === "SERVER") {
      try {
        await lanServer.start(runtimeConfig.serverPort);
      } catch (error) {
        const message = (error as Error).message;
        console.error("Failed to start LAN server:", message);
        const { dialog } = await import("electron");
        dialog.showErrorBox(
          "خطأ في تشغيل سيرفر الشبكة",
          `تعذر تشغيل سيرفر الشبكة الداخلية:\n${message}\n\nيعمل البرنامج الآن محلياً في هذه الجلسة فقط، وسيحاول تشغيل السيرفر من جديد عند فتحه في المرة القادمة.`
        );
      }
    }

    backupScheduler = new BackupScheduler({
      getMode: () => activeMode,
      getContext: () => databaseContext,
      getDatabasePath: () => databasePath,
      getPassword: () => recoveryKeysRef?.getKey() ?? ""
    });
    backupScheduler.start();

    registerIpcHandlers(service, databasePath, context, { store: runtimeStore, lanServer, recoveryKeys });
    createWindow();
  };

  if (!lockResult.ok) {
    createLockedWindow(lockResult, getLockedWindowPreloadPath(currentDirectory), {
      sqlite: context.sqlite,
      storage,
      fingerprint: lockResult.fingerprint,
      appVersion: app.getVersion(),
      onUnlocked: async () => {
        await startApplication();
      }
    });
    return;
  }

  await startApplication();

  powerMonitor.on("suspend", () => {
    console.log("[PowerMonitor] System is suspending / entering sleep.");
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.isDestroyed()) {
        win.webContents.send("system.powerChange", "suspend");
      }
    }
  });

  powerMonitor.on("resume", async () => {
    console.log("[PowerMonitor] System resumed from sleep / hibernation.");

    try {
      const { LanWorkerPool } = await import("./lanWorkerPool");
      LanWorkerPool.getInstance().reset();
    } catch (err) {
      console.warn("[PowerMonitor] Failed to reset LanWorkerPool:", err);
    }

    if (activeMode === "SERVER" && lanServer) {
      try {
        await lanServer.refreshNetworkOnResume();
      } catch (err) {
        console.warn("[PowerMonitor] Failed to refresh lanServer on resume:", err);
      }
    }

    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.isDestroyed()) {
        win.webContents.send("system.powerChange", "resume");
      }
    }
  });

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

let isQuitting = false;
app.on("before-quit", async (e) => {
  if (isQuitting) return;
  if (databaseContext && databasePath) {
    e.preventDefault();
    isQuitting = true;
    backupScheduler?.stop();
    try {
      if (activeMode === "CLIENT") {
        console.log("Skipping auto backup on close: client devices do not keep a backup-worthy database.");
      } else {
        const { BackupService } = await import("./backupService");
        const recoveryKey = recoveryKeysRef?.getKey() || undefined;
        await BackupService.runAutoBackupOnClose(databaseContext, databasePath, recoveryKey);
      }
    } catch (err) {
      console.error("Auto-backup on exit failed:", err);
    } finally {
      void lanServer?.stop();
      if (databaseContext) {
        closeDatabaseContext(databaseContext);
        databaseContext = null;
      }
      app.quit();
    }
  }
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
