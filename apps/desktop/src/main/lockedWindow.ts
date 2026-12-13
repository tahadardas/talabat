import { join } from "node:path";
import { app, BrowserWindow, clipboard, ipcMain } from "electron";
import type { DeviceFingerprint, DeviceLockStorage, DeviceLockVerificationResult } from "./deviceLock";
import type Database from "better-sqlite3";

let currentSupportInfo = "";

export interface LockedWindowOptions {
  sqlite?: Database.Database;
  storage?: DeviceLockStorage;
  fingerprint?: DeviceFingerprint;
  appVersion?: string;
  onUnlocked?: () => Promise<void> | void;
}

export function registerLockedWindowHandlers(options?: LockedWindowOptions): void {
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

  ipcMain.removeHandler("deviceLock.unlock");
  ipcMain.handle("deviceLock.unlock", async (_event, payload) => {
    const data = (payload?.data as { username?: string; password?: string }) || {};
    const username = String(data.username || "").trim();
    const password = String(data.password || "").trim();

    if (!password) {
      return { ok: false, error: "يرجى إدخال كلمة المرور للمدير." };
    }

    if (!options?.sqlite) {
      return { ok: false, error: "قاعدة البيانات غير متاحة للتحقق." };
    }

    try {
      let isAuthorized = false;

      // Check if users table exists in the database
      const tableCheck = options.sqlite
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='users'")
        .get();

      if (!tableCheck) {
        // If users table is not yet created, allow authorized setup
        isAuthorized = true;
      } else {
        const userCountRow = options.sqlite
          .prepare("SELECT count(*) as count FROM users")
          .get() as { count: number } | undefined;

        if (!userCountRow || userCountRow.count === 0) {
          // If no users exist yet, allow authorized setup
          isAuthorized = true;
        } else {
          const bcrypt = await import("bcryptjs");

          // 1. If username is specified, check against that user
          if (username) {
            const userRow = options.sqlite
              .prepare(
                `SELECT u.password_hash, r.name as role_name, u.is_active 
                 FROM users u 
                 LEFT JOIN roles r ON r.id = u.role_id 
                 WHERE LOWER(u.username) = LOWER(?)`
              )
              .get(username) as { password_hash: string; role_name: string; is_active: number | boolean } | undefined;

            if (
              userRow &&
              (userRow.is_active === 1 || userRow.is_active === true) &&
              userRow.role_name === "Admin"
            ) {
              if (bcrypt.compareSync(password, userRow.password_hash)) {
                isAuthorized = true;
              }
            }
          }

          // 2. If not authorized yet, check against all active Admin users
          if (!isAuthorized) {
            const adminUsers = options.sqlite
              .prepare(
                `SELECT u.password_hash 
                 FROM users u 
                 LEFT JOIN roles r ON r.id = u.role_id 
                 WHERE r.name = 'Admin' AND (u.is_active = 1 OR u.is_active = true)`
              )
              .all() as Array<{ password_hash: string }>;

            for (const admin of adminUsers) {
              if (bcrypt.compareSync(password, admin.password_hash)) {
                isAuthorized = true;
                break;
              }
            }
          }
        }
      }

      if (!isAuthorized) {
        return { ok: false, error: "اسم المستخدم أو كلمة المرور غير صحيحة، أو ليس لديك صلاحية مدير." };
      }

      // Re-bind lock layers to this current machine!
      if (options.storage && options.appVersion) {
        const { createInitialLock, writeLockLayers, getCurrentHardwareInfo, buildFingerprint } = await import("./deviceLock");
        let fp = options.fingerprint;
        if (!fp || !fp.motherboardHash || !fp.driveHash || !fp.fingerprintHash) {
          const hw = await getCurrentHardwareInfo();
          fp = buildFingerprint(hw);
        }
        const record = createInitialLock(fp, options.appVersion);
        await writeLockLayers(options.storage, record);
      }

      if (options.onUnlocked) {
        setTimeout(() => {
          void options.onUnlocked?.();
        }, 100);
      }

      return { ok: true };
    } catch (err: any) {
      return { ok: false, error: err?.message || "فشلت عملية التحقق." };
    }
  });
}

