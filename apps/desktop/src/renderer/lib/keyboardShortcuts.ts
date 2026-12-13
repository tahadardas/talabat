import type { PageKey } from "./pageAccess";

export type AppShortcutCommand =
  | { type: "navigate"; page: PageKey }
  | { type: "focus-search" }
  | { type: "create-record" }
  | { type: "show-help" };

const numberedPages: Readonly<Record<string, PageKey>> = {
  "1": "dashboard",
  "2": "orders",
  "3": "customers",
  "4": "projects",
  "5": "vehicles",
  "6": "cement",
  "7": "maintenance",
  "8": "fleet-assets",
  "9": "accountant"
};

export interface ShortcutKeyInput {
  key: string;
  code?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
  repeat?: boolean;
  isEditing?: boolean;
  hasOpenDialog?: boolean;
}

// Arabic and other non-Latin layouts produce localized `event.key` values
// (e.g. "ن" for the K key). The physical `event.code` keeps shortcuts working
// regardless of the active keyboard layout.
function normalizeShortcutKey(key: string, code?: string): string {
  if (code) {
    const letter = /^Key([A-Z])$/.exec(code);
    if (letter?.[1]) return letter[1].toLowerCase();
    const digit = /^(?:Digit|Numpad)(\d)$/.exec(code);
    if (digit?.[1]) return digit[1];
    if (code === "Comma") return ",";
    if (code === "Slash") return "/";
  }
  return key.toLowerCase();
}

export function resolveAppShortcut(input: ShortcutKeyInput): AppShortcutCommand | null {
  const key = normalizeShortcutKey(input.key, input.code);
  const primary = Boolean(input.ctrlKey || input.metaKey);

  if (input.repeat || input.hasOpenDialog) return null;
  if (key === "f1" || (primary && key === "/")) return { type: "show-help" };
  if (primary && !input.shiftKey && !input.altKey && key === "k") return { type: "focus-search" };
  if (input.isEditing) return null;

  if (primary && !input.shiftKey && !input.altKey && numberedPages[key]) {
    return { type: "navigate", page: numberedPages[key] };
  }
  if (primary && !input.shiftKey && !input.altKey && key === "n") return { type: "create-record" };
  if (primary && input.shiftKey && !input.altKey && key === "u") return { type: "navigate", page: "users" };
  if (primary && !input.shiftKey && !input.altKey && key === ",") return { type: "navigate", page: "settings" };

  return null;
}

export function isEditableShortcutTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

export const APP_SHORTCUT_EVENT = "ready-mix:create-record";
