export * from "./dates";
export * from "./errors";
export * from "./network";
export * from "./printPageSetup";

/** A stored "HH:mm" time as shown on the printed receipt: 12-hour with ص / م. */
export function formatTime12h(time: string): string {
  const match = /^(\d{1,2}):(\d{2})/.exec(time);
  if (!match) {
    return time;
  }
  const hours = Number(match[1]);
  return `${hours % 12 || 12}:${match[2]} ${hours < 12 ? "ص" : "م"}`;
}
