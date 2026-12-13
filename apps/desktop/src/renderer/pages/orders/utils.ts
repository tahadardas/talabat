export function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value);
}

export function translateOwnership(value: string): string {
  return value === "rented" ? "مستأجرة" : "مملوكة";
}

export function ownershipFromVehicleMetadata(metadata: Record<string, unknown> | undefined): "owned" | "rented" {
  return metadata?.ownership === "rented" ? "rented" : "owned";
}

export function translateErrorMessage(message: string): string {
  if (!message) return "حدث خطأ غير معروف أثناء معالجة الطلب";
  
  const lower = message.toLowerCase();
  
  if (lower.includes("has no column named pump_ownership")) {
    return "قاعدة البيانات قديمة وتحتاج إلى تحديث. العمود (pump_ownership) غير موجود في جدول الطلبيات. يرجى إغلاق البرنامج وإعادة تشغيله ليقوم بتحديث الجدول تلقائياً!";
  }
  if (lower.includes("has no column named vehicle_ownership")) {
    return "قاعدة البيانات تحتاج إلى تحديث. العمود (vehicle_ownership) غير موجود في جدول الإيصالات. يرجى إغلاق البرنامج وإعادة تشغيله ليتم تطبيق التحديث تلقائياً.";
  }
  if (lower.includes("has no column named")) {
    return `فشل بسبب نقص في أعمدة قاعدة البيانات: ${message}. يرجى إعادة تشغيل التطبيق لتحديث الجداول.`;
  }
  if (lower.includes("not null constraint failed: orders.concrete_grade_id")) {
    return "يجب اختيار إما العيار أو الخلطة لتسجيل الطلبية (أحدهما مطلوب). يرجى إغلاق البرنامج وإعادة تشغيله الآن لتطبيق التحديث الجديد لقاعدة البيانات!";
  }
  if (lower.includes("not null constraint failed")) {
    return "فشلت العملية لوجود حقل مطلوب فارغ في قاعدة البيانات.";
  }
  if (lower.includes("unique constraint failed")) {
    return "هذا الرقم أو الاسم مستخدم بالفعل ومسجل سابقاً. يرجى إدخال قيمة فريدة.";
  }
  if (lower.includes("foreign key constraint failed")) {
    return "فشلت العملية بسبب ارتباط هذا السجل ببيانات أخرى في النظام.";
  }
  if (lower.includes("no such table")) {
    return `الجدول المطلوب غير موجود في قاعدة البيانات: ${message}.`;
  }
  if (lower.includes("locked") || lower.includes("busy")) {
    return "قاعدة البيانات مشغولة حالياً، يرجى المحاولة مرة أخرى خلال ثوانٍ.";
  }
  
  return message;
}
