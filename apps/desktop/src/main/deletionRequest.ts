export interface DeletionRequest {
  id: string;
  reason: string;
}

export function expectDeletionRequest(value: unknown): DeletionRequest {
  if (!value || typeof value !== "object") {
    throw new Error("بيانات طلب الحذف غير صالحة.");
  }
  const candidate = value as Partial<DeletionRequest>;
  if (typeof candidate.id !== "string" || !candidate.id.trim()) {
    throw new Error("معرف السجل المراد حذفه غير صالح.");
  }
  if (typeof candidate.reason !== "string") {
    throw new Error("سبب الحذف مطلوب.");
  }
  return { id: candidate.id.trim(), reason: candidate.reason };
}
