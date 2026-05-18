export function excelSerialDateToJSDate(serial: number): Date {
  // Excel 1900 date system
  // The number of days between Jan 1, 1900 and Jan 1, 1970 is 25569.
  // Note: Excel incorrectly considers 1900 a leap year.
  
  const utc_days = Math.floor(serial - 25569);
  const utc_value = utc_days * 86400;
  const date_info = new Date(utc_value * 1000);

  const fractional_day = serial - Math.floor(serial) + 0.0000001;
  let total_seconds = Math.floor(86400 * fractional_day);

  const seconds = total_seconds % 60;
  total_seconds -= seconds;

  const hours = Math.floor(total_seconds / (60 * 60));
  const minutes = Math.floor(total_seconds / 60) % 60;

  return new Date(
    date_info.getFullYear(),
    date_info.getMonth(),
    date_info.getDate(),
    hours,
    minutes,
    seconds
  );
}

export function formatDateToISO(date: Date | string | number | null | undefined): string {
  if (date === null || date === undefined || String(date).trim() === "") {
    throw new Error("تاريخ فارغ أو غير موجود.");
  }
  
  if (typeof date === "number") {
    const d = excelSerialDateToJSDate(date);
    if (isNaN(d.getTime())) {
      throw new Error(`رقم تاريخ تسلسلي غير صالح من Excel: ${date}`);
    }
    return d.toISOString().slice(0, 10);
  }
  if (typeof date === "string") {
    const trimmed = date.trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10);
    const d = new Date(trimmed);
    if (isNaN(d.getTime())) {
      throw new Error(`صيغة تاريخ غير صالحة: ${date}`);
    }
    return d.toISOString().slice(0, 10);
  }
  if (date instanceof Date) {
    if (isNaN(date.getTime())) {
      throw new Error("كائن تاريخ غير صالح.");
    }
    return date.toISOString().slice(0, 10);
  }
  throw new Error("نوع تاريخ غير مدعوم.");
}
