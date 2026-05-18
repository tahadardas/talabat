export function nowIso(): string {
  return new Date().toISOString();
}

export function todayIsoDate(): string {
  return nowIso().slice(0, 10);
}

export function toIsoDate(value: Date | string): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return date.toISOString().slice(0, 10);
}
