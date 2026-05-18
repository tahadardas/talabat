import { randomUUID } from "node:crypto";
import { nowIso } from "@ready-mix/shared";

export function createId(): string {
  return randomUUID();
}

export function timestamps(): { createdAt: string; updatedAt: string } {
  const now = nowIso();
  return { createdAt: now, updatedAt: now };
}

export function updatedAt(): string {
  return nowIso();
}

export function metadata(value: unknown): string {
  return JSON.stringify(value ?? {});
}
