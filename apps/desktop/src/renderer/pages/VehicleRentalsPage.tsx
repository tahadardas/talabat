import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { RefreshCw, Plus, Trash2, Printer, X, FileText } from "lucide-react";
import { DataTable } from "../components/DataTable";
import { Button, Field, Input, Select, PageTitle, StatCard, Modal } from "../components/ui";
import { invokeApi } from "../lib/api";
import { useAuth } from "../lib/auth";
import type { BootstrapData, LeasedOutTicketDetailsRow } from "../lib/types";

const todayStr = new Date().toISOString().slice(0, 10);

interface LeasedOutFilters {
  fromDate: string;
  toDate: string;
  vehicleId: string;
  customerName: string;
}

export function VehicleRentalsPage(): JSX.Element {
  const auth = useAuth();
  const queryClient = useQueryClient();

  const [filters, setFilters] = useState<LeasedOutFilters>({
    fromDate: todayStr,
    toDate: todayStr,
    vehicleId: "",
    customerName: ""
  });

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [printingReport, setPrintingReport] = useState(false);

  // New ticket state
  const [newTicket, setNewTicket] = useState({
    ticketDate: todayStr,
    vehicleId: "",
    customerName: "",
    deliveredQuantityM3: "",
    fuelConsumedLiters: "",
    notes: ""
  });

  // Queries
  const bootstrap = useQuery({
    queryKey: ["bootstrap"],
    queryFn: () => invokeApi<BootstrapData>("bootstrap.get", auth.token ?? undefined)
  });

  const ticketsQuery = useQuery({
    queryKey: ["leased-out-tickets", filters],
    queryFn: () => invokeApi<LeasedOutTicketDetailsRow[]>("leased_out.list", auth.token ?? undefined, filters),
    enabled: auth.has("vehicles.view")
  });

  // Mutators
  const createTicketMutation = useMutation({
    mutationFn: (data: typeof newTicket) =>
      invokeApi("leased_out.create", auth.token ?? undefined, {
        ticketDate: data.ticketDate,
        vehicleId: data.vehicleId,
        customerName: data.customerName,
        deliveredQuantityM3: data.deliveredQuantityM3 === "" ? 0 : parseFloat(data.deliveredQuantityM3),
        fuelConsumedLiters: data.fuelConsumedLiters === "" ? 0 : parseFloat(data.fuelConsumedLiters),
        notes: data.notes
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["leased-out-tickets"] });
      setIsCreateOpen(false);
      setNewTicket({
        ticketDate: todayStr,
        vehicleId: "",
        customerName: "",
        deliveredQuantityM3: "",
        fuelConsumedLiters: "",
        notes: ""
      });
    },
    onError: (err: any) => {
      alert(err.message || "فشلت عملية حفظ الإيصال.");
    }
  });

  const deleteTicketMutation = useMutation({
    mutationFn: (id: string) => invokeApi("leased_out.delete", auth.token ?? undefined, id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["leased-out-tickets"] });
    },
    onError: (err: any) => {
      alert(err.message || "فشلت عملية حذف الإيصال.");
    }
  });

  const tickets = ticketsQuery.data ?? [];
  const customers = bootstrap.data?.customers ?? [];
  const ownedVehicles = useMemo(
    () => (bootstrap.data?.vehicles ?? []).filter((v) => v.ownership === "owned"),
    [bootstrap.data?.vehicles]
  );

  // Stats calculation
  const stats = useMemo(() => {
    const totalLeases = tickets.length;
    const totalQty = tickets.reduce((acc, t) => acc + t.deliveredQuantityM3, 0);
    const totalFuel = tickets.reduce((acc, t) => acc + t.fuelConsumedLiters, 0);
    const fuelRatio = totalQty > 0 ? totalFuel / totalQty : 0;
    return { totalLeases, totalQty, totalFuel, fuelRatio };
  }, [tickets]);

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTicket.vehicleId) {
      alert("يرجى اختيار السيارة أو المضخة.");
      return;
    }
    if (!newTicket.customerName.trim()) {
      alert("يرجى كتابة اسم مجبل الخرسانة / الجهة المستأجرة.");
      return;
    }
    createTicketMutation.mutate(newTicket);
  };

  const handleDelete = (id: string, ticketNo: number) => {
    if (confirm(`هل أنت متأكد من رغبتك في حذف إيصال التأجير رقم ${ticketNo}؟`)) {
      deleteTicketMutation.mutate(id);
    }
  };

  const handleClearFilters = () => {
    setFilters({
      fromDate: todayStr,
      toDate: todayStr,
      vehicleId: "",
      customerName: ""
    });
  };

  const printStatement = async () => {
    const settings = bootstrap.data?.settings;
    if (!settings) {
      alert("إعدادات الشركة غير متوفرة لطباعة التقرير.");
      return;
    }
    setPrintingReport(true);
    try {
      const html = `
<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <title>كشف تشغيل وتأجير الآليات للغير</title>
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
      <div class="company-desc">هاتف: ${settings.phone}</div>
      <div class="company-desc">جوال: ${settings.mobile}</div>
      <div class="company-desc">${settings.address}</div>
    </div>
    <div class="header-col header-middle">
      <div class="logo-wrapper">
        <img class="logo-image" src="file:///${settings.logoPath.replace(/\\/g, "/")}" alt="Logo" />
      </div>
      <h1 class="title-ar">كشف تشغيل وتأجير الآليات للغير</h1>
      <h2 class="title-en">Leased Out Equipment Statement</h2>
    </div>
    <div class="header-col header-left">
      <div class="company-title">${settings.companyNameEn}</div>
      <div class="company-sub">Ready Mix Concrete</div>
      <div class="company-desc">Tel: ${settings.phone}</div>
      <div class="company-desc">Mob: ${settings.mobile}</div>
      <div class="company-desc">${settings.address}</div>
    </div>
  </div>

  <div class="info-container">
    <div>تاريخ الاستخراج : ${new Date().toLocaleDateString("ar-SY")}</div>
    <div style="text-align: left;">الفترة : من ${filters.fromDate} إلى ${filters.toDate}</div>
  </div>

  <div class="summary-cards">
    <div class="summary-card" style="background-color: #f0fdf4;">
      <div style="font-size: 9px; font-weight: 700; color: #166534;">عدد الإيصالات</div>
      <div style="font-size: 14px; font-weight: 800; color: #15803d; margin-top: 1mm;">${stats.totalLeases} إيصال</div>
    </div>
    <div class="summary-card" style="background-color: #fffbeb;">
      <div style="font-size: 9px; font-weight: 700; color: #92400e;">إجمالي الكميات م3</div>
      <div style="font-size: 14px; font-weight: 800; color: #b45309; margin-top: 1mm;">${stats.totalQty.toLocaleString("ar-SY")} م3</div>
    </div>
    <div class="summary-card" style="background-color: #fff7ed;">
      <div style="font-size: 9px; font-weight: 700; color: #9a3412;">المازوت المستهلك</div>
      <div style="font-size: 14px; font-weight: 800; color: #c2410c; margin-top: 1mm;">${stats.totalFuel.toLocaleString("ar-SY")} لتر</div>
    </div>
    <div class="summary-card" style="background-color: #fef2f2;">
      <div style="font-size: 9px; font-weight: 700; color: #991b1b;">معدل الاستهلاك (لتر/م3)</div>
      <div style="font-size: 14px; font-weight: 800; color: #b91c1c; margin-top: 1mm;">${stats.fuelRatio.toFixed(2)} لتر/م3</div>
    </div>
  </div>

  <table class="data-table">
    <thead>
      <tr>
        <th style="width: 10%;">الإيصال</th>
        <th style="width: 15%;">التاريخ</th>
        <th style="width: 15%;">رقم الآلية</th>
        <th style="width: 15%;">رقم اللوحة</th>
        <th style="width: 20%;">الجهة المستأجرة</th>
        <th style="width: 12%;">الكمية م3</th>
        <th style="width: 13%;">المازوت (لتر)</th>
      </tr>
    </thead>
    <tbody>
      ${
        tickets.length === 0
          ? `<tr><td colspan="7">لا توجد إيصالات تأجير للغير مسجلة للفترة المحددة</td></tr>`
          : tickets
              .map(
                (t) => `
        <tr>
          <td style="font-weight: 800;">${t.ticketNo}</td>
          <td>${t.ticketDate}</td>
          <td style="font-weight: 800;">${t.vehicleNo}</td>
          <td>${t.plateNo}</td>
          <td>${t.customerName}</td>
          <td style="font-weight: 800;">${t.deliveredQuantityM3.toLocaleString("ar-SY")} م3</td>
          <td style="font-weight: 800;">${t.fuelConsumedLiters.toLocaleString("ar-SY")} لتر</td>
        </tr>
      `
              )
              .join("")
      }
    </tbody>
  </table>

  <hr class="divider" />

  <div class="signatures-section">
    <div class="signature-col">توقيع مسؤول الحركة</div>
    <div class="signature-col">توقيع المحاسب المالي</div>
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

  const columns: Array<ColumnDef<LeasedOutTicketDetailsRow>> = [
    {
      header: "رقم الإيصال",
      cell: ({ row }) => <span className="font-extrabold text-accent">{row.original.ticketNo}</span>
    },
    {
      header: "التاريخ",
      accessorKey: "ticketDate"
    },
    {
      header: "الآلية / الجبالة",
      cell: ({ row }) => (
        <span className="font-bold text-slate-700">
          {row.original.vehicleNo} ({row.original.plateNo})
        </span>
      )
    },
    {
      header: "النوع",
      cell: ({ row }) => <span>{row.original.vehicleType === "MIXER" ? "جبالة" : "مضخة"}</span>
    },
    {
      header: "الجهة المستأجرة",
      accessorKey: "customerName"
    },
    {
      header: "الكمية م3",
      cell: ({ row }) => (
        <span className="font-bold text-emerald-600">
          {row.original.deliveredQuantityM3.toLocaleString("ar-SY")} م3
        </span>
      )
    },
    {
      header: "المازوت المستهلك",
      cell: ({ row }) => (
        <span className="font-bold text-amber-600">
          {row.original.fuelConsumedLiters.toLocaleString("ar-SY")} لتر
        </span>
      )
    },
    {
      header: "ملاحظات",
      accessorKey: "notes"
    },
    {
      header: "الإجراءات",
      cell: ({ row }) => (
        <Button
          type="button"
          variant="danger"
          className="h-8 w-8 p-0"
          onClick={() => handleDelete(row.original.id, row.original.ticketNo)}
          title="حذف"
        >
          <Trash2 size={14} />
        </Button>
      )
    }
  ];

  return (
    <section className="space-y-6">
      <PageTitle
        title="تشغيل وتأجير الآليات للغير"
        actions={
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              loading={ticketsQuery.isFetching}
              onClick={() => void ticketsQuery.refetch()}
            >
              <RefreshCw size={16} className={ticketsQuery.isFetching ? "animate-spin" : ""} />
              تحديث
            </Button>
            <Button type="button" variant="secondary" onClick={printStatement} loading={printingReport}>
              <Printer size={16} />
              طباعة كشف
            </Button>
            <Button type="button" variant="primary" onClick={() => setIsCreateOpen(true)}>
              <Plus size={16} />
              تسجيل إيصال تأجير
            </Button>
          </div>
        }
      />

      {/* Filter panel */}
      <section className="rounded-xl border border-line bg-white p-4 shadow-sm">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-4 items-end">
          <Field label="من تاريخ">
            <Input
              type="date"
              value={filters.fromDate}
              onChange={(e) => setFilters({ ...filters, fromDate: e.target.value })}
            />
          </Field>
          <Field label="إلى تاريخ">
            <Input
              type="date"
              value={filters.toDate}
              onChange={(e) => setFilters({ ...filters, toDate: e.target.value })}
            />
          </Field>
          <Field label="الآلية / السيارة">
            <Select
              value={filters.vehicleId}
              onChange={(e) => setFilters({ ...filters, vehicleId: e.target.value })}
            >
              <option value="">كل السيارات والآليات</option>
              {ownedVehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.vehicleNo} ({v.plateNo}) - {v.type === "MIXER" ? "جبالة" : "مضخة"}
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid grid-cols-[1fr_auto] gap-2 items-end">
            <Field label="اسم المجبل / الجهة المستأجرة">
              <Input
                type="text"
                placeholder="ابحث باسم المجبل..."
                value={filters.customerName}
                onChange={(e) => setFilters({ ...filters, customerName: e.target.value })}
              />
            </Field>
            <Button type="button" variant="secondary" onClick={handleClearFilters} title="مسح التصفية">
              <X size={16} />
            </Button>
          </div>
        </div>
      </section>

      {/* Quick stats grid */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <StatCard title="إجمالي عدد الإيصالات" value={`${stats.totalLeases} إيصال`} />
        <StatCard title="إجمالي الكميات المنقولة م3" value={`${stats.totalQty.toLocaleString("ar-SY")} م3`} />
        <StatCard title="إجمالي المازوت المستهلك" value={`${stats.totalFuel.toLocaleString("ar-SY")} لتر`} />
        <StatCard title="معدل استهلاك المازوت" value={`${stats.fuelRatio.toFixed(2)} لتر/م3`} />
      </section>

      {/* Main tickets list */}
      <section className="space-y-2">
        <h2 className="text-sm font-black text-slate-500 uppercase tracking-wider">سجل تأجير الآليات اليومي</h2>
        <DataTable
          data={tickets}
          columns={columns}
          empty="لا توجد إيصالات تأجير للغير مسجلة للفترة المحددة"
        />
      </section>

      {/* Create Ticket Modal */}
      <Modal title="تسجيل إيصال تشغيل وتأجير آلية للغير" open={isCreateOpen} onClose={() => setIsCreateOpen(false)}>
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Field label="التاريخ">
              <Input
                type="date"
                required
                value={newTicket.ticketDate}
                onChange={(e) => setNewTicket({ ...newTicket, ticketDate: e.target.value })}
              />
            </Field>
            <Field label="الآلية / الجبالة / المضخة">
              <Select
                required
                value={newTicket.vehicleId}
                onChange={(e) => setNewTicket({ ...newTicket, vehicleId: e.target.value })}
              >
                <option value="">اختر الآلية...</option>
                {ownedVehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.vehicleNo} ({v.plateNo}) - {v.type === "MIXER" ? "جبالة" : "مضخة"}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <Field label="اسم المجبل / الجهة المستأجرة (يدوياً)">
            <Input
              type="text"
              required
              placeholder="اكتب اسم مجبل الخرسانة هنا..."
              value={newTicket.customerName}
              onChange={(e) => setNewTicket({ ...newTicket, customerName: e.target.value })}
            />
          </Field>

          <div className="grid grid-cols-2 gap-4">
            <Field label="كم من الأمتار نقلت (م3)">
              <Input
                type="number"
                step="0.01"
                placeholder="اتركه فارغاً أو اكتب الكمية..."
                value={newTicket.deliveredQuantityM3}
                onChange={(e) => setNewTicket({ ...newTicket, deliveredQuantityM3: e.target.value })}
              />
            </Field>
            <Field label="كم لتر مازوت صرفت (لتر)">
              <Input
                type="number"
                step="0.01"
                placeholder="اتركه فارغاً أو اكتب كمية المازوت..."
                value={newTicket.fuelConsumedLiters}
                onChange={(e) => setNewTicket({ ...newTicket, fuelConsumedLiters: e.target.value })}
              />
            </Field>
          </div>

          <Field label="ملاحظات تشغيلية">
            <Input
              type="text"
              placeholder="اكتب أي ملاحظات إضافية هنا..."
              value={newTicket.notes}
              onChange={(e) => setNewTicket({ ...newTicket, notes: e.target.value })}
            />
          </Field>

          <div className="flex justify-end gap-2 pt-4">
            <Button type="button" variant="secondary" onClick={() => setIsCreateOpen(false)}>
              إلغاء
            </Button>
            <Button type="submit" variant="primary" loading={createTicketMutation.isPending}>
              حفظ الإيصال
            </Button>
          </div>
        </form>
      </Modal>
    </section>
  );
}