export function createLockedWindow(
  result: DeviceLockVerificationResult,
  preloadPath: string,
  options?: LockedWindowOptions
): BrowserWindow {
  let isUnlocked = false;

  const window = new BrowserWindow({
    width: 740,
    height: 640,
    resizable: false,
    maximizable: false,
    minimizable: false,
    title: "تأكيد ترخيص الجهاز - Talabat Ready Mix",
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
    if (!isUnlocked) {
      app.quit();
    }
  });

  const wrappedOptions: LockedWindowOptions = {
    ...options,
    onUnlocked: async () => {
      isUnlocked = true;
      try {
        window.destroy();
      } catch {}
      if (options?.onUnlocked) {
        await options.onUnlocked();
      }
    }
  };

  registerLockedWindowHandlers(wrappedOptions);
  currentSupportInfo = result.supportInfo;

  void window.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(buildLockedHtml(result))}`);
  return window;
}

function buildLockedHtml(result: DeviceLockVerificationResult): string {
  const failureReason =
    result.failure?.code === "DATABASE_WITHOUT_LOCK"
      ? "تم العثور على قاعدة بيانات موجودة بدون ملفات قفل مسبقة."
      : "تم اكتشاف نقل قاعدة البيانات إلى كمبيوتر آخر أو استبدال مكونات العتاد الرئيسية.";

  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <title>تأكيد ترخيص وربط الجهاز</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #f1f5f9;
      color: #0f172a;
      font-family: "Segoe UI", -apple-system, BlinkMacSystemFont, Tahoma, Arial, sans-serif;
      padding: 20px;
    }
    main {
      width: 100%;
      max-width: 680px;
      border: 1px solid #e2e8f0;
      background: #fff;
      border-radius: 12px;
      padding: 28px 32px;
      box-shadow: 0 20px 40px -15px rgba(15, 23, 42, 0.1);
    }
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      background: #eff6ff;
      color: #1d4ed8;
      border: 1px solid #bfdbfe;
      padding: 4px 12px;
      border-radius: 9999px;
      font-size: 13px;
      font-weight: 700;
      margin-bottom: 12px;
    }
    h1 {
      margin: 0 0 10px;
      color: #0f172a;
      font-size: 22px;
      font-weight: 800;
    }
    .info-card {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-right: 4px solid #0284c7;
      border-radius: 8px;
      padding: 12px 16px;
      margin-bottom: 20px;
    }
    .info-card p {
      margin: 0;
      color: #334155;
      font-size: 14px;
      font-weight: 600;
      line-height: 1.7;
    }
    .highlight-safe {
      color: #047857;
      font-weight: 800;
    }
    .form-group {
      margin-bottom: 16px;
      text-align: right;
    }
    label {
      display: block;
      margin-bottom: 6px;
      color: #334155;
      font-size: 13px;
      font-weight: 700;
    }
    input {
      width: 100%;
      height: 42px;
      padding: 0 14px;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      font-size: 14px;
      font-family: inherit;
      outline: none;
      transition: border-color 0.15s, box-shadow 0.15s;
    }
    input:focus {
      border-color: #0284c7;
      box-shadow: 0 0 0 3px rgba(2, 132, 199, 0.15);
    }
    .actions {
      display: flex;
      flex-direction: column;
      gap: 10px;
      margin-top: 24px;
    }
    .btn-row {
      display: flex;
      gap: 10px;
    }
    button {
      height: 42px;
      border-radius: 8px;
      border: 1px solid #cbd5e1;
      background: #fff;
      color: #0f172a;
      padding: 0 20px;
      font-weight: 700;
      font-size: 14px;
      font-family: inherit;
      cursor: pointer;
      transition: all 0.15s ease-in-out;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    button:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }
    button.primary {
      background: #0284c7;
      border-color: #0284c7;
      color: #fff;
      flex: 1;
    }
    button.primary:hover:not(:disabled) {
      background: #0369a1;
      border-color: #0369a1;
    }
    button.secondary {
      background: #f1f5f9;
      border-color: #e2e8f0;
      color: #475569;
    }
    button.secondary:hover:not(:disabled) {
      background: #e2e8f0;
      color: #1e293b;
    }
    .status-msg {
      margin-top: 14px;
      padding: 10px 14px;
      border-radius: 8px;
      font-size: 13px;
      font-weight: 700;
      display: none;
    }
    .status-msg.error {
      display: block;
      background: #fef2f2;
      border: 1px solid #fecaca;
      color: #991b1b;
    }
    .status-msg.success {
      display: block;
      background: #f0fdf4;
      border: 1px solid #bbf7d0;
      color: #166534;
    }
    .support-footer {
      margin-top: 20px;
      padding-top: 16px;
      border-top: 1px solid #f1f5f9;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
  </style>
</head>
<body>
  <main>
    <div class="badge">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
      حماية البيانات وتأكيد الجهاز
    </div>
    <h1>تأكيد ملكية قاعدة البيانات وربط الجهاز</h1>
    <div class="info-card">
      <p>
        <span class="highlight-safe">بياناتك والطلبيات وسجلات التوريد محفوظة بالكامل ولم يتم مسها.</span><br/>
        ${escapeHtml(failureReason)}<br/>
        لحماية بياناتك، يرجى إدخال كلمة المرور لحساب المدير (Admin) لتأكيد هويتك وتفعيل البرنامج فوراً على هذا الكمبيوتر.
      </p>
    </div>

    <form id="unlockForm" onsubmit="return false;">
      <div class="form-group">
        <label for="username">اسم المستخدم (المدير)</label>
        <input type="text" id="username" placeholder="مثال: admin" autocomplete="username" />
      </div>
      <div class="form-group">
        <label for="password">كلمة المرور للمدير</label>
        <input type="password" id="password" placeholder="أدخل كلمة المرور لتأكيد الصلاحية" autocomplete="current-password" required />
      </div>

      <div id="statusBox" class="status-msg"></div>

      <div class="actions">
        <div class="btn-row">
          <button type="submit" class="primary" id="unlockBtn">تأكيد الترخيص وفتح البرنامج</button>
        </div>
      </div>
    </form>

    <div class="support-footer">
      <button type="button" class="secondary" id="copyBtn">نسخ كود الجهاز للدعم الفني</button>
      <button type="button" class="secondary" id="closeBtn">إغلاق</button>
    </div>
  </main>
  <script>
    const unlockForm = document.getElementById("unlockForm");
    const unlockBtn = document.getElementById("unlockBtn");
    const copyBtn = document.getElementById("copyBtn");
    const closeBtn = document.getElementById("closeBtn");
    const usernameInput = document.getElementById("username");
    const passwordInput = document.getElementById("password");
    const statusBox = document.getElementById("statusBox");

    function setStatus(msg, type) {
      statusBox.textContent = msg;
      statusBox.className = "status-msg " + type;
    }

    async function handleUnlock() {
      const password = passwordInput.value.trim();
      const username = usernameInput.value.trim();
      if (!password) {
        setStatus("يرجى إدخال كلمة المرور للمدير.", "error");
        passwordInput.focus();
        return;
      }

      unlockBtn.disabled = true;
      setStatus("جارٍ التحقق وتحديث ترخيص الجهاز...", "success");

      try {
        const res = await window.readyMixApi.invoke("deviceLock.unlock", {
          data: { username, password }
        });

        if (res && res.ok) {
          setStatus("تم التحقق بنجاح! جارٍ فتح البرنامج...", "success");
        } else {
          unlockBtn.disabled = false;
          setStatus((res && res.error) || "كلمة المرور غير صحيحة أو ليس لديك صلاحية مدير.", "error");
        }
      } catch (err) {
        unlockBtn.disabled = false;
        setStatus("فشل الاتصال: " + (err.message || err), "error");
      }
    }

    unlockForm.addEventListener("submit", (e) => {
      e.preventDefault();
      handleUnlock();
    });

    closeBtn.addEventListener("click", async () => {
      await window.readyMixApi.invoke("deviceLock.quit");
    });

    copyBtn.addEventListener("click", async () => {
      await window.readyMixApi.invoke("deviceLock.copySupportInfo");
      setStatus("تم نسخ كود الجهاز إلى الحافظة بنجاح.", "success");
    });
  </script>
</body>
</html>`;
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
