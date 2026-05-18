import { formatDateToISO } from "./excelDate";
import { normalizeArabicText } from "./normalize";
import { LegacyOrderRow, LegacyTicketRow } from "./types";

export interface MatchResult {
  matchedOrder: LegacyOrderRow | null;
  warnings: string[];
  isAmbiguous: boolean;
}

function clean(val: any): string {
  if (val === null || val === undefined) return "";
  return String(val).trim().toLowerCase();
}

/**
 * Creates a lookup index for orders to allow O(1) matching.
 * We create multiple indices for fallback matching.
 */
export function createOrderIndex(
  orders: LegacyOrderRow[],
  orderMapping: Record<string, string>
) {
  const fullIndex = new Map<string, LegacyOrderRow[]>();
  const relaxedIndex = new Map<string, LegacyOrderRow[]>();
  
  const dateKey = orderMapping["order_date"];
  const customerKey = orderMapping["customer_name"];
  const projectKey = orderMapping["project_name"];
  const areaKey = orderMapping["area"];
  const ayarKey = orderMapping["ayar"];

  for (const o of orders) {
    const date = dateKey ? formatDateToISO(o[dateKey]) : "";
    const customer = customerKey ? normalizeArabicText(o[customerKey]) : "";
    const project = projectKey ? normalizeArabicText(o[projectKey]) : "";
    const area = areaKey ? normalizeArabicText(o[areaKey]) : "";
    const ayar = ayarKey ? clean(o[ayarKey]) : "";
    
    // Level 1: Full Key
    const fullKey = `${date}|${customer}|${project}|${area}|${ayar}`;
    if (!fullIndex.has(fullKey)) fullIndex.set(fullKey, []);
    fullIndex.get(fullKey)!.push(o);

    // Level 2: Relaxed Key (Date + Customer + Grade) - very common fallback
    const relaxedKey = `${date}|${customer}|${ayar}`;
    if (!relaxedIndex.has(relaxedKey)) relaxedIndex.set(relaxedKey, []);
    relaxedIndex.get(relaxedKey)!.push(o);
  }
  
  return { fullIndex, relaxedIndex };
}

export function matchTicketToOrder(
  ticket: LegacyTicketRow,
  indices: { fullIndex: Map<string, LegacyOrderRow[]>, relaxedIndex: Map<string, LegacyOrderRow[]> },
  ticketMapping: Record<string, string>,
  orderMapping: Record<string, string>
): MatchResult {
  const warnings: string[] = [];
  
  const dateKey = ticketMapping["ticket_date"];
  const customerKey = ticketMapping["customer_name"];
  const projectKey = ticketMapping["project_name"];
  const areaKey = ticketMapping["area"];
  const ayarKey = ticketMapping["ayar"];
  const distanceKey = ticketMapping["distance_km"];

  const ticketDate = dateKey ? formatDateToISO(ticket[dateKey]) : "";
  const ticketCustomer = customerKey ? normalizeArabicText(ticket[customerKey]) : "";
  const ticketProject = projectKey ? normalizeArabicText(ticket[projectKey]) : "";
  const ticketArea = areaKey ? normalizeArabicText(ticket[areaKey]) : "";
  const ticketAyar = ayarKey ? clean(ticket[ayarKey]) : "";

  // Try Full Match
  const fullKey = `${ticketDate}|${ticketCustomer}|${ticketProject}|${ticketArea}|${ticketAyar}`;
  let candidates = indices.fullIndex.get(fullKey) || [];

  // Fallback 1: Try without Area/Project if no exact match
  if (candidates.length === 0) {
    const relaxedKey = `${ticketDate}|${ticketCustomer}|${ticketAyar}`;
    candidates = indices.relaxedIndex.get(relaxedKey) || [];
    if (candidates.length > 0) {
       warnings.push("تمت المطابقة جزئياً (تجاهل اسم الموقع/المنطقة)");
    }
  }
  
  if (candidates.length === 1) {
    return { matchedOrder: candidates[0] || null, warnings, isAmbiguous: false };
  }

  if (candidates.length > 1) {
    const ticketDistance = distanceKey ? Number(ticket[distanceKey]) : 0;
    const orderDistanceKey = orderMapping["distance_km"];
    const distanceMatches = candidates.filter((o) => {
      const orderDistance = orderDistanceKey ? Number(o[orderDistanceKey]) : 0;
      return orderDistance === ticketDistance;
    });
    
    if (distanceMatches.length === 1) {
      return { matchedOrder: distanceMatches[0] || null, warnings, isAmbiguous: false };
    }

    return { matchedOrder: null, warnings: ["أكثر من طلبية مطابقة لهذا الإيصال (غموض)"], isAmbiguous: true };
  }

  return { matchedOrder: null, warnings: ["لم يتم العثور على طلبية مطابقة"], isAmbiguous: false };
}
