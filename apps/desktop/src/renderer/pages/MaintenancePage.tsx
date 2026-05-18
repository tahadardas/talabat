import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Plus, RefreshCw, Search, X, Printer } from "lucide-react";
import { normalizeArabicSearchText } from "@ready-mix/domain";
import { DataTable } from "../components/DataTable";
import { Button, Field, Input, Modal, PageTitle, Select, Textarea } from "../components/ui";
import { invokeApi } from "../lib/api";
import { useAuth } from "../lib/auth";
import type { BootstrapData, OilReportRow } from "../lib/types";

const today = new Date().toISOString().slice(0, 10);

export function MaintenancePage(): JSX.Element {
  const auth = useAuth();
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState({ vehicleId: "", changedAt: today, odometerKm: 0, notes: "" });
  const [search, setSearch] = useState("");
  const [vehicleId, setVehicleId] = useState("");
  const [status, setStatus] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [printingReport, setPrintingReport] = useState(false);

  const printOilReport = async () => {
    const settings = bootstrap.data?.settings;
    if (!settings) {
      alert("إعدادات الشركة غير متوفرة لطباعة التقرير.");
      return;
    }
    setPrintingReport(true);
    try {
      const goodCount = filteredReport.filter(r => r.status === 'GOOD').length;
      const nearCount = filteredReport.filter(r => r.status === 'NEAR').length;
      const dueCount = filteredReport.filter(r => r.status === 'DUE').length;
      const overdueCount = filteredReport.filter(r => r.status === 'OVERDUE').length;

      const html = `
<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <title>تقرير الصيانة وغيار الزيت</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&display=swap');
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
      <div class="company-title">${settings.companyNameAr}</div>
      <div class="company-sub">بيتون مجبول - مواد بناء</div>
      <div class="company-desc">${settings.address}</div>
      <div class="company-desc">هاتف : ${settings.phone}</div>
      <div class="company-desc">موبايل : ${settings.mobile}</div>
    </div>
    
    <div class="header-col header-middle">
      <div class="logo-wrapper">
        <img class="logo-image" src="${settings.logoPath}" alt="الشعار" onError="this.style.display='none'" />
      </div>
      <h1 class="title-ar">تقرير الصيانة وغيار الزيت</h1>
      <h2 class="title-en">MAINTENANCE & OIL CHANGE REPORT</h2>
    </div>

    <div class="header-col header-left">
      <div class="company-title">${settings.companyNameEn}</div>
      <div class="company-sub">Ready Concrete - Building Materials</div>
      <div class="company-desc">${settings.address}</div>
      <div class="company-desc">Phone : ${settings.phone}</div>
      <div class="company-desc">Mobile : ${settings.mobile}</div>
    </div>
  </div>

  <div class="info-container">
    <div>نوع التقرير : تقرير صيانة وغيار زيت السيارات للأسطول</div>
    <div style="text-align: left;">التاريخ : ${new Date().toLocaleDateString('ar-SY')}</div>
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
      ${filteredReport.map(r => `
        <tr>
          <td style="font-weight: 800;">${r.vehicleNo}</td>
          <td>${r.plateNo}</td>
          <td>${r.vehicleType === 'PUMP' ? 'مضخة' : 'جبالة'}</td>
          <td>${r.lastOilChangeAt || "لم يسجل بعد"}</td>
          <td style="font-weight: 800;">${r.distanceSinceLastOilChangeKm.toLocaleString('ar-SY')} ${r.vehicleType === 'PUMP' ? 'م³' : 'كم'}</td>
          <td>
            <span class="badge" style="
              ${r.status === 'GOOD' ? 'background-color: #dcfce7; color: #15803d; border-color: #bbf7d0;' : ''}
              ${r.status === 'NEAR' ? 'background-color: #fef3c7; color: #b45309; border-color: #fde68a;' : ''}
              ${r.status === 'DUE' ? 'background-color: #ffedd5; color: #c2410c; border-color: #fed7aa;' : ''}
              ${r.status === 'OVERDUE' ? 'background-color: #fee2e2; color: #b91c1c; border-color: #fecaca;' : ''}
            ">
              ${r.status === 'GOOD' ? 'جيد' : ''}
              ${r.status === 'NEAR' ? 'قريب من الغيار' : ''}
              ${r.status === 'DUE' ? 'مطلوب غيار' : ''}
              ${r.status === 'OVERDUE' ? 'متأخر جداً' : ''}
            </span>
          </td>
        </tr>
      `).join('')}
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
      await invokeApi("print.html", auth.token ?? undefined, { html });
    } catch (err) {
      alert((err as Error).message);
    } finally {
      setPrintingReport(false);
    }
  };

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

  const mutation = useMutation({
    mutationFn: () => invokeApi("maintenance.addOilChange", auth.token ?? undefined, values),
    onSuccess: async () => {
      setOpen(false);
      await client.invalidateQueries({ queryKey: ["oil-report"] });
    }
  });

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
          {row.original.distanceSinceLastOilChangeKm.toLocaleString("ar-SY")}{" "}
          {row.original.vehicleType === "PUMP" ? "م³" : "كم"}
        </span>
      )
    },
    {
      header: "الحالة",
      cell: ({ row }) => <OilStatusBadge status={row.original.status} />
    }
  ];

  return (
    <section>
      <PageTitle
        title="الصيانة وغيار الزيت"
        actions={
          <div className="flex gap-2">
            <Button type="button" variant="secondary" loading={printingReport} onClick={printOilReport}>
              <Printer size={16} />
              طباعة التقرير
            </Button>
            {auth.has("maintenance.create_oil_change") && (
              <Button type="button" onClick={() => setOpen(true)}>
                <Plus size={16} />
                إضافة غيار زيت
              </Button>
            )}
          </div>
        }
      />
      <section className="mb-4 rounded-lg border border-line bg-white p-3 shadow-sm">
        <div className="grid grid-cols-[minmax(220px,1fr)_180px_160px_160px_160px_auto_auto] items-end gap-3">
          <Field label="بحث">
            <div className="relative">
              <Search size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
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
          <Button type="button" variant="secondary" loading={report.isFetching} onClick={() => void report.refetch()}>
            <RefreshCw size={16} className={report.isFetching ? "animate-spin" : ""} />
            تحديث
          </Button>
        </div>
        <div className="mt-3 text-xs font-semibold text-slate-500">النتائج المعروضة: {filteredReport.length}</div>
      </section>

      <DataTable data={filteredReport} columns={columns} />

      <Modal title="إضافة غيار زيت" open={open} onClose={() => setOpen(false)}>
        <form
          className="grid grid-cols-2 gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            mutation.mutate();
          }}
        >
          <Field label="السيارة">
            <Select value={values.vehicleId} onChange={(event) => setValues({ ...values, vehicleId: event.target.value })}>
              <option value="">اختر</option>
              {companyVehicles.map((vehicle) => (
                <option key={vehicle.id} value={vehicle.id}>
                  {vehicle.vehicleNo} - {vehicle.plateNo}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="التاريخ">
            <Input type="date" value={values.changedAt} onChange={(event) => setValues({ ...values, changedAt: event.target.value })} />
          </Field>
          <Field label="عداد السيارة">
            <Input
              type="number"
              value={values.odometerKm}
              onChange={(event) => setValues({ ...values, odometerKm: Number(event.target.value) })}
            />
          </Field>
          <Field label="ملاحظات">
            <Textarea value={values.notes} onChange={(event) => setValues({ ...values, notes: event.target.value })} />
          </Field>
          <div className="col-span-2 flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
              إلغاء
            </Button>
            <Button type="submit">حفظ</Button>
          </div>
        </form>
      </Modal>
    </section>
  );
}

function OilStatusBadge({ status }: { status: string }): JSX.Element {
  const styles: Record<string, string> = {
    GOOD: "bg-green-100 text-green-700",
    NEAR: "bg-amber-100 text-amber-700",
    DUE: "bg-orange-100 text-orange-700",
    OVERDUE: "bg-red-100 text-red-700"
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
