# Ready Mix Talabat Installer And Device Lock

## Build Commands

From the repository root:

```bash
pnpm install
pnpm desktop:dist
```

Useful commands:

- `pnpm desktop:dev`: run the Electron app in development.
- `pnpm desktop:build`: build the desktop app output.
- `pnpm desktop:pack`: create an unpacked Windows app directory.
- `pnpm desktop:dist`: create Windows installer artifacts.

The Windows artifacts are written under:

```text
apps/desktop/dist/
```

The configured Windows targets are:

- NSIS setup installer: `ReadyMixTalabat-<version>-nsis-x64.exe`
- Portable executable: `ReadyMixTalabat-<version>-portable-x64.exe`

The packaged app includes the Electron runtime and native dependencies, so target machines do not need Node.js, pnpm, Python, SQLite CLI, or development tools.

## Database Location

The application never stores the operational database inside `Program Files` or next to the executable.

The production (installed) database path is:

```text
D:\ReadyMixData\database.sqlite
```

On startup the packaged app creates `D:\ReadyMixData` if it is missing. The very first time this happens, if no production database exists but an older database does (`AppData\Roaming\ReadyMixTalabat\database.sqlite` or the legacy `ready_mix.sqlite`), the app copies it once to the production path, including any `-wal`/`-shm` sidecar files. Source files are never deleted, and an existing production database is never overwritten.

The migration is strictly one-time: after it has run (or after the production database is first seen), the app writes `AppData\Roaming\ReadyMixTalabat\.database-migrated`. Deleting `D:\ReadyMixData\database.sqlite` afterwards creates a fresh empty database (the first-run setup screen appears) and never resurrects the AppData copy. To force a re-migration deliberately, delete both the production database and the `.database-migrated` marker while the app is closed.

If the `D:` drive is unavailable, the app falls back to `C:\Users\<User>\AppData\Roaming\ReadyMixTalabat\database.sqlite` so the operator can still work.

Development builds keep using `app.getPath("userData")`.

Existing databases are never overwritten by startup, repair, update, or reinstall.

For older local builds that used `ready_mix.sqlite`, the app copies that file once to `database.sqlite` if `database.sqlite` does not exist. The legacy file is not deleted.

## Initial Database

On a true fresh install, the app creates the database by running migrations and production seed logic.

The initial database contains:

- schema and migrations
- company settings required to run
- permissions and roles
- document counters
- the default print template

It does not contain a default admin account. On first launch with an empty database the app shows a first-run setup screen where the operator creates the administrator username and password. There is no built-in `admin`/`admin123` credential in production.

It does not contain:

- orders
- delivery tickets
- customers
- projects
- vehicles
- drivers
- mixtures
- default concrete grades in production mode
- demo or previous user data

Default login:

There is no default login. On first launch with an empty database the app shows a first-run setup screen where the operator creates the administrator username and password (minimum 8 characters). The setup screen closes permanently as soon as the first user exists.

If the production database file is deleted, the app creates a fresh database and shows the same first-run setup screen again. Existing databases migrated from `AppData` keep their users, so the setup screen does not appear for them.

## Reinstall And Repair Behavior

Running the setup again acts as repair/update for the app binaries. It must not delete or replace user data.

The following files and folders are preserved:

- `database.sqlite` (and `D:\ReadyMixData\database.sqlite` in production)
- `settings.json`
- `runtime-config.json`
- `recovery.key.protected` (Windows-DPAPI encrypted recovery key)
- `backups`
- `.device.lock`
- `app_device_lock`
- Windows Registry device lock
- logs, unless a future explicit cleanup option is added

Uninstall also does not delete user data by default. The installer config sets `deleteAppDataOnUninstall` to `false`.

## Device Lock Layers

The device lock is created automatically on first real launch. There is no activation key, license generator, bypass button, or reset button.

The lock is stored in three layers:

1. Hidden file:

```text
C:\ProgramData\ReadyMixTalabat\.device.lock
```

Fallback:

```text
C:\Users\<User>\AppData\Roaming\ReadyMixTalabat\.device.lock
```

2. SQLite table:

```text
app_device_lock
```

3. Windows Registry:

```text
HKLM\Software\ReadyMixTalabat\DeviceLock
```

Fallback:

```text
HKCU\Software\ReadyMixTalabat\DeviceLock
```

## Hardware Fingerprint

The lock reads and normalizes these Windows hardware values:

- motherboard serial
- BIOS UUID or BIOS serial
- system drive volume serial
- Windows Machine GUID

Normalization:

- trim
- uppercase
- collapse repeated spaces
- ignore generic values such as `TO BE FILLED BY O.E.M`, `DEFAULT STRING`, `UNKNOWN`, and `NONE`

Raw serials are never stored. Only SHA-256 hashes are stored.

The app opens only when the stored fingerprint matches the current device. Changing RAM, GPU, or network adapters is not part of the lock. Changing motherboard or system drive locks the app.

## Missing Or Conflicting Layers

If one layer is missing and the remaining layers agree with the current machine, the app repairs the missing layer.

Examples:

- deleted `.device.lock`: rebuilt from database or registry
- deleted registry value: rebuilt from file or database
- deleted `app_device_lock`: rebuilt from file or registry

If layers contradict each other, the app locks.

If all lock layers are missing but `database.sqlite` exists, the app locks and shows:

```text
تم العثور على قاعدة بيانات موجودة بدون ملفات قفل صالحة. لا يمكن تشغيل البرنامج لحماية البيانات ومنع النقل غير المصرح.
```

This prevents treating a copied database as a fresh install.

If there is no database and no lock layer, the launch is treated as a true fresh install. The app creates an empty database and creates a new device lock.

## Lock Screen

When verification fails, the main UI does not open. A small locked window appears with:

- `تم قفل البرنامج`
- an Arabic explanation
- `إغلاق البرنامج`
- `نسخ معلومات الجهاز للدعم الفني`

The copied support information contains hashes and status only, not raw hardware serials.

## Security Notes

In packaged production builds:

- `contextIsolation` is enabled
- `nodeIntegration` is disabled
- DevTools are disabled
- the device lock runs only in the Electron main process before the main window opens
- raw hardware identifiers are not printed to logs

## Limitations

This is a local hardware lock, not a licensing server. A determined attacker with administrative access can attempt to tamper with local files, registry, or binaries. The multi-layer design raises the bar, detects inconsistent layers, repairs accidental single-layer deletion, and prevents simple database copying between devices.

The system drive value currently uses the Windows system volume serial because it is reliably readable without requiring administrator privileges. Reformatting or replacing the system drive is treated as a device change.
