export type OrderStatus = "DRAFT" | "POSTED" | "UNPOSTED" | "CLOSED" | "CANCELLED";
export type TicketStatus = "ACTIVE" | "CANCELLED";
export type PrintStatus = "NOT_PRINTED" | "PRINTED" | "REPRINTED";
export type CementDirection = "IN" | "OUT" | "ADJUSTMENT" | "ORDER_POSTING" | "ORDER_UNPOSTING";
export type OilHealthStatus = "GOOD" | "NEAR" | "DUE" | "OVERDUE";

export interface StatusStyle {
  bgClass: string;
  textClass: string;
  borderClass: string;
  label: string;
}

export const orderStatusStyles: Record<OrderStatus, StatusStyle> = {
  DRAFT: {
    bgClass: "bg-amber-50",
    textClass: "text-amber-700",
    borderClass: "border-amber-200",
    label: "غير مرحلة"
  },
  POSTED: {
    bgClass: "bg-green-50",
    textClass: "text-green-700",
    borderClass: "border-green-200",
    label: "مرحلة"
  },
  UNPOSTED: {
    bgClass: "bg-orange-50",
    textClass: "text-orange-700",
    borderClass: "border-orange-200",
    label: "مفتوحة بعد إلغاء الترحيل"
  },
  CLOSED: {
    bgClass: "bg-slate-100",
    textClass: "text-slate-700",
    borderClass: "border-slate-300",
    label: "مغلقة"
  },
  CANCELLED: {
    bgClass: "bg-red-50",
    textClass: "text-red-700",
    borderClass: "border-red-200",
    label: "ملغاة"
  }
};

export const ticketStatusStyles: Record<TicketStatus, StatusStyle> = {
  ACTIVE: {
    bgClass: "bg-green-50",
    textClass: "text-green-700",
    borderClass: "border-green-200",
    label: "نشط"
  },
  CANCELLED: {
    bgClass: "bg-red-50",
    textClass: "text-red-700",
    borderClass: "border-red-200",
    label: "ملغي"
  }
};

export const printStatusStyles: Record<PrintStatus, StatusStyle> = {
  NOT_PRINTED: {
    bgClass: "bg-sky-50",
    textClass: "text-sky-700",
    borderClass: "border-sky-200",
    label: "غير مطبوع"
  },
  PRINTED: {
    bgClass: "bg-blue-50",
    textClass: "text-blue-700",
    borderClass: "border-blue-200",
    label: "مطبوع"
  },
  REPRINTED: {
    bgClass: "bg-purple-50",
    textClass: "text-purple-700",
    borderClass: "border-purple-200",
    label: "مطبوع مكرر"
  }
};

export const cementStatusStyles: Record<CementDirection, StatusStyle> = {
  IN: {
    bgClass: "bg-green-50",
    textClass: "text-green-700",
    borderClass: "border-green-200",
    label: "وارد"
  },
  OUT: {
    bgClass: "bg-rose-50",
    textClass: "text-rose-700",
    borderClass: "border-rose-200",
    label: "صادر"
  },
  ADJUSTMENT: {
    bgClass: "bg-amber-50",
    textClass: "text-amber-700",
    borderClass: "border-amber-200",
    label: "تسوية"
  },
  ORDER_POSTING: {
    bgClass: "bg-blue-50",
    textClass: "text-blue-700",
    borderClass: "border-blue-200",
    label: "ترحيل طلبية"
  },
  ORDER_UNPOSTING: {
    bgClass: "bg-orange-50",
    textClass: "text-orange-700",
    borderClass: "border-orange-200",
    label: "إلغاء ترحيل"
  }
};

export const oilHealthStyles: Record<OilHealthStatus, StatusStyle> = {
  GOOD: {
    bgClass: "bg-green-50",
    textClass: "text-green-700",
    borderClass: "border-green-200",
    label: "سليم"
  },
  NEAR: {
    bgClass: "bg-amber-50",
    textClass: "text-amber-700",
    borderClass: "border-amber-200",
    label: "قريب من الصيانة"
  },
  DUE: {
    bgClass: "bg-red-50",
    textClass: "text-red-700",
    borderClass: "border-red-200",
    label: "مستحق الصيانة"
  },
  OVERDUE: {
    bgClass: "bg-red-100",
    textClass: "text-red-900",
    borderClass: "border-red-300",
    label: "متجاوز الصيانة"
  }
};
