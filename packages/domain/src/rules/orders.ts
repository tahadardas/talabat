import { assertBusinessRule } from "@ready-mix/shared";
import type {
  CementMovementDraft,
  ConcreteGradeForRules,
  DeliveryTicketForRules,
  MixtureForRules,
  OrderForRules,
  OrderPostingResult,
  OrderQuantitySummary
} from "../types/core";

export function activeTickets(tickets: readonly DeliveryTicketForRules[]): DeliveryTicketForRules[] {
  return tickets.filter((ticket) => ticket.status === "ACTIVE");
}

export function calculateOrderQuantities(order: OrderForRules, tickets: readonly DeliveryTicketForRules[]): OrderQuantitySummary {
  const deliveredQuantityM3 = activeTickets(tickets).reduce((sum, ticket) => sum + ticket.deliveredQuantityM3, 0);
  return {
    requestedQuantityM3: order.requestedQuantityM3,
    deliveredQuantityM3,
    remainingQuantityM3: Math.max(order.requestedQuantityM3 - deliveredQuantityM3, 0)
  };
}

export function assertOrderEditable(order: OrderForRules, canEditPosted?: boolean): void {
  assertBusinessRule(order.postingStatus !== "POSTED", "ORDER_LOCKED", "ممنوع تعديل الطلبية المرحلة إلا بعد إلغاء الترحيل.");
  assertBusinessRule(order.postingStatus !== "CLOSED", "ORDER_LOCKED", "لا يمكن تعديل طلبية مغلقة.");
  assertBusinessRule(order.postingStatus !== "CANCELLED", "ORDER_LOCKED", "لا يمكن تعديل طلبية ملغاة.");
}

export function assertTicketEditable(order: OrderForRules): void {
  assertBusinessRule(order.postingStatus !== "POSTED", "ORDER_POSTED", "يجب إلغاء ترحيل الطلبية أولاً قبل تعديل الإيصالات.");
  assertBusinessRule(order.postingStatus !== "CLOSED", "ORDER_CLOSED", "يجب إلغاء ترحيل الطلبية أولاً قبل تعديل الإيصالات.");
  assertBusinessRule(order.postingStatus !== "CANCELLED", "ORDER_CANCELLED", "يجب إلغاء ترحيل الطلبية أولاً قبل تعديل الإيصالات.");
}

export function createTicketSnapshot(order: OrderForRules): Pick<DeliveryTicketForRules, "ticketDistanceSnapshotKm"> {
  assertBusinessRule(order.postingStatus !== "POSTED", "ORDER_POSTED", "ممنوع إنشاء إيصال جديد لطلبية مرحّلة.");
  assertBusinessRule(order.postingStatus !== "CLOSED", "ORDER_CLOSED", "ممنوع إنشاء إيصال جديد لطلبية مغلقة.");
  assertBusinessRule(order.postingStatus !== "CANCELLED", "ORDER_CANCELLED", "ممنوع إنشاء إيصال جديد لطلبية ملغاة.");
  return {
    ticketDistanceSnapshotKm: order.distanceKm
  };
}

export function postOrder(order: OrderForRules, grade: ConcreteGradeForRules | undefined, mixture: MixtureForRules | undefined, tickets: readonly DeliveryTicketForRules[]): OrderPostingResult {
  assertBusinessRule(order.postingStatus !== "POSTED", "ORDER_ALREADY_POSTED", "الطلبية مرحلة بالفعل.");
  assertBusinessRule(order.postingStatus !== "CLOSED", "ORDER_CLOSED", "ممنوع ترحيل طلبية مغلقة.");
  assertBusinessRule(order.postingStatus !== "CANCELLED", "ORDER_CANCELLED", "ممنوع ترحيل طلبية ملغاة.");
  assertBusinessRule(order.postingStatus === "DRAFT" || order.postingStatus === "UNPOSTED", "INVALID_POSTING_STATUS", "مسموح بالترحيل فقط لحالات DRAFT و UNPOSTED.");

  // Validate that either grade or mixture is provided (but not both)
  assertBusinessRule((!!grade) !== (!!mixture), "INVALID_MATERIAL", "يجب تحديد العيار أو الخلطة، وليس كلاهما معًا");
  assertBusinessRule(!!grade || !!mixture, "MISSING_MATERIAL", "يجب تحديد العيار أو الخلطة");

  const validTickets = activeTickets(tickets);
  assertBusinessRule(validTickets.length > 0, "ORDER_HAS_NO_TICKETS", "Cannot post an order without active delivery tickets.");

  const deliveredQuantityM3 = validTickets.reduce((sum, ticket) => sum + ticket.deliveredQuantityM3, 0);
  
  // Calculate cement consumption using either grade or mixture
  const cementKgPerM3 = grade ? grade.cementKgPerM3 : mixture?.cementKgPerM3 ?? 0;
  const cementConsumptionKg = deliveredQuantityM3 * cementKgPerM3;
  
  const movement: CementMovementDraft = {
    direction: "OUT",
    movementType: "ORDER_POSTING",
    quantityKg: cementConsumptionKg,
    orderId: order.id,
    notes: `Posting order ${order.orderNo}`
  };

  return {
    deliveredQuantityM3,
    cementConsumptionKg,
    movement
  };
}

export function unpostOrder(order: OrderForRules, originalConsumptionKg: number, reason: string): CementMovementDraft {
  assertBusinessRule(order.postingStatus === "POSTED", "ORDER_NOT_POSTED", "Only posted orders can be unposted.");
  assertBusinessRule(reason.trim().length >= 3, "UNPOST_REASON_REQUIRED", "Unposting requires a clear reason.");

  return {
    direction: "IN",
    movementType: "ORDER_UNPOSTING",
    quantityKg: originalConsumptionKg,
    orderId: order.id,
    notes: reason.trim()
  };
}
