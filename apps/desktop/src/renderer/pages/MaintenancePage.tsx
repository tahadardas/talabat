import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import {
  Plus,
  RefreshCw,
  Search,
  X,
  Printer,
  Database,
  ShieldAlert,
  CheckCircle,
  AlertTriangle,
  FolderOpen,
  Save,
  FileJson,
  FileDown,
  Check,
  ChevronDown,
  ChevronUp,
  FileText
} from "lucide-react";
import { normalizeArabicSearchText } from "@ready-mix/domain";
import defaultBrandLogoUrl from "../assets/ready-mix-logo.png?inline";
import { DataTable } from "../components/DataTable";
import { FilterPanel } from "../components/FilterPanel";
import { Button, Field, Input, Modal, PageTitle, Select, Textarea } from "../components/ui";
import { invokeApi } from "../lib/api";
import { escapePrintHtml, toPrintableLogoSource } from "../lib/printDocuments";
import { useAuth } from "../lib/auth";
import type { BootstrapData, OilReportRow } from "../lib/types";
import { useToast } from "../components/ToastProvider";

const today = new Date().toISOString().slice(0, 10);

export function MaintenancePage(): JSX.Element {
  const auth = useAuth();
  const client = useQueryClient();
  const toast = useToast();

  const [activeTab, setActiveTab] = useState<"oil" | "system">("oil");

  // --- Oil Tab State ---
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState({ vehicleId: "", changedAt: today, odometerKm: 0, notes: "" });
  const [search, setSearch] = useState("");
  const [vehicleId, setVehicleId] = useState("");
  const [status, setStatus] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [printingReport, setPrintingReport] = useState(false);
  const [exportingReport, setExportingReport] = useState(false);

  // --- System Tab State ---
  const [diagnosticsResults, setDiagnosticsResults] = useState<any[]>([]);
  const [expandedErrorId, setExpandedErrorId] = useState<string | null>(null);
  const [errorSeverityFilter, setErrorSeverityFilter] = useState<string>("");
  const [resolutionNotes, setResolutionNotes] = useState<string>("");
  const [openResolveModalId, setOpenResolveModalId] = useState<string | null>(null);

  // Backup Settings form state
  const [backupSettingsForm, setBackupSettingsForm] = useState({
    backupDir: "",
    autoBackupOnClose: true,
    retentionDays: 30,
    scheduledBackupEnabled: true,
    scheduledBackupIntervalHours: 24
  });

  // --- Queries ---
  const bootstrap = useQuery({
    queryKey: ["bootstrap"],
    queryFn: () => invokeApi<BootstrapData>("bootstrap.get", auth.token ?? undefined)
  });

  const report = useQuery({
    queryKey: ["oil-report"],
    queryFn: () => invokeApi<OilReportRow[]>("maintenance.oilReport", auth.token ?? undefined),
    enabled: auth.has("maintenance.reports")
  });

  const companyVehicles = useMemo(
    () => (bootstrap.data?.vehicles ?? []).filter((vehicle) => vehicle.ownership === "owned"),
    [bootstrap.data?.vehicles]
  );

  const stats = useQuery({
    queryKey: ["maintenance-stats"],
    queryFn: () =>
      invokeApi<{ databaseSize: number; lastMigration: string; lastBackup: any }>(
        "maintenance.getStats",
        auth.token ?? undefined
      ),
    enabled: auth.has("system_maintenance.view") && activeTab === "system"
  });

  const logs = useQuery({
    queryKey: ["maintenance-logs"],
    queryFn: () => invokeApi<any[]>("maintenance.listErrorLogs", auth.token ?? undefined),
    enabled: auth.has("system_maintenance.view") && activeTab === "system"
  });

  const backupSettingsQuery = useQuery({
    queryKey: ["backup-settings"],
    queryFn: () => invokeApi<any>("settings.getBackupSettings", auth.token ?? undefined),
    enabled: auth.has("system_maintenance.view") && activeTab === "system"
  });

  // Sync settings when loaded
  useMemo(() => {
    if (backupSettingsQuery.data) {
      setBackupSettingsForm({
        backupDir: backupSettingsQuery.data.backupDir,
        autoBackupOnClose: backupSettingsQuery.data.autoBackupOnClose,
        retentionDays: backupSettingsQuery.data.retentionDays,
        scheduledBackupEnabled: backupSettingsQuery.data.scheduledBackupEnabled ?? true,
        scheduledBackupIntervalHours: backupSettingsQuery.data.scheduledBackupIntervalHours ?? 24
      });
    }
  }, [backupSettingsQuery.data]);

  // --- Mutations ---
  const mutation = useMutation({
    mutationFn: () => invokeApi("maintenance.addOilChange", auth.token ?? undefined, values),
    onSuccess: async () => {
      setOpen(false);
      await client.invalidateQueries({ queryKey: ["oil-report"] });
      toast.showToast("تم تسجيل غيار الزيت بنجاح.", "success");
    },
    onError: (err) => {
      toast.showToast(`فشل التسجيل: ${(err as Error).message}`, "error");
    }
  });

  const runDiagnostics = useMutation({
    mutationFn: () => invokeApi<any[]>("maintenance.runDiagnostics", auth.token ?? undefined),
    onSuccess: (data) => {
      setDiagnosticsResults(data);
      toast.showToast("تم تشغيل فحص صحة النظام بنجاح والتحقق من القواعد.", "success");
    },
    onError: (err) => {
      toast.showToast(`فشل فحص صحة النظام: ${(err as Error).message}`, "error");
    }
  });

  const resolveError = useMutation({
    mutationFn: ({ errorId, notes }: { errorId: string; notes?: string }) =>
      invokeApi("maintenance.resolveError", auth.token ?? undefined, { errorId, notes }),
    onSuccess: () => {
      setOpenResolveModalId(null);
      setResolutionNotes("");
      void logs.refetch();
      void stats.refetch();
      toast.showToast("تم وضع علامة محلول على الخطأ.", "success");
    },
    onError: (err) => {
      toast.showToast(`فشل حل الخطأ: ${(err as Error).message}`, "error");
    }
  });

  const exportLogs = useMutation({
    mutationFn: () =>
      invokeApi<{ success: boolean; filePath?: string; message?: string }>(
        "maintenance.exportErrorLogs",
        auth.token ?? undefined
      ),
    onSuccess: (res) => {
      if (res.success) {
        toast.showToast(`تم تصدير سجل الأخطاء بنجاح إلى: ${res.filePath}`, "success");
      } else {
        toast.showToast(res.message || "تم إلغاء التصدير", "warning");
      }
    }
  });

  const runManualBackup = useMutation({
    mutationFn: () =>
      invokeApi<{ success: boolean; filePath?: string; error?: string }>(
        "settings.backup",
        auth.token ?? undefined
      ),
    onSuccess: (res) => {
      if (res.success) {
        void stats.refetch();
        toast.showToast("تم إنشاء نسخة احتياطية بنجاح.", "success");
      } else {
        toast.showToast(`فشل إنشاء نسخة احتياطية: ${res.error}`, "error");
      }
    }
  });

  const openBackupFolder = useMutation({
    mutationFn: () => invokeApi("settings.openBackupFolder", auth.token ?? undefined),
    onSuccess: () => {
      toast.showToast("تم فتح مجلد النسخ الاحتياطي.", "success");
    }
  });

  const verifyLatestBackup = useMutation({
    mutationFn: () =>
      invokeApi<{ ok: boolean; tableCount: number; startedAt: string; error?: string }>(
        "settings.verifyLatestBackup",
        auth.token ?? undefined
      ),
    onSuccess: (res) => {
      if (res.ok) {
        toast.showToast(
          `نجح اختبار الاسترجاع: النسخة تعمل والقاعدة سليمة (${res.tableCount} جدولاً).`,
          "success"
        );
      } else {
        toast.showToast(`فشل اختبار الاسترجاع: ${res.error ?? "خطأ غير معروف"}`, "error");
      }
    },
    onError: (err) => {
      toast.showToast(`فشل اختبار الاسترجاع: ${(err as Error).message}`, "error");
    }
  });

  const saveBackupSettings = useMutation({
    mutationFn: (data: {
      backupDir: string;
      autoBackupOnClose: boolean;
      retentionDays: number;
      scheduledBackupEnabled: boolean;
      scheduledBackupIntervalHours: number;
    }) => invokeApi("settings.saveBackupSettings", auth.token ?? undefined, data),
    onSuccess: () => {
      void backupSettingsQuery.refetch();
      toast.showToast("تم حفظ إعدادات النسخ الاحتياطي بنجاح.", "success");
    },
    onError: (err) => {
      toast.showToast(`فشل حفظ الإعدادات: ${(err as Error).message}`, "error");
    }
  });

  const printOilReport = async (mode: "print" | "pdf" = "print") => {
    const settings = bootstrap.data?.settings;
    if (!settings) {
      toast.showToast("إعدادات الشركة غير متوفرة لطباعة التقرير.", "error");
      return;
    }
    if (mode === "pdf") setExportingReport(true);
    else setPrintingReport(true);
    try {
      const goodCount = filteredReport.filter((r) => r.status === "GOOD").length;
      const nearCount = filteredReport.filter((r) => r.status === "NEAR").length;
      const dueCount = filteredReport.filter((r) => r.status === "DUE").length;
      const overdueCount = filteredReport.filter((r) => r.status === "OVERDUE").length;

      const html = `
<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <title>تقرير الصيانة وغيار الزيت</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 15mm 10mm 15mm 10mm;
    }
    body {
      direction: rtl;
      font-family: 'Cairo', "Segoe UI", Tahoma, sans-serif;
      color: #000;
      background: #fff;
      margin: 0;
      padding: 0;
      font-size: 11px;
      line-height: 1.4;
    }
    .receipt-header-grid {
      display: grid;
      grid-template-columns: 1.25fr 1fr 1.25fr;
      align-items: flex-start;
      border-bottom: 2.5px solid #000;
      padding-bottom: 4mm;
      margin-bottom: 6mm;
      gap: 4mm;
    }
    .header-col {
      display: flex;
      flex-direction: column;
    }
    .header-right {
      text-align: right;
    }
    .header-middle {
      text-align: center;
      align-items: center;
    }
    .header-left {
      text-align: left;
      direction: ltr;
    }
    .company-title {
      font-weight: 800;
      font-size: 15px;
      margin-bottom: 1.5mm;
    }
    .company-sub {
      font-weight: 700;
      font-size: 11px;
      margin-bottom: 1.5mm;
    }
    .company-desc {
      font-size: 10px;
    }
    .logo-wrapper {
      margin-bottom: 2mm;
    }
    .logo-image {
      height: 15mm;
      max-height: 15mm;
      object-fit: contain;
    }
    .title-ar {
      margin: 0;
      font-size: 16px;
      font-weight: 800;
    }
    .title-en {
      margin: 1px 0 0 0;
      font-size: 10.5px;
      font-weight: 700;
    }
    .info-container {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 4mm;
      margin-bottom: 6mm;
      font-size: 12px;
      font-weight: 700;
    }
    .summary-cards {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 3mm;
      margin-bottom: 6mm;
    }
    .summary-card {
      border: 1px solid #000;
      padding: 2mm;
      text-align: center;
      border-radius: 4px;
    }
    .data-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 8mm;
    }
    .data-table th, .data-table td {
      border: 1px solid #000;
      padding: 3mm 2mm;
      text-align: center;
      font-weight: 700;
    }
    .data-table th {
      background: #f5f5f5;
    }
    .badge {
      display: inline-block;
      padding: 1px 6px;
      border-radius: 9999px;
      font-size: 10px;
      border: 1px solid #000;
    }
    .divider {
      border: 0;
      border-top: 3.5px solid #000;
      margin: 8mm 0 10mm 0;
    }
    .signatures-section {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 0 10mm;
    }
    .signature-col {
      width: 30%;
      text-align: center;
      font-weight: 800;
      font-size: 13px;
    }
  </style>
</head>
<body>
  <div class="receipt-header-grid">
    <div class="header-col header-right">
      <div class="company-title">${escapePrintHtml(settings.companyNameAr)}</div>
      <div class="company-sub">بيتون مجبول - مواد بناء</div>
      <div class="company-desc">${escapePrintHtml(settings.address)}</div>
      <div class="company-desc">هاتف : ${escapePrintHtml(settings.phone)}</div>
      <div class="company-desc">موبايل : ${escapePrintHtml(settings.mobile)}</div>
    </div>
    
    <div class="header-col header-middle">
      <div class="logo-wrapper">
        <img class="logo-image" src="${escapePrintHtml(toPrintableLogoSource(settings.logoPath, defaultBrandLogoUrl))}" alt="الشعار" onerror="this.style.display='none'" />
      </div>
      <h1 class="title-ar">تقرير الصيانة وغيار الزيت</h1>
      <h2 class="title-en">MAINTENANCE & OIL CHANGE REPORT</h2>
    </div>

    <div class="header-col header-left">
      <div class="company-title">${escapePrintHtml(settings.companyNameEn)}</div>
      <div class="company-sub">Ready Concrete - Building Materials</div>
      <div class="company-desc">${escapePrintHtml(settings.address)}</div>
      <div class="company-desc">Phone : ${escapePrintHtml(settings.phone)}</div>
      <div class="company-desc">Mobile : ${escapePrintHtml(settings.mobile)}</div>
    </div>
  </div>

  <div class="info-container">
    <div>نوع التقرير : تقرير صيانة وغيار زيت السيارات للأسطول</div>
    <div style="text-align: left;">التاريخ : ${new Date().toLocaleDateString("ar-SY-u-nu-latn")}</div>
  </div>

  <div class="summary-cards">
    <div class="summary-card" style="background-color: #f0fdf4;">
      <div style="font-size: 9px; font-weight: 700; color: #166534;">عدد السيارات السليمة</div>
      <div style="font-size: 14px; font-weight: 800; color: #15803d; margin-top: 1mm;">${goodCount}</div>
    </div>
    <div class="summary-card" style="background-color: #fffbeb;">
      <div style="font-size: 9px; font-weight: 700; color: #92400e;">قريب من الغيار</div>
      <div style="font-size: 14px; font-weight: 800; color: #b45309; margin-top: 1mm;">${nearCount}</div>
    </div>
    <div class="summary-card" style="background-color: #fff7ed;">
      <div style="font-size: 9px; font-weight: 700; color: #9a3412;">مطلوب غيار</div>
      <div style="font-size: 14px; font-weight: 800; color: #c2410c; margin-top: 1mm;">${dueCount}</div>
    </div>
    <div class="summary-card" style="background-color: #fef2f2;">
      <div style="font-size: 9px; font-weight: 700; color: #991b1b;">سيارات متأخرة</div>
      <div style="font-size: 14px; font-weight: 800; color: #b91c1c; margin-top: 1mm;">${overdueCount}</div>
    </div>
  </div>

  <table class="data-table">
    <thead>
      <tr>
        <th style="width: 15%;">رقم السيارة</th>
        <th style="width: 15%;">رقم اللوحة</th>
        <th style="width: 15%;">النوع</th>
        <th style="width: 25%;">تاريخ آخر غيار زيت</th>
        <th style="width: 20%;">الاستهلاك بعد الغيار</th>
        <th style="width: 10%;">حالة المحرك / الزيت</th>
      </tr>
    </thead>
    <tbody>
      ${filteredReport
        .map(
          (r) => `
        <tr>
          <td style="font-weight: 800;">${escapePrintHtml(r.vehicleNo)}</td>
          <td>${escapePrintHtml(r.plateNo)}</td>
          <td>${r.vehicleType === "PUMP" ? "مضخة" : "جبالة"}</td>
          <td>${escapePrintHtml(r.lastOilChangeAt || "لم يسجل بعد")}</td>
          <td style="font-weight: 800;">${r.distanceSinceLastOilChangeKm.toLocaleString("en-US")} ${
            r.vehicleType === "PUMP" ? "م³" : "كم"
          }</td>
          <td>
            <span class="badge" style="
              ${r.status === "GOOD" ? "background-color: #dcfce7; color: #15803d; border-color: #bbf7d0;" : ""}
              ${r.status === "NEAR" ? "background-color: #fef3c7; color: #b45309; border-color: #fde68a;" : ""}
              ${r.status === "DUE" ? "background-color: #ffedd5; color: #c2410c; border-color: #fed7aa;" : ""}
              ${r.status === "OVERDUE" ? "background-color: #fee2e2; color: #b91c1c; border-color: #fecaca;" : ""}
            ">
              ${r.status === "GOOD" ? "جيد" : ""}
              ${r.status === "NEAR" ? "قريب من الغيار" : ""}
              ${r.status === "DUE" ? "مطلوب غيار" : ""}
              ${r.status === "OVERDUE" ? "متأخر جداً" : ""}
            </span>
          </td>
        </tr>
      `
        )
        .join("")}
    </tbody>
  </table>

  <hr class="divider" />

  <div class="signatures-section">
    <div class="signature-col">توقيع مسؤول الصيانة</div>
    <div class="signature-col">توقيع مدير الحركة</div>
    <div class="signature-col">توقيع المدير العام</div>
  </div>
</body>
</html>
      `;
      if (mode === "pdf") {
        await invokeApi("print.exportPdf", auth.token ?? undefined, {
          html,
          defaultFileName: `maintenance-oil-${today}.pdf`,
          pageSize: "A4",
          orientation: "portrait",
          marginMm: 10
        });
      } else {
        await invokeApi("print.html", auth.token ?? undefined, { html, pageSize: "A4", orientation: "portrait", marginMm: 10 });
      }
    } catch (err) {
      toast.showToast((err as Error).message, "error");
    } finally {
      if (mode === "pdf") setExportingReport(false);
      else setPrintingReport(false);
    }
  };

  const filteredReport = useMemo(() => {
    const normalizedSearch = normalizeArabicSearchText(search);
    return (report.data ?? []).filter((row) => {
      if (vehicleId && row.vehicleId !== vehicleId) return false;
      if (status && row.status !== status) return false;
      if (fromDate && (!row.lastOilChangeAt || row.lastOilChangeAt < fromDate)) return false;
      if (toDate && (!row.lastOilChangeAt || row.lastOilChangeAt > toDate)) return false;
      if (!normalizedSearch) return true;
      return normalizeArabicSearchText(
        [
          row.vehicleNo,
          row.plateNo,
          row.lastOilChangeAt ?? "",
          row.distanceSinceLastOilChangeKm,
          row.status,
          translateOilStatus(row.status)
        ].join(" ")
      ).includes(normalizedSearch);
    });
  }, [fromDate, report.data, search, status, toDate, vehicleId]);

  const clearFilters = (): void => {
    setSearch("");
    setVehicleId("");
    setStatus("");
    setFromDate("");
    setToDate("");
  };

  const columns: Array<ColumnDef<OilReportRow>> = [
    { header: "السيارة", accessorKey: "vehicleNo" },
    { header: "اللوحة", accessorKey: "plateNo" },
    {
      header: "النوع",
      cell: ({ row }) => <span>{row.original.vehicleType === "PUMP" ? "مضخة" : "جبالة"}</span>
    },
    { header: "آخر غيار", accessorKey: "lastOilChangeAt" },
    {
      header: "الاستهلاك بعد الغيار",
      cell: ({ row }) => (
        <span className="font-bold text-slate-800 dark:text-slate-200">
          {row.original.distanceSinceLastOilChangeKm.toLocaleString("en-US")}{" "}
          {row.original.vehicleType === "PUMP" ? "م³" : "كم"}
        </span>
      )
    },
    {
      header: "الحالة",
      cell: ({ row }) => <OilStatusBadge status={row.original.status} />
    }
  ];

  // --- Filter and prepare Error Logs ---
  const filteredLogs = useMemo(() => {
    if (!logs.data) return [];
    if (!errorSeverityFilter) return logs.data;
    return logs.data.filter((l) => l.severity === errorSeverityFilter);
  }, [logs.data, errorSeverityFilter]);

  const canViewSystem = auth.has("system_maintenance.view");

  return (
    <section dir="rtl" className="text-right">
      <PageTitle
        title="الصيانة والدعم الفني"
        actions={
          <div className="flex gap-2">
            {activeTab === "oil" ? (
              <>
                <Button type="button" variant="secondary" loading={printingReport} onClick={() => void printOilReport("print")}>
                  <Printer size={16} />
                  طباعة التقرير
                </Button>
                <Button type="button" variant="secondary" loading={exportingReport} onClick={() => void printOilReport("pdf")}>
                  <FileDown size={16} />
                  PDF
                </Button>
                {auth.has("maintenance.create_oil_change") && (
                  <Button type="button" onClick={() => setOpen(true)}>
                    <Plus size={16} />
                    إضافة غيار زيت
                  </Button>
                )}
              </>
            ) : (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  loading={exportLogs.isPending}
                  onClick={() => exportLogs.mutate()}
                >
                  <FileJson size={16} />
                  تصدير سجل الأخطاء
                </Button>
                <Button
                  type="button"
                  loading={runDiagnostics.isPending}
                  onClick={() => runDiagnostics.mutate()}
                >
                  <RefreshCw size={16} className={runDiagnostics.isPending ? "animate-spin" : ""} />
                  تشغيل فحص صحة النظام
                </Button>
              </>
            )}
          </div>
        }
      />

      {/* Tabs Menu */}
      {canViewSystem && (
        <div className="flex border-b border-slate-200 dark:border-slate-800 mb-6 bg-slate-50 dark:bg-slate-900 p-1 rounded-xl gap-1">
          <button
            onClick={() => setActiveTab("oil")}
            className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-lg text-sm font-bold transition-all ${
              activeTab === "oil"
                ? "bg-white dark:bg-slate-950 text-primary shadow-sm"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-800"
            }`}
          >
            <FileText size={16} />
            سجل الصيانة وغيار الزيت
          </button>
          <button
            onClick={() => setActiveTab("system")}
            className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-lg text-sm font-bold transition-all ${
              activeTab === "system"
                ? "bg-white dark:bg-slate-950 text-primary shadow-sm"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-800"
            }`}
          >
            <Database size={16} />
            صيانة النظام والتشخيص
          </button>
        </div>
      )}

      {/* TAB 1: OIL AND VEHICLE MAINTENANCE */}
      {activeTab === "oil" && (
        <>
          <FilterPanel
            className="mb-4 rounded-lg border border-line bg-white shadow-sm dark:bg-slate-950"
            filtersActive={Boolean(search || vehicleId || status || fromDate || toDate)}
            summary={<span className="text-xs font-semibold text-slate-500">النتائج: {filteredReport.length}</span>}
            actions={
              <Button
                type="button"
                variant="secondary"
                loading={report.isFetching}
                onClick={() => void report.refetch()}
              >
                <RefreshCw size={16} className={report.isFetching ? "animate-spin" : ""} />
                تحديث
              </Button>
            }
          >
            <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-[minmax(220px,1fr)_180px_160px_160px_160px_auto]">
              <Field label="بحث">
                <div className="relative">
                  <Search
                    size={16}
                    className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <Input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    className="pr-9"
                    placeholder="السيارة، اللوحة، الحالة"
                  />
                </div>
              </Field>
              <Field label="السيارة">
                <Select value={vehicleId} onChange={(event) => setVehicleId(event.target.value)}>
                  <option value="">كل السيارات</option>
                  {companyVehicles.map((vehicle) => (
                    <option key={vehicle.id} value={vehicle.id}>
                      {vehicle.vehicleNo} - {vehicle.plateNo}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="الحالة">
                <Select value={status} onChange={(event) => setStatus(event.target.value)}>
                  <option value="">كل الحالات</option>
                  <option value="GOOD">جيد</option>
                  <option value="NEAR">قريب من الغيار</option>
                  <option value="DUE">مطلوب غيار</option>
                  <option value="OVERDUE">متأخر</option>
                </Select>
              </Field>
              <Field label="آخر غيار من">
                <Input type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} />
              </Field>
              <Field label="آخر غيار إلى">
                <Input type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} />
              </Field>
              <Button
                type="button"
                variant="secondary"
                onClick={clearFilters}
                disabled={!search && !vehicleId && !status && !fromDate && !toDate}
              >
                <X size={16} />
                مسح
              </Button>
            </div>
          </FilterPanel>

          <DataTable data={filteredReport} columns={columns} />

          <Modal title="إضافة غيار زيت" open={open} onClose={() => setOpen(false)}>
            <form
              className="grid grid-cols-2 gap-3 text-right"
              onSubmit={(event) => {
                event.preventDefault();
                if (!values.vehicleId) {
                  toast.showToast("يرجى اختيار السيارة", "error");
                  return;
                }
                mutation.mutate();
              }}
            >
              <div className="col-span-2">
                <Field label="السيارة">
                  <Select
                    value={values.vehicleId}
                    onChange={(event) => setValues({ ...values, vehicleId: event.target.value })}
                  >
                    <option value="">اختر السيارة</option>
                    {companyVehicles.map((vehicle) => (
                      <option key={vehicle.id} value={vehicle.id}>
                        {vehicle.vehicleNo} - {vehicle.plateNo}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
              <Field label="التاريخ">
                <Input
                  type="date"
                  value={values.changedAt}
                  onChange={(event) => setValues({ ...values, changedAt: event.target.value })}
                />
              </Field>
              <Field label="عداد السيارة">
                <Input
                  type="number"
                  value={values.odometerKm}
                  onChange={(event) => setValues({ ...values, odometerKm: Number(event.target.value) })}
                />
              </Field>
              <div className="col-span-2">
                <Field label="ملاحظات">
                  <Textarea
                    value={values.notes}
                    onChange={(event) => setValues({ ...values, notes: event.target.value })}
                  />
                </Field>
              </div>
              <div className="col-span-2 flex justify-end gap-2 mt-4">
                <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
                  إلغاء
                </Button>
                <Button type="submit" loading={mutation.isPending}>
                  حفظ
                </Button>
              </div>
            </form>
          </Modal>
        </>
      )}

      {/* TAB 2: SYSTEM DIAGNOSTICS & HEALTH CHECKS */}
      {activeTab === "system" && canViewSystem && (
        <div className="space-y-6">
          {/* Quick Stats Grid */}
          <div className="grid grid-cols-3 gap-4">
            <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950 flex items-center gap-4">
              <div className="rounded-xl bg-blue-50 p-3 text-blue-600 dark:bg-blue-900/20 dark:text-blue-400">
                <Database size={24} />
              </div>
              <div>
                <div className="text-xs text-slate-400 dark:text-slate-500 font-bold">حجم قاعدة البيانات</div>
                <div className="text-lg font-black mt-1 text-slate-800 dark:text-slate-200">
                  {stats.data ? `${(stats.data.databaseSize / (1024 * 1024)).toFixed(2)} ميغابايت` : "جاري التحميل..."}
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950 flex items-center gap-4">
              <div className="rounded-xl bg-emerald-50 p-3 text-emerald-600 dark:bg-emerald-900/20 dark:text-emerald-400">
                <CheckCircle size={24} />
              </div>
              <div>
                <div className="text-xs text-slate-400 dark:text-slate-500 font-bold">آخر هجرة (Migration)</div>
                <div className="text-sm font-black mt-1 text-slate-800 dark:text-slate-200 overflow-hidden text-ellipsis whitespace-nowrap max-w-[200px]">
                  {stats.data?.lastMigration || "لا يوجد"}
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950 flex items-center gap-4">
              <div className="rounded-xl bg-amber-50 p-3 text-amber-600 dark:bg-amber-900/20 dark:text-amber-400">
                <ShieldAlert size={24} />
              </div>
              <div>
                <div className="text-xs text-slate-400 dark:text-slate-500 font-bold">آخر نسخة احتياطية</div>
                <div className="text-xs font-black mt-1 text-slate-800 dark:text-slate-200">
                  {stats.data?.lastBackup ? (
                    <div>
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[10px] ml-1 font-bold ${
                          stats.data.lastBackup.status === "SUCCESS"
                            ? "bg-green-100 text-green-700 dark:bg-green-900/20 dark:text-green-400"
                            : "bg-red-100 text-red-700 dark:bg-red-900/20 dark:text-red-400"
                        }`}
                      >
                        {stats.data.lastBackup.status === "SUCCESS" ? "ناجحة" : "فاشلة"}
                      </span>
                      <span>{stats.data.lastBackup.backupType}</span>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        {new Date(stats.data.lastBackup.startedAt).toLocaleString("ar-SY-u-nu-latn")}
                      </div>
                    </div>
                  ) : (
                    "لم يتم العثور على سجل نسخ"
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Backup Service Section */}
          <div className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-950">
            <h3 className="text-base font-black text-slate-800 dark:text-slate-200 mb-4 flex items-center gap-2">
              <Database size={18} className="text-primary" />
              نظام النسخ الاحتياطي التلقائي واليدوي (.rmbak)
            </h3>

            <div className="grid grid-cols-2 gap-6">
              {/* Manual Trigger */}
              <div className="space-y-4 border-l border-slate-100 dark:border-slate-800 pl-6">
                <div className="text-sm font-bold text-slate-600 dark:text-slate-400">عمليات النسخ اليدوية والسريعة:</div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  يمكنك إنشاء نسخة احتياطية مشفرة ومضغوطة من قاعدة البيانات الحالية بالنظام في أي وقت يدوياً.
                  سيتم حفظها في مجلد النسخ المعتمد.
                </p>
                <div className="flex flex-wrap gap-2 pt-2">
                  <Button
                    type="button"
                    loading={runManualBackup.isPending}
                    onClick={() => runManualBackup.mutate()}
                  >
                    <Save size={16} />
                    إنشاء نسخة احتياطية الآن
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    loading={openBackupFolder.isPending}
                    onClick={() => openBackupFolder.mutate()}
                  >
                    <FolderOpen size={16} />
                    فتح مجلد النسخ
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    loading={verifyLatestBackup.isPending}
                    onClick={() => verifyLatestBackup.mutate()}
                  >
                    <CheckCircle size={16} />
                    اختبار استرجاع آخر نسخة
                  </Button>
                </div>
              </div>

              {/* Automatic Settings Form */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  saveBackupSettings.mutate(backupSettingsForm);
                }}
                className="space-y-4"
              >
                <div className="text-sm font-bold text-slate-600 dark:text-slate-400">إعدادات النسخ الاحتياطي:</div>
                <Field label="مسار مجلد حفظ النسخ الاحتياطية">
                  <Input
                    value={backupSettingsForm.backupDir}
                    onChange={(e) => setBackupSettingsForm({ ...backupSettingsForm, backupDir: e.target.value })}
                    required
                  />
                </Field>
                <div className="grid grid-cols-2 gap-4">
                  <Field label="نسخ احتياطي تلقائي عند الإغلاق">
                    <Select
                      value={backupSettingsForm.autoBackupOnClose ? "true" : "false"}
                      onChange={(e) =>
                        setBackupSettingsForm({
                          ...backupSettingsForm,
                          autoBackupOnClose: e.target.value === "true"
                        })
                      }
                    >
                      <option value="true">نعم، تفعيل</option>
                      <option value="false">لا، تعطيل</option>
                    </Select>
                  </Field>
                  <Field label="مدة الاحتفاظ بالنسخ الاحتياطية (أيام)">
                    <Input
                      type="number"
                      min={1}
                      max={365}
                      value={backupSettingsForm.retentionDays}
                      onChange={(e) =>
                        setBackupSettingsForm({
                          ...backupSettingsForm,
                          retentionDays: Number(e.target.value)
                        })
                      }
                      required
                    />
                  </Field>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <Field label="نسخ احتياطي مجدول (سيرفر / الجهاز الرئيسي)">
                    <Select
                      value={backupSettingsForm.scheduledBackupEnabled ? "true" : "false"}
                      onChange={(e) =>
                        setBackupSettingsForm({
                          ...backupSettingsForm,
                          scheduledBackupEnabled: e.target.value === "true"
                        })
                      }
                    >
                      <option value="true">نعم، تفعيل</option>
                      <option value="false">لا، تعطيل</option>
                    </Select>
                  </Field>
                  <Field label="الفاصل الزمني بين النسخ المجدولة (ساعات)">
                    <Input
                      type="number"
                      min={1}
                      max={168}
                      value={backupSettingsForm.scheduledBackupIntervalHours}
                      onChange={(e) =>
                        setBackupSettingsForm({
                          ...backupSettingsForm,
                          scheduledBackupIntervalHours: Number(e.target.value)
                        })
                      }
                      required
                    />
                  </Field>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  النسخ المجدول يعمل على جهاز السيرفر فقط ولا يعمل على أجهزة العملاء، ويُشفّر بمفتاح الاستعادة
                  (Recovery Key) الظاهر في صفحة إعدادات الشبكة، لذا احتفظ بالمفتاح في مكان آمن لاستخدامه عند الاستعادة.
                  اختر مسار حفظ على قرص خارجي أو مشاركة شبكة خارج جهاز السيرفر.
                </p>
                <div className="flex justify-end pt-2">
                  <Button type="submit" loading={saveBackupSettings.isPending}>
                    <Save size={16} />
                    حفظ الإعدادات
                  </Button>
                </div>
              </form>
            </div>
          </div>

          {/* Diagnostics Section */}
          <div className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-950">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-base font-black text-slate-800 dark:text-slate-200 flex items-center gap-2">
                <CheckCircle size={18} className="text-emerald-500" />
                فحص صحة النظام وسلامة قواعد العمل التشغيلية
              </h3>
              <Button
                type="button"
                loading={runDiagnostics.isPending}
                onClick={() => runDiagnostics.mutate()}
              >
                <RefreshCw size={16} className={runDiagnostics.isPending ? "animate-spin" : ""} />
                تشغيل فحص السلامة الآن
              </Button>
            </div>

            {diagnosticsResults.length === 0 ? (
              <div className="text-center py-8 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-slate-400 text-xs">
                انقر على زر "تشغيل فحص السلامة" لإجراء الفحص والتحقق من العدادات، الإيصالات اليتيمة، حركات الإسمنت والترتيبات.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-100 dark:border-slate-800 rounded-xl overflow-hidden">
                {diagnosticsResults.map((r, i) => (
                  <div
                    key={i}
                    className="flex justify-between items-center p-4 hover:bg-slate-50 dark:hover:bg-slate-900/50 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      {r.status === "SUCCESS" && (
                        <div className="h-8 w-8 rounded-full bg-green-50 text-green-600 flex items-center justify-center dark:bg-green-900/20 dark:text-green-400">
                          <CheckCircle size={18} />
                        </div>
                      )}
                      {r.status === "WARNING" && (
                        <div className="h-8 w-8 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center dark:bg-amber-900/20 dark:text-amber-400">
                          <AlertTriangle size={18} />
                        </div>
                      )}
                      {r.status === "FAILED" && (
                        <div className="h-8 w-8 rounded-full bg-red-50 text-red-600 flex items-center justify-center dark:bg-red-900/20 dark:text-red-400">
                          <ShieldAlert size={18} />
                        </div>
                      )}
                      <div>
                        <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                          {translateCheckType(r.checkType)}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{r.message}</div>
                      </div>
                    </div>
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-black border ${
                        r.status === "SUCCESS"
                          ? "bg-green-50 text-green-700 border-green-200 dark:bg-green-900/10 dark:text-green-400 dark:border-green-950"
                          : r.status === "WARNING"
                          ? "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/10 dark:text-amber-400 dark:border-amber-950"
                          : "bg-red-50 text-red-700 border-red-200 dark:bg-red-900/10 dark:text-red-400 dark:border-red-950"
                      }`}
                    >
                      {r.status === "SUCCESS" ? "سليم" : r.status === "WARNING" ? "تنبيه" : "فشل فحص"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* System Error Logs */}
          <div className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-950">
            <div className="flex justify-between items-center mb-6">
              <div>
                <h3 className="text-base font-black text-slate-800 dark:text-slate-200 flex items-center gap-2">
                  <ShieldAlert size={18} className="text-red-500" />
                  سجل الأخطاء الفنية للنظام (آخر 100 خطأ)
                </h3>
                <p className="text-[10px] text-slate-400 mt-1 leading-relaxed">
                  يحتوي هذا الجدول على كافة الأخطاء والانهيارات الفنية غير المتوقعة سواء في الـ Renderer أو Main process.
                </p>
              </div>

              <div className="flex items-center gap-3">
                <Field label="تصفية حسب الخطورة">
                  <Select value={errorSeverityFilter} onChange={(e) => setErrorSeverityFilter(e.target.value)}>
                    <option value="">كل درجات الخطورة</option>
                    <option value="INFO">INFO (معلومات)</option>
                    <option value="WARNING">WARNING (تحذير)</option>
                    <option value="ERROR">ERROR (خطأ فني)</option>
                    <option value="CRITICAL">CRITICAL (حرِج جداً)</option>
                  </Select>
                </Field>
                <Button
                  type="button"
                  variant="secondary"
                  loading={logs.isFetching}
                  onClick={() => void logs.refetch()}
                >
                  <RefreshCw size={14} className={logs.isFetching ? "animate-spin" : ""} />
                  تحديث
                </Button>
              </div>
            </div>

            {logs.isLoading ? (
              <div className="text-center py-12 text-slate-400 text-xs">جاري تحميل سجل الأخطاء...</div>
            ) : filteredLogs.length === 0 ? (
              <div className="text-center py-12 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-slate-400 text-xs">
                السجل فارغ! لا توجد أخطاء مسجلة تطابق التصفية المحددة.
              </div>
            ) : (
              <div className="border border-slate-100 dark:border-slate-800 rounded-xl overflow-hidden">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-900 font-bold border-b border-slate-100 dark:border-slate-800 text-slate-600 dark:text-slate-400">
                    <tr>
                      <th className="p-3" style={{ width: "10%" }}>
                        الخطورة
                      </th>
                      <th className="p-3" style={{ width: "15%" }}>
                        الوحدة / الصفحة
                      </th>
                      <th className="p-3" style={{ width: "40%" }}>
                        رسالة الخطأ
                      </th>
                      <th className="p-3" style={{ width: "20%" }}>
                        تاريخ الحدوث
                      </th>
                      <th className="p-3" style={{ width: "15%" }}>
                        الحالة
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredLogs.map((l) => {
                      const isExpanded = expandedErrorId === l.id;
                      return (
                        <>
                          <tr
                            key={l.id}
                            className={`hover:bg-slate-50/50 dark:hover:bg-slate-900/30 cursor-pointer ${
                              isExpanded ? "bg-slate-50/70 dark:bg-slate-900/50" : ""
                            }`}
                            onClick={() => setExpandedErrorId(isExpanded ? null : l.id)}
                          >
                            <td className="p-3">
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-black border ${
                                  l.severity === "CRITICAL"
                                    ? "bg-red-100 text-red-800 border-red-200 dark:bg-red-950/20 dark:text-red-400"
                                    : l.severity === "ERROR"
                                    ? "bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-950/20 dark:text-orange-400"
                                    : l.severity === "WARNING"
                                    ? "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/20 dark:text-amber-400"
                                    : "bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950/20 dark:text-blue-400"
                                }`}
                              >
                                {l.severity}
                              </span>
                            </td>
                            <td className="p-3">
                              <div className="font-bold text-slate-800 dark:text-slate-200">
                                {l.module}
                              </div>
                              <div className="text-[10px] text-slate-400 mt-0.5">{l.page || "-"}</div>
                            </td>
                            <td className="p-3 max-w-[200px] overflow-hidden text-ellipsis whitespace-nowrap">
                              <div className="font-bold text-slate-700 dark:text-slate-300">
                                {l.errorMessage}
                              </div>
                              <div className="text-[10px] text-slate-400 mt-0.5 font-mono">
                                الكود: {l.errorCode}
                              </div>
                            </td>
                            <td className="p-3 text-slate-500 dark:text-slate-400">
                              {new Date(l.occurredAt).toLocaleString("ar-SY-u-nu-latn")}
                            </td>
                            <td className="p-3" onClick={(e) => e.stopPropagation()}>
                              {l.resolvedAt ? (
                                <div className="text-green-600 dark:text-green-400 flex items-center gap-1">
                                  <CheckCircle size={14} />
                                  <span className="font-bold">محلول</span>
                                  <span className="text-[9px] text-slate-400">
                                    ({new Date(l.resolvedAt).toLocaleDateString("ar-SY-u-nu-latn")})
                                  </span>
                                </div>
                              ) : (
                                auth.has("system_maintenance.resolve_errors") && (
                                  <button
                                    onClick={() => setOpenResolveModalId(l.id)}
                                    className="px-3 py-1 rounded bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/30 dark:text-emerald-400 font-bold border border-emerald-200 dark:border-emerald-900/30 transition-all text-[11px]"
                                  >
                                    حل الخطأ
                                  </button>
                                )
                              )}
                            </td>
                          </tr>

                          {/* Expanded accordion with details / stacktrace */}
                          {isExpanded && (
                            <tr className="bg-slate-50/30 dark:bg-slate-900/20">
                              <td colSpan={5} className="p-4 border-t border-slate-100 dark:border-slate-800">
                                <div className="space-y-3">
                                  <div className="flex justify-between items-center text-xs">
                                    <div>
                                      <span className="font-bold text-slate-500 dark:text-slate-400 ml-2">
                                        معرف السجل:
                                      </span>
                                      <span className="font-mono text-slate-700 dark:text-slate-300">
                                        {l.id}
                                      </span>
                                    </div>
                                    {l.userId && (
                                      <div>
                                        <span className="font-bold text-slate-500 dark:text-slate-400 ml-2">
                                          المستخدم المسؤول:
                                        </span>
                                        <span className="font-mono text-slate-700 dark:text-slate-300">
                                          {l.userId}
                                        </span>
                                      </div>
                                    )}
                                  </div>

                                  {l.resolvedAt && (
                                    <div className="bg-green-50 dark:bg-green-950/20 p-3 rounded-lg border border-green-100 dark:border-green-950/50 text-[11px]">
                                      <div className="font-bold text-green-700 dark:text-green-400 flex items-center gap-1 mb-1">
                                        <Check size={14} />
                                        تفاصيل الحل:
                                      </div>
                                      <div className="text-green-600 dark:text-green-400 font-medium leading-relaxed">
                                        {l.resolutionNotes}
                                      </div>
                                    </div>
                                  )}

                                  {l.stackTrace && (
                                    <div className="space-y-1">
                                      <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                                        <FileText size={12} />
                                        سجل التتبع (Stack Trace):
                                      </div>
                                      <pre className="p-3 bg-slate-900 text-slate-300 font-mono text-[10px] rounded-lg overflow-auto max-h-60 text-left whitespace-pre-wrap break-all select-all">
                                        {l.stackTrace}
                                      </pre>
                                    </div>
                                  )}

                                  {l.metadataJson && l.metadataJson !== "{}" && (
                                    <div className="space-y-1">
                                      <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                                        بيانات التعريف الإضافية (Metadata JSON):
                                      </div>
                                      <pre className="p-3 bg-slate-900 text-emerald-400 font-mono text-[10px] rounded-lg overflow-auto max-h-40 text-left whitespace-pre select-all">
                                        {JSON.stringify(JSON.parse(l.metadataJson), null, 2)}
                                      </pre>
                                    </div>
                                  )}
                                </div>
                              </td>
                            </tr>
                          )}
                        </>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Resolve Error Modal */}
          <Modal
            title="تسجيل حل الخطأ الفني"
            open={openResolveModalId !== null}
            onClose={() => setOpenResolveModalId(null)}
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (openResolveModalId) {
                  resolveError.mutate({ errorId: openResolveModalId, notes: resolutionNotes });
                }
              }}
              className="space-y-4 text-right"
            >
              <p className="text-xs text-slate-500 leading-relaxed">
                يرجى كتابة الملاحظات الفنية أو تفاصيل الإجراء الذي تم اتخاذه لحل هذا الخطأ الفني وتوثيقه بالنظام.
              </p>
              <Field label="ملاحظات وتفاصيل حل الخطأ">
                <Textarea
                  value={resolutionNotes}
                  onChange={(e) => setResolutionNotes(e.target.value)}
                  placeholder="مثال: تم إصلاح القالب المتأثر، أو تم ضبط إعدادات العداد..."
                  required
                />
              </Field>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="secondary" onClick={() => setOpenResolveModalId(null)}>
                  إلغاء
                </Button>
                <Button type="submit" loading={resolveError.isPending}>
                  تأكيد حل الخطأ وحفظه
                </Button>
              </div>
            </form>
          </Modal>
        </div>
      )}
    </section>
  );
}

function OilStatusBadge({ status }: { status: string }): JSX.Element {
  const styles: Record<string, string> = {
    GOOD: "bg-green-100 text-green-700 dark:bg-green-950/20 dark:text-green-400",
    NEAR: "bg-amber-100 text-amber-700 dark:bg-amber-950/20 dark:text-amber-400",
    DUE: "bg-orange-100 text-orange-700 dark:bg-orange-950/20 dark:text-orange-400",
    OVERDUE: "bg-red-100 text-red-700 dark:bg-red-950/20 dark:text-red-400"
  };
  return (
    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${styles[status] ?? styles.GOOD}`}>
      {translateOilStatus(status)}
    </span>
  );
}

function translateOilStatus(status: string): string {
  const labels: Record<string, string> = {
    GOOD: "جيد",
    NEAR: "قريب من الغيار",
    DUE: "مطلوب غيار",
    OVERDUE: "متأخر"
  };
  return labels[status] ?? status;
}

function translateCheckType(type: string): string {
  const labels: Record<string, string> = {
    DB_CONNECTION: "الاتصال بقاعدة البيانات والجاهزية",
    RECENT_BACKUP: "تغطية النسخ الاحتياطي (آخر 24 ساعة)",
    DOCUMENT_COUNTERS: "سلاسل وعدادات المستندات الرسمية",
    ORPHANED_TICKETS: "إيصالات تسليم معلقة (بلا طلبية صالحة)",
    POSTED_WITHOUT_MOVEMENTS: "طلبيات مرحّلة بلا حركات إسمنت مخزنية",
    ORPHANED_MOVEMENTS: "حركات صرف مخزنية يتيمة بلا مستند طلبية",
    PRINT_TEMPLATES_VERSIONS: "حالة قوالب الطباعة ونسخ الـ HTML النشطة"
  };
  return labels[type] ?? type;
}
