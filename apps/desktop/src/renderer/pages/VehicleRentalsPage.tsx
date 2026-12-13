import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { FileText, RefreshCw, Plus, Trash2, Printer, X } from "lucide-react";
import defaultBrandLogoUrl from "../assets/ready-mix-logo.png?inline";
import { DataTable } from "../components/DataTable";
import { FilterPanel } from "../components/FilterPanel";
import { Button, Field, Input, Select, PageTitle, StatCard, Modal } from "../components/ui";
import { invokeApi } from "../lib/api";
import { buildLeasedOutStatementHtml } from "../lib/printDocuments";
import { useAuth } from "../lib/auth";
import type { BootstrapData, LeasedOutTicketDetailsRow } from "../lib/types";
import { useToast } from "../components/ToastProvider";
import { ConfirmDialog } from "../components/ConfirmDialog";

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
  const toast = useToast();

  const [filters, setFilters] = useState<LeasedOutFilters>({
    fromDate: todayStr,
    toDate: todayStr,
    vehicleId: "",
    customerName: ""
  });

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [printingReport, setPrintingReport] = useState(false);
  const [exportingReport, setExportingReport] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; ticketNo: number } | null>(null);
  const [deleteReason, setDeleteReason] = useState("");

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
      toast.showToast("تم حفظ إيصال التأجير بنجاح.", "success");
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
      toast.showToast(err.message || "فشلت عملية حفظ الإيصال.", "error");
    }
  });

  const deleteTicketMutation = useMutation({
    mutationFn: (request: { id: string; reason: string }) => invokeApi("leased_out.delete", auth.token ?? undefined, request),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["leased-out-tickets"] });
      setDeleteTarget(null);
      setDeleteReason("");
      toast.showToast("تم حذف إيصال التأجير بنجاح.", "success");
    },
    onError: (err: any) => {
      toast.showToast(err.message || "فشلت عملية حذف الإيصال.", "error");
    }
  });

  const tickets = ticketsQuery.data ?? [];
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
      toast.showToast("يرجى اختيار السيارة أو المضخة.", "warning");
      return;
    }
    if (!newTicket.customerName.trim()) {
      toast.showToast("يرجى كتابة اسم مجبل الخرسانة / الجهة المستأجرة.", "warning");
      return;
    }
    createTicketMutation.mutate(newTicket);
  };

  const handleDelete = (id: string, ticketNo: number) => {
    setDeleteTarget({ id, ticketNo });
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
      toast.showToast("إعدادات الشركة غير متوفرة لطباعة التقرير.", "error");
      return;
    }

    setPrintingReport(true);
    try {
      const html = buildLeasedOutStatementHtml({
        settings,
        tickets,
        filters,
        fallbackLogoSource: defaultBrandLogoUrl
      });
      await invokeApi("print.html", auth.token ?? undefined, {
        html,
        pageSize: "A4",
        orientation: "portrait",
        marginMm: 10,
        silent: false
      });
    } catch (error) {
      toast.showToast((error as Error).message, "error");
    } finally {
      setPrintingReport(false);
    }
  };

  const exportStatementPdf = async () => {
    const settings = bootstrap.data?.settings;
    if (!settings) {
      toast.showToast("إعدادات الشركة غير متوفرة لتصدير التقرير.", "error");
      return;
    }

    setExportingReport(true);
    try {
      const html = buildLeasedOutStatementHtml({
        settings,
        tickets,
        filters,
        fallbackLogoSource: defaultBrandLogoUrl
      });
      await invokeApi("print.exportPdf", auth.token ?? undefined, {
        html,
        defaultFileName: `leased-out-${filters.fromDate}-${filters.toDate}.pdf`,
        pageSize: "A4",
        orientation: "portrait",
        marginMm: 10
      });
    } catch (error) {
      toast.showToast((error as Error).message, "error");
    } finally {
      setExportingReport(false);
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
          {row.original.deliveredQuantityM3.toLocaleString("en-US")} م3
        </span>
      )
    },
    {
      header: "المازوت المستهلك",
      cell: ({ row }) => (
        <span className="font-bold text-amber-600">
          {row.original.fuelConsumedLiters.toLocaleString("en-US")} لتر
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
        auth.has("vehicles.edit") ? (
          <Button
            type="button"
            variant="danger"
            className="h-8 w-8 p-0"
            onClick={() => handleDelete(row.original.id, row.original.ticketNo)}
            title="حذف"
          >
            <Trash2 size={14} />
          </Button>
        ) : null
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
            {auth.has("reports.print") && (
              <Button type="button" variant="secondary" onClick={printStatement} loading={printingReport}>
                <Printer size={16} />
                طباعة كشف
              </Button>
            )}
            {auth.has("reports.export_pdf") && (
              <Button type="button" variant="secondary" onClick={exportStatementPdf} loading={exportingReport}>
                <FileText size={16} />
                PDF
              </Button>
            )}
            {auth.has("vehicles.edit") && (
              <Button type="button" variant="primary" onClick={() => setIsCreateOpen(true)}>
                <Plus size={16} />
                تسجيل إيصال تأجير
              </Button>
            )}
          </div>
        }
      />

      {/* Filter panel */}
      <FilterPanel
        className="rounded-xl border border-line bg-white shadow-sm"
        filtersActive={Boolean(
          filters.vehicleId || filters.customerName || filters.fromDate !== todayStr || filters.toDate !== todayStr
        )}
      >
        <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-2 xl:grid-cols-4">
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
      </FilterPanel>
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard title="إجمالي عدد الإيصالات" value={`${stats.totalLeases} إيصال`} />
        <StatCard title="إجمالي الكميات المنقولة م3" value={`${stats.totalQty.toLocaleString("en-US")} م3`} />
        <StatCard title="إجمالي المازوت المستهلك" value={`${stats.totalFuel.toLocaleString("en-US")} لتر`} />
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
                min="0"
                placeholder="اتركه فارغاً أو اكتب الكمية..."
                value={newTicket.deliveredQuantityM3}
                onChange={(e) => setNewTicket({ ...newTicket, deliveredQuantityM3: e.target.value })}
              />
            </Field>
            <Field label="كم لتر مازوت صرفت (لتر)">
              <Input
                type="number"
                step="0.01"
                min="0"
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

      <ConfirmDialog
        open={deleteTarget !== null}
        title="حذف إيصال التأجير"
        message={`هل أنت متأكد من رغبتك في حذف إيصال التأجير رقم ${deleteTarget?.ticketNo}؟ لا يمكن التراجع عن هذه العملية.`}
        confirmLabel="نعم، حذف الإيصال"
        cancelLabel="إلغاء"
        dangerous
        reasonRequired
        reason={deleteReason}
        onReasonChange={setDeleteReason}
        loading={deleteTicketMutation.isPending}
        onConfirm={() => {
          if (deleteTarget) {
            deleteTicketMutation.mutate({ id: deleteTarget.id, reason: deleteReason });
          }
        }}
        onCancel={() => {
          setDeleteReason("");
          setDeleteTarget(null);
        }}
      />
    </section>
  );
}
