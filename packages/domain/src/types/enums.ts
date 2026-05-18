export const postingStatuses = ["DRAFT", "POSTED", "UNPOSTED", "CLOSED", "CANCELLED"] as const;
export type PostingStatus = (typeof postingStatuses)[number];

export const deliveryTicketStatuses = ["ACTIVE", "CANCELLED"] as const;
export type DeliveryTicketStatus = (typeof deliveryTicketStatuses)[number];

export const printStatuses = ["NOT_PRINTED", "PRINTED", "REPRINTED"] as const;
export type PrintStatus = (typeof printStatuses)[number];

export const cementDirections = ["IN", "OUT"] as const;
export type CementDirection = (typeof cementDirections)[number];

export const cementMovementTypes = ["PURCHASE", "ORDER_POSTING", "ORDER_UNPOSTING", "ADJUSTMENT"] as const;
export type CementMovementType = (typeof cementMovementTypes)[number];

export const recordStatuses = ["ACTIVE", "DISABLED"] as const;
export type RecordStatus = (typeof recordStatuses)[number];

export const oilChangeHealthStatuses = ["GOOD", "NEAR", "DUE", "OVERDUE"] as const;
export type OilChangeHealthStatus = (typeof oilChangeHealthStatuses)[number];

export const printPaperSizes = ["A4", "A5", "A6", "THERMAL_80", "THERMAL_58", "CUSTOM"] as const;
export type PrintPaperSize = (typeof printPaperSizes)[number];

export const printOrientations = ["PORTRAIT", "LANDSCAPE"] as const;
export type PrintOrientation = (typeof printOrientations)[number];
