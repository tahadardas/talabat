const sensitiveFieldPattern = /(password|hash|secret|token|recovery|credential)/i;

export const deletionFieldLabels: Readonly<Record<string, string>> = {
  order: "بيانات الطلبية",
  ticket: "بيانات الإيصال",
  vehicle: "بيانات السيارة",
  concreteGrade: "بيانات عيار الخرسانة",
  mixture: "بيانات الخلطة",
  permissionCodes: "الصلاحيات",
  id: "المعرّف الداخلي",
  orderId: "معرّف الطلبية",
  orderNo: "رقم الطلبية",
  orderDate: "تاريخ الطلبية",
  ticketNo: "رقم الإيصال",
  ticketDate: "تاريخ الإيصال",
  departureTime: "وقت الانطلاق",
  customerId: "معرّف الزبون",
  customerName: "اسم الزبون",
  projectId: "معرّف المشروع",
  projectName: "اسم المشروع",
  projectArea: "منطقة المشروع",
  projectAddress: "عنوان المشروع",
  concreteGradeId: "معرّف العيار",
  concreteGradeName: "عيار الخرسانة",
  mixtureId: "معرّف الخلطة",
  mixtureName: "اسم الخلطة",
  requestedQuantityM3: "الكمية المطلوبة م³",
  deliveredQuantityM3: "الكمية المسلّمة م³",
  remainingQuantityM3: "الكمية المتبقية م³",
  cementConsumptionKg: "مصروف الإسمنت كغ",
  distanceKm: "المسافة كم",
  distanceSnapshotKm: "مسافة الإيصال عند التسجيل كم",
  ticketDistanceSnapshotKm: "مسافة الإيصال كم",
  pumpType: "نوع الصب / المضخة",
  pumpTypeId: "معرّف نوع الصب",
  pumpTypeName: "اسم نوع الصب",
  pumpOwnership: "ملكية المضخة",
  delegateId: "معرّف المندوب",
  delegateName: "المندوب / المعتمد",
  castElementId: "معرّف العنصر المصبوب",
  castElementName: "العنصر المصبوب",
  vehicleId: "معرّف السيارة",
  vehicleNo: "رقم السيارة",
  plateNo: "رقم اللوحة",
  modelName: "موديل / صانع السيارة",
  vehicleOwnership: "ملكية السيارة",
  rentalOwnerNameSnapshot: "مالك السيارة المؤجرة",
  driverId: "معرّف السائق",
  driverName: "اسم السائق",
  deliveredQuantity: "الكمية المسلّمة",
  fuelConsumedLiters: "المازوت المستهلك لتر",
  postingStatus: "حالة الترحيل",
  postedAt: "وقت الترحيل",
  postedBy: "المستخدم الذي رحّل",
  unpostedAt: "وقت إلغاء الترحيل",
  unpostedBy: "المستخدم الذي ألغى الترحيل",
  unpostReason: "سبب إلغاء الترحيل",
  status: "الحالة",
  printStatus: "حالة الطباعة",
  printCount: "عدد مرات الطباعة",
  version: "إصدار السجل",
  name: "الاسم",
  phone: "الهاتف",
  address: "العنوان",
  area: "المنطقة",
  licenseNo: "رقم الرخصة",
  type: "النوع",
  ownership: "الملكية",
  rentalOwnerName: "اسم مالك السيارة",
  cementKgPerM3: "إسمنت كغ/م³",
  customerNameSnapshot: "اسم الزبون عند التسجيل",
  notes: "ملاحظات",
  username: "اسم المستخدم",
  displayName: "الاسم المعروض",
  roleId: "معرّف الدور",
  roleName: "الدور",
  isActive: "الحساب فعال",
  mustChangePassword: "تغيير كلمة المرور مطلوب",
  createdBy: "أنشأه المستخدم",
  updatedBy: "آخر مستخدم عدّله",
  createdAt: "تاريخ الإنشاء",
  updatedAt: "آخر تعديل",
  legacyOrderId: "معرّف الطلبية القديمة",
  legacyTicketNo: "رقم الإيصال القديم",
  legacySource: "مصدر البيانات القديمة",
  importedAt: "تاريخ الاستيراد",
  importBatchId: "دفعة الاستيراد",
  detachedCementMovements: "حركات الإسمنت المفصولة",
  movement: "حركة الإسمنت",
  movementType: "نوع حركة الإسمنت",
  direction: "اتجاه الحركة",
  quantityKg: "الكمية كغ",
  currentConsumption: "استهلاك الإسمنت الحالي",
  reason: "السبب",
  historicalOverride: "تجاوز حماية التاريخ",
  recordDate: "تاريخ السجل"
};

const statusLabels: Readonly<Record<string, string>> = {
  ACTIVE: "فعال",
  DISABLED: "معطّل",
  CANCELLED: "ملغى",
  DRAFT: "مسودة",
  POSTED: "مرحّل",
  UNPOSTED: "ملغى الترحيل",
  CLOSED: "مغلق",
  NOT_PRINTED: "غير مطبوع",
  PRINTED: "مطبوع",
  REPRINTED: "أعيدت طباعته",
  owned: "ملك الشركة",
  rented: "مستأجر"
};

export function safeDeletionEntries(value: Record<string, unknown>): Array<[string, unknown]> {
  return Object.entries(value).filter(([key]) => !sensitiveFieldPattern.test(key));
}

export function deletionFieldLabel(key: string): string {
  return deletionFieldLabels[key] ?? key.replace(/([a-z])([A-Z])/g, "$1 $2");
}

export function formatDeletionDetailValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "غير محدد";
  if (typeof value === "boolean") return value ? "نعم" : "لا";
  if (typeof value === "number") return new Intl.NumberFormat("en-US", { maximumFractionDigits: 3 }).format(value);
  if (typeof value === "string") {
    if (statusLabels[value]) return statusLabels[value];
    if (/^\d{4}-\d{2}-\d{2}T/.test(value)) {
      const date = new Date(value);
      if (!Number.isNaN(date.getTime())) {
        return new Intl.DateTimeFormat("ar-SY-u-nu-latn", { dateStyle: "medium", timeStyle: "medium" }).format(date);
      }
    }
    return value;
  }
  return String(value);
}

export function searchableDeletionDetails(value: unknown): string {
  if (Array.isArray(value)) return value.map(searchableDeletionDetails).join(" ");
  if (value && typeof value === "object") {
    return safeDeletionEntries(value as Record<string, unknown>)
      .map(([key, child]) => `${deletionFieldLabel(key)} ${searchableDeletionDetails(child)}`)
      .join(" ");
  }
  return formatDeletionDetailValue(value);
}
