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

The production database path is:

```text
C:\Users\<User>\AppData\Roaming\ReadyMixTalabat\database.sqlite
```

The app uses `app.getPath("userData")` and creates `database.sqlite` only if it does not already exist. Existing databases are never overwritten by startup, repair, update, or reinstall.

For older local builds that used `ready_mix.sqlite`, the app copies that file once to `database.sqlite` if `database.sqlite` does not exist. The legacy file is not deleted.

## Initial Database

On a true fresh install, the app creates the database by running migrations and production seed logic.

The initial database contains:

- schema and migrations
- company settings required to run
- permissions, roles, and the default admin user
- document counters
- the default print template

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

```text
username: admin
password: admin123
```

The current auth model does not yet include a forced first-login password-change workflow, so the installer does not add one to avoid changing business behavior.

## Reinstall And Repair Behavior

Running the setup again acts as repair/update for the app binaries. It must not delete or replace user data.

The following files and folders are preserved:

- `database.sqlite`
- `settings.json`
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
