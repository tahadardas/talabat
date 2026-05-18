import { join } from "node:path";
import { app, BrowserWindow, clipboard, ipcMain } from "electron";
import type { DeviceLockVerificationResult } from "./deviceLock";

let currentSupportInfo = "";

export function registerLockedWindowHandlers(): void {
  ipcMain.removeHandler("deviceLock.copySupportInfo");
  ipcMain.handle("deviceLock.copySupportInfo", () => {
    clipboard.writeText(currentSupportInfo);
    return { ok: true, data: true };
  });

  ipcMain.removeHandler("deviceLock.quit");
  ipcMain.handle("deviceLock.quit", () => {
    app.quit();
    return { ok: true, data: true };
  });
}

export function createLockedWindow(result: DeviceLockVerificationResult, preloadPath: string): BrowserWindow {
  registerLockedWindowHandlers();
  currentSupportInfo = result.supportInfo;

  const window = new BrowserWindow({
    width: 720,
    height: 420,
    resizable: false,
    maximizable: false,
    minimizable: false,
    title: "تم قفل البرنامج",
    backgroundColor: "#f8fafc",
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      devTools: false
    }
  });

  window.setMenu(null);
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.on("closed", () => {
    app.quit();
  });

  void window.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(buildLockedHtml(result))}`);
  return window;
}

function buildLockedHtml(result: DeviceLockVerificationResult): string {
  const message =
    result.failure?.code === "DATABASE_WITHOUT_LOCK"
      ? "تم العثور على قاعدة بيانات موجودة بدون ملفات قفل صالحة. لا يمكن تشغيل البرنامج لحماية البيانات ومنع النقل غير المصرح."
      : "تم اكتشاف أن هذه النسخة نُقلت إلى جهاز آخر أو تم تغيير اللوحة الأم أو الهارد الأساسي. هذه النسخة مرتبطة بالجهاز الذي تم تشغيلها عليه أول مرة.";

  return `
<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <title>تم قفل البرنامج</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #f8fafc;
      color: #0f172a;
      font-family: "Segoe UI", Tahoma, Arial, sans-serif;
    }
    main {
      width: min(640px, calc(100vw - 40px));
      border: 1px solid #fecaca;
      background: #fff;
      border-radius: 10px;
      padding: 26px;
      box-shadow: 0 24px 60px rgba(15, 23, 42, 0.12);
    }
    h1 {
      margin: 0 0 12px;
      color: #991b1b;
      font-size: 26px;
      font-weight: 900;
    }
    p {
      margin: 0;
      color: #334155;
      font-size: 15px;
      font-weight: 700;
      line-height: 1.9;
    }
    .actions {
      display: flex;
      gap: 10px;
      margin-top: 24px;
      justify-content: flex-start;
    }
    button {
      height: 38px;
      border-radius: 7px;
      border: 1px solid #cbd5e1;
      background: #fff;
      color: #0f172a;
      padding: 0 16px;
      font-weight: 900;
      cursor: pointer;
    }
    button.primary {
      border-color: #991b1b;
      background: #991b1b;
      color: #fff;
    }
    .hint {
      margin-top: 14px;
      color: #64748b;
      font-size: 12px;
      font-weight: 700;
    }
  </style>
</head>
<body>
  <main>
    <h1>تم قفل البرنامج</h1>
    <p>${escapeHtml(message)}</p>
    <div class="actions">
      <button class="primary" id="close">إغلاق البرنامج</button>
      <button id="copy">نسخ معلومات الجهاز للدعم الفني</button>
    </div>
    <div class="hint" id="status"></div>
  </main>
  <script>
    const status = document.getElementById("status");
    document.getElementById("close").addEventListener("click", async () => {
      await window.readyMixApi.invoke("deviceLock.quit");
    });
    document.getElementById("copy").addEventListener("click", async () => {
      await window.readyMixApi.invoke("deviceLock.copySupportInfo");
      status.textContent = "تم نسخ معلومات الجهاز.";
    });
  </script>
</body>
</html>
`;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    switch (character) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      case "'":
        return "&#39;";
      default:
        return character;
    }
  });
}

export function getLockedWindowPreloadPath(currentDirectory: string): string {
  return join(currentDirectory, "../preload/index.js");
}
