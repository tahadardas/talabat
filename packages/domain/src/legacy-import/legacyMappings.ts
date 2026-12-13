import { normalizeArabicSearchText } from "../search/normalizeSearchText";
import { LegacyMapping } from "./types";

export const DEFAULT_LEGACY_MAPPING: LegacyMapping = {
  orders: {
    legacy_order_id: "id",
    customer_name: "coustomer_name",
    order_date: "date",
    requested_quantity_m3: "kamya",
    ayar: "ayar",
    pump_type: "madakha",
    project_name: "MASROUU",
    area: "inoan",
    representative_name: "coustomer::moatamad"
  },
  tickets: {
    legacy_ticket_no: "count_esal",
    ticket_date: "date",
    driver_name: "saaeq_name",
    vehicle_no: "num_car",
    delivered_quantity_m3: "kamya_mankola",
    distance_km: "masafa",
    ayar: "ayar",
    customer_name: "talabat::coustomer_name",
    project_name: "talabat::MASROUU",
    area: "talabat::inoan"
  }
};

const ORDER_COLUMN_ALIASES: Record<string, string[]> = {
  legacy_order_id: ["id", "legacy_order_id", "order_id", "orderno", "order_no", "رقم الطلبية", "رقم الطلب", "رقم"],
  customer_name: ["coustomer_name", "customer_name", "customer", "client", "اسم الزبون", "الزبون", "اسم العميل", "العميل"],
  order_date: ["date", "order_date", "التاريخ", "تاريخ الطلبية", "تاريخ"],
  requested_quantity_m3: ["kamya", "quantity", "requested_quantity_m3", "qty", "الكمية المطلوبة", "الكمية"],
  ayar: ["ayar", "grade", "concrete_grade", "العيار", "عيار الخلطة", "عيار"],
  pump_type: ["madakha", "pump_type", "pump", "نوع الصب", "نوع الضخ", "المضخة"],
  project_name: ["masrouu", "project_name", "project", "المشروع", "اسم المشروع"],
  area: ["inoan", "area", "location", "المنطقة", "العنوان", "الموقع"],
  representative_name: ["coustomer::moatamad", "representative_name", "representative", "moatamad", "المندوب", "المعتمد"]
};

const TICKET_COLUMN_ALIASES: Record<string, string[]> = {
  legacy_ticket_no: ["count_esal", "legacy_ticket_no", "ticket_no", "ticketno", "esal", "رقم الإيصال القديم", "رقم الإيصال", "رقم الايصال"],
  ticket_date: ["date", "ticket_date", "التاريخ", "تاريخ الإيصال", "تاريخ الايصال"],
  driver_name: ["saaeq_name", "driver_name", "driver", "اسم السائق", "السائق"],
  vehicle_no: ["num_car", "vehicle_no", "car_no", "vehicle", "رقم السيارة", "رقم الآلية", "رقم الالية"],
  delivered_quantity_m3: ["kamya_mankola", "delivered_quantity_m3", "quantity", "qty", "الكمية المفرغة", "الكمية المحملة", "الكمية"],
  distance_km: ["masafa", "distance_km", "distance", "المسافة", "المسافة المقطوعة"],
  ayar: ["ayar", "grade", "concrete_grade", "العيار", "عيار الخلطة", "عيار"],
  customer_name: ["talabat::coustomer_name", "customer_name", "customer", "اسم الزبون", "الزبون", "اسم العميل"],
  project_name: ["talabat::masrouu", "masrouu", "project_name", "project", "المشروع", "اسم المشروع"],
  area: ["talabat::inoan", "inoan", "area", "location", "المنطقة", "العنوان", "الموقع"]
};

function normalizeHeader(value: string): string {
  return normalizeArabicSearchText(value).replace(/[^\p{L}\p{N}]+/gu, "");
}

/**
 * Guesses the column mapping from the actual Excel headers. Old exports use
 * FileMaker names, newer ones use Arabic labels, so both are matched, with a
 * partial match as a fallback.
 */
export function guessLegacyMapping(columns: string[], kind: "orders" | "tickets"): Record<string, string> {
  const aliases = kind === "orders" ? ORDER_COLUMN_ALIASES : TICKET_COLUMN_ALIASES;
  const normalizedColumns = columns.map((column) => ({ column, normalized: normalizeHeader(column) }));
  const used = new Set<string>();
  const mapping: Record<string, string> = {};

  const take = (field: string, candidates: (column: string) => boolean) => {
    const match = normalizedColumns.find((entry) => !used.has(entry.column) && entry.normalized && candidates(entry.normalized));
    if (match) {
      mapping[field] = match.column;
      used.add(match.column);
    }
  };

  for (const [field, fieldAliases] of Object.entries(aliases)) {
    const normalizedAliases = fieldAliases.map(normalizeHeader).filter(Boolean);
    take(field, (column) => normalizedAliases.includes(column));
  }

  for (const [field, fieldAliases] of Object.entries(aliases)) {
    if (mapping[field]) {
      continue;
    }
    const normalizedAliases = fieldAliases.map(normalizeHeader).filter((alias) => alias.length >= 3);
    take(
      field,
      (column) => normalizedAliases.some((alias) => column.includes(alias) || (column.length >= 3 && alias.includes(column)))
    );
  }

  return mapping;
}
