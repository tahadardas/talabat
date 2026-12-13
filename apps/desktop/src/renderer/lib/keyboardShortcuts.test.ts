import { describe, expect, it } from "vitest";
import { resolveAppShortcut } from "./keyboardShortcuts";

describe("application keyboard shortcuts", () => {
  it("maps fast navigation keys", () => {
    expect(resolveAppShortcut({ key: "1", ctrlKey: true })).toEqual({ type: "navigate", page: "dashboard" });
    expect(resolveAppShortcut({ key: "8", ctrlKey: true })).toEqual({ type: "navigate", page: "fleet-assets" });
    expect(resolveAppShortcut({ key: "u", ctrlKey: true, shiftKey: true })).toEqual({ type: "navigate", page: "users" });
  });

  it("maps search, create, and help commands", () => {
    expect(resolveAppShortcut({ key: "k", ctrlKey: true })).toEqual({ type: "focus-search" });
    expect(resolveAppShortcut({ key: "n", ctrlKey: true })).toEqual({ type: "create-record" });
    expect(resolveAppShortcut({ key: "F1" })).toEqual({ type: "show-help" });
  });

  it("does not trigger work commands while the user is typing or a dialog is open", () => {
    expect(resolveAppShortcut({ key: "n", ctrlKey: true, isEditing: true })).toBeNull();
    expect(resolveAppShortcut({ key: "2", ctrlKey: true, hasOpenDialog: true })).toBeNull();
    expect(resolveAppShortcut({ key: "n", ctrlKey: true, repeat: true })).toBeNull();
  });

  it("still exposes shortcut help while focus is inside a field", () => {
    expect(resolveAppShortcut({ key: "F1", isEditing: true })).toEqual({ type: "show-help" });
  });

  it("works with non-Latin keyboard layouts by using the physical key code", () => {
    expect(resolveAppShortcut({ key: "ن", code: "KeyK", ctrlKey: true })).toEqual({ type: "focus-search" });
    expect(resolveAppShortcut({ key: "ئ", code: "KeyN", ctrlKey: true })).toEqual({ type: "create-record" });
    expect(resolveAppShortcut({ key: "ع", code: "KeyU", ctrlKey: true, shiftKey: true })).toEqual({ type: "navigate", page: "users" });
    expect(resolveAppShortcut({ key: "١", code: "Digit1", ctrlKey: true })).toEqual({ type: "navigate", page: "dashboard" });
    expect(resolveAppShortcut({ key: "،", code: "Comma", ctrlKey: true })).toEqual({ type: "navigate", page: "settings" });
  });

  it("keeps the global search shortcut available while focus is inside a field", () => {
    expect(resolveAppShortcut({ key: "k", code: "KeyK", ctrlKey: true, isEditing: true })).toEqual({ type: "focus-search" });
    expect(resolveAppShortcut({ key: "1", code: "Digit1", ctrlKey: true, isEditing: true })).toBeNull();
  });
});
