import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { AlertTriangle, Edit, FilePlus2, Printer, RefreshCw, RotateCcw, Send, Truck, ChevronDown, ChevronUp, Filter, Eye, EyeOff, Trash2, Edit3, FileText } from "lucide-react";
import { DataTable } from "../components/DataTable";
import { Button, Field, Input, Modal, PageTitle, Select, StatCard, Textarea } from "../components/ui";
import { invokeApi } from "../lib/api";
import { useAuth } from "../lib/auth";
import { cn } from "../lib/cn";
import { CustomerCombobox } from "../components/search/CustomerCombobox";
import { ProjectCombobox } from "../components/search/ProjectCombobox";
import { VehicleCombobox } from "../components/search/VehicleCombobox";
import { DriverCombobox } from "../components/search/DriverCombobox";
import { GradeCombobox } from "../components/search/GradeCombobox";
import { CastElementCombobox } from "../components/search/CastElementCombobox";
import { DelegateCombobox } from "../components/search/DelegateCombobox";
import { PumpTypeCombobox } from "../components/search/PumpTypeCombobox";
import { MixtureCombobox } from "../components/search/MixtureCombobox";
import type { BootstrapData, DeliveryTicket, OrderDetails, OrderListRow, OrdersDaySummary, RenderedDocument } from "../lib/types";
import type { SearchNavigationTarget } from "../components/Layout";

const today = new Date().toISOString().slice(0, 10);

const orderSchema = z.object({
  orderDate: z.string().min(1, "التاريخ مطلوب"),
  customerId: z.string().min(1, "الزبون مطلوب").uuid("الزبون غير صالح"),
  projectId: z.string().min(1, "المشروع مطلوب").uuid("المشروع غير صالح"),
  concreteGradeId: z.preprocess((val) => val === "" ? null : val, z.string().uuid("العيار غير صالح").nullable().optional()),
  mixtureId: z.preprocess((val) => val === "" ? null : val, z.string().uuid("الخلطة غير صالحة").nullable().optional()),
  requestedQuantityM3: z.preprocess(
    (val) => (val === "" || val === null || val === undefined ? undefined : Number(val)),
    z.number({ message: "الكمية المطلوبة مطلوبة" }).positive("الكمية المطلوبة يجب أن تكون أكبر من صفر")
  ),
  distanceKm: z.preprocess(
    (val) => (val === "" || val === null || val === undefined ? undefined : Number(val)),
    z.number({ message: "المسافة مطلوبة" }).positive("المسافة يجب أن تكون أكبر من صفر")
  ),
  pumpType: z.string().optional().default(""),
  pumpTypeId: z.preprocess((val) => val === "" ? null : val, z.string().uuid().nullable().optional()),
  delegateId: z.preprocess((val) => val === "" ? null : val, z.string().uuid().nullable().optional()),
  castElementId: z.preprocess((val) => val === "" ? null : val, z.string().uuid().nullable().optional()),
  pumpOwnership: z.enum(["owned", "rented"], { 
    message: "ملكية المضخة مطلوبة"
  })
}).refine((data) => {
  // Either concreteGradeId or mixtureId must be provided, but not both
  const hasGrade = !!data.concreteGradeId;
  const hasMixture = !!data.mixtureId;
  return (hasGrade || hasMixture) && !(hasGrade && hasMixture);
}, {
  message: "يجب تحديد إما العيار أو الخلطة، وليس كلاهما معاً",
  path: ["concreteGradeId"]
});

const ticketSchema = z.object({
  ticketDate: z.string().min(1, "التاريخ مطلوب"),
  departureTime: z.string().min(1, "وقت المغادرة مطلوب"),
  vehicleId: z.string().uuid("السيارة غير صالحة"),
  vehicleOwnership: z.enum(["owned", "rented"]).default("owned"),
  driverId: z.string().uuid("السائق غير صالح"),
  deliveredQuantityM3: z.preprocess(
    (val) => (val === "" || val === null || val === undefined ? undefined : Number(val)),
    z.number({ message: "الكمية مطلوبة" }).positive("الكمية يجب أن تكون أكبر من صفر")
  )
});

type OrderFormInput = z.input<typeof orderSchema>;
type OrderValues = z.output<typeof orderSchema>;
type TicketFormInput = z.input<typeof ticketSchema>;
type TicketValues = z.output<typeof ticketSchema>;

interface PendingSearchFocus {
  orderId: string;
  ticketId: string | null;
  date: string | null;
  label: string;
  nonce: number;
}

interface BulkPostOrdersResult {
  totalMatchedCount: number;
  postableCount: number;
  postedCount: number;
  failed: Array<{
    orderId: string;
    orderNo: number;
    reason: string;
  }>;
}

interface ContextMenuState {
  x: number;
  y: number;
  type: "order" | "ticket";
  id: string;
  data: any;
}

interface DeleteBlocker {
  type: string;
  label: string;
  count: number;
  examples: string[];
}

interface DeleteSafetyResult {
  canDelete: boolean;
  blockers: DeleteBlocker[];
}

interface DeleteDialogState {
  type: "order" | "ticket";
  id: string;
  title: string;
  loading: boolean;
  safety: DeleteSafetyResult | null;
  printedWarning?: string;
}

export function OrdersPage({ navigationTarget = null }: { navigationTarget?: SearchNavigationTarget | null }): JSX.Element {
  const auth = useAuth();
  const client = useQueryClient();
  const ordersSectionRef = useRef<HTMLElement | null>(null);
  const ticketsSectionRef = useRef<HTMLElement | null>(null);
  const [selectedDate, setSelectedDate] = useState(today);
  const [orderSearch, setOrderSearch] = useState("");
  const [filterPostingStatus, setFilterPostingStatus] = useState("");
  const [filterCustomerId, setFilterCustomerId] = useState("");
  const [filterProjectId, setFilterProjectId] = useState("");
  const [filterPumpTypeId, setFilterPumpTypeId] = useState("");
  const [filterMaterialKey, setFilterMaterialKey] = useState("");
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [orderModalOpen, setOrderModalOpen] = useState(false);
  const [ticketModalOpen, setTicketModalOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState<OrderDetails | null>(null);
  const [editingTicket, setEditingTicket] = useState<DeliveryTicket | null>(null);
  const [unpostOrderId, setUnpostOrderId] = useState<string | null>(null);
  const [postAllConfirmOpen, setPostAllConfirmOpen] = useState(false);
  const [preview, setPreview] = useState<RenderedDocument | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [quickAddCustomerOpen, setQuickAddCustomerOpen] = useState(false);
  const [quickAddCustomerName, setQuickAddCustomerName] = useState("");
  const [noProjectWarningOpen, setNoProjectWarningOpen] = useState(false);
  const [quickAddProjectOpen, setQuickAddProjectOpen] = useState(false);
  const [lastCreatedCustomerId, setLastCreatedCustomerId] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(true);
  const [showStats, setShowStats] = useState(true);
  const [pendingSearchFocus, setPendingSearchFocus] = useState<PendingSearchFocus | null>(null);
  const [searchFocusMessage, setSearchFocusMessage] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [deleteDialog, setDeleteDialog] = useState<DeleteDialogState | null>(null);
  const [statementModalOpen, setStatementModalOpen] = useState(false);
  const [statementCustomerId, setStatementCustomerId] = useState("");
  const [statementCustomerName, setStatementCustomerName] = useState("");
  const [statementOrders, setStatementOrders] = useState<OrderListRow[]>([]);
  const [statementLoading, setStatementLoading] = useState(false);
  const [printingStatement, setPrintingStatement] = useState(false);

  const bootstrap = useQuery({
    queryKey: ["bootstrap"],
    queryFn: () => invokeApi<BootstrapData>("bootstrap.get", auth.token ?? undefined)
  });

  const orderListFilters = useMemo(() => {
    const filters: Record<string, string> = {
      fromDate: selectedDate,
      toDate: selectedDate
    };
    const trimmedSearch = orderSearch.trim();
    if (trimmedSearch) {
      filters.search = trimmedSearch;
    }
    if (filterPostingStatus) {
      filters.postingStatus = filterPostingStatus;
    }
    if (filterCustomerId) {
      filters.customerId = filterCustomerId;
    }
    if (filterProjectId) {
      filters.projectId = filterProjectId;
    }
    if (filterPumpTypeId) {
      filters.pumpTypeId = filterPumpTypeId;
    }
    if (filterMaterialKey.startsWith("grade:")) {
      filters.concreteGradeId = filterMaterialKey.slice("grade:".length);
    }
    if (filterMaterialKey.startsWith("mixture:")) {
      filters.mixtureId = filterMaterialKey.slice("mixture:".length);
    }
    return filters;
  }, [
    filterCustomerId,
    filterMaterialKey,
    filterPostingStatus,
    filterProjectId,
    filterPumpTypeId,
    orderSearch,
    selectedDate
  ]);

  const orders = useQuery({
    queryKey: ["orders", orderListFilters],
    queryFn: () => invokeApi<OrderListRow[]>("orders.list", auth.token ?? undefined, orderListFilters)
  });

  const summary = useQuery({
    queryKey: ["orders-summary", selectedDate],
    queryFn: () => invokeApi<OrdersDaySummary>("orders.summary", auth.token ?? undefined, selectedDate)
  });

  const details = useQuery({
    queryKey: ["order-details", selectedOrderId],
    queryFn: () => invokeApi<OrderDetails>("orders.get", auth.token ?? undefined, selectedOrderId ?? ""),
    enabled: Boolean(selectedOrderId)
  });

  useEffect(() => {
    if (!navigationTarget) {
      setPendingSearchFocus(null);
      setSearchFocusMessage(null);
      return;
    }
    const focus = parseOrdersSearchFocus(navigationTarget);
    if (!focus) {
      return;
    }

    setPendingSearchFocus(focus);
    setSearchFocusMessage(`نتيجة البحث المحددة: ${focus.label}`);
    setOrderSearch("");
    setFilterPostingStatus("");
    setFilterCustomerId("");
    setFilterProjectId("");
    setFilterPumpTypeId("");
    setFilterMaterialKey("");
    if (focus.date) {
      setSelectedDate(focus.date);
    }
    setSelectedOrderId(focus.orderId);
    setSelectedTicketId(focus.ticketId);
  }, [navigationTarget?.nonce]);

  useEffect(() => {
    const rows = orders.data ?? [];
    if (pendingSearchFocus?.orderId) {
      if (rows.some((row) => row.id === pendingSearchFocus.orderId) && selectedOrderId !== pendingSearchFocus.orderId) {
        setSelectedOrderId(pendingSearchFocus.orderId);
      }
      return;
    }
    if (rows.length === 0) {
      setSelectedOrderId(null);
      return;
    }
    if (!selectedOrderId || !rows.some((row) => row.id === selectedOrderId)) {
      setSelectedOrderId(rows[0]?.id ?? null);
    }
  }, [orders.data, pendingSearchFocus, selectedOrderId]);

  useEffect(() => {
    const tickets = details.data?.tickets ?? [];
    if (pendingSearchFocus?.ticketId) {
      if (
        details.data?.order.id === pendingSearchFocus.orderId &&
        tickets.some((ticket) => ticket.id === pendingSearchFocus.ticketId) &&
        selectedTicketId !== pendingSearchFocus.ticketId
      ) {
        setSelectedTicketId(pendingSearchFocus.ticketId);
      }
      return;
    }
    if (tickets.length === 0) {
      setSelectedTicketId(null);
      return;
    }
    if (!selectedTicketId || !tickets.some((ticket) => ticket.id === selectedTicketId)) {
      setSelectedTicketId(tickets[0]?.id ?? null);
    }
  }, [details.data, pendingSearchFocus, selectedTicketId]);

  useEffect(() => {
    if (!pendingSearchFocus?.orderId) {
      return;
    }
    const hasTargetOrder = (orders.data ?? []).some((row) => row.id === pendingSearchFocus.orderId);
    if (!hasTargetOrder) {
      if (!orders.isFetching && (!pendingSearchFocus.date || selectedDate === pendingSearchFocus.date)) {
        setSearchFocusMessage("تعذر إظهار نتيجة البحث ضمن الطلبيات الحالية.");
        setPendingSearchFocus(null);
      }
      return;
    }

    if (selectedOrderId === pendingSearchFocus.orderId) {
      scrollDataRowIntoView(ordersSectionRef, pendingSearchFocus.orderId);
      if (!pendingSearchFocus.ticketId) {
        setPendingSearchFocus(null);
      }
    }
  }, [orders.data, orders.isFetching, pendingSearchFocus, selectedDate, selectedOrderId]);

  useEffect(() => {
    if (!pendingSearchFocus?.ticketId || details.data?.order.id !== pendingSearchFocus.orderId) {
      return;
    }
    const hasTargetTicket = details.data.tickets.some((ticket) => ticket.id === pendingSearchFocus.ticketId);
    if (!hasTargetTicket) {
      if (!details.isFetching) {
        setSearchFocusMessage("تم فتح الطلبية، لكن لم يتم العثور على الإيصال المطلوب ضمنها.");
        setPendingSearchFocus(null);
      }
      return;
    }

    if (selectedTicketId === pendingSearchFocus.ticketId) {
      scrollDataRowIntoView(ticketsSectionRef, pendingSearchFocus.ticketId);
      setPendingSearchFocus(null);
    }
  }, [details.data, details.isFetching, pendingSearchFocus, selectedTicketId]);

  useEffect(() => {
    const handleClose = () => setContextMenu(null);
    window.addEventListener("click", handleClose);
    return () => window.removeEventListener("click", handleClose);
  }, []);

  const orderForm = useForm<OrderFormInput, unknown, OrderValues>({
    resolver: zodResolver(orderSchema),
    defaultValues: {
      orderDate: selectedDate,
      customerId: "",
      projectId: "",
      concreteGradeId: "",
      mixtureId: "",
      requestedQuantityM3: "" as any,
      distanceKm: "" as any,
      pumpType: "",
      pumpTypeId: "",
      delegateId: "",
      castElementId: "",
      pumpOwnership: "owned"
    }
  });

  const ticketForm = useForm<TicketFormInput, unknown, TicketValues>({
    resolver: zodResolver(ticketSchema),
    defaultValues: {
      ticketDate: selectedDate,
      departureTime: new Date().toTimeString().slice(0, 5),
      vehicleId: "",
      vehicleOwnership: "owned",
      driverId: "",
      deliveredQuantityM3: "" as any
    }
  });

  const invalidateOperationalData = async (): Promise<void> => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ["orders"] }),
      client.invalidateQueries({ queryKey: ["orders-summary"] }),
      client.invalidateQueries({ queryKey: ["order-details"] })
    ]);
  };

  const saveOrder = useMutation({
    mutationFn: (values: OrderValues) =>
      editingOrder
        ? invokeApi("orders.update", auth.token ?? undefined, { id: editingOrder.order.id, values })
        : invokeApi("orders.create", auth.token ?? undefined, values),
    onSuccess: async () => {
      setOrderModalOpen(false);
      setEditingOrder(null);
      await invalidateOperationalData();
    },
    onError: (mutationError) => setError((mutationError as Error).message)
  });

  const createCustomer = useMutation({
    mutationFn: (values: any) => invokeApi("customers.create", auth.token ?? undefined, values),
    onSuccess: async (newCustomer: any) => {
      setQuickAddCustomerOpen(false);
      await client.invalidateQueries({ queryKey: ["bootstrap"] });
      orderForm.setValue("customerId", newCustomer.id);
      setLastCreatedCustomerId(newCustomer.id);
      setNoProjectWarningOpen(true);
    }
  });

  const createProject = useMutation({
    mutationFn: (values: any) => invokeApi("projects.create", auth.token ?? undefined, values),
    onSuccess: async (newProject: any) => {
      setQuickAddProjectOpen(false);
      await client.invalidateQueries({ queryKey: ["bootstrap"] });
      orderForm.setValue("projectId", newProject.id);
    }
  });

  const createTicket = useMutation({
    mutationFn: (values: TicketValues) =>
      invokeApi("tickets.create", auth.token ?? undefined, {
        ...values,
        orderId: selectedOrderId
      }),
    onSuccess: async () => {
      setTicketModalOpen(false);
      await invalidateOperationalData();
    },
    onError: (mutationError) => setError((mutationError as Error).message)
  });

  const updateTicket = useMutation({
    mutationFn: (data: { id: string; values: TicketValues }) =>
      invokeApi("tickets.update", auth.token ?? undefined, data),
    onSuccess: async () => {
      setEditingTicket(null);
      await invalidateOperationalData();
    },
    onError: (mutationError) => setError((mutationError as Error).message)
  });

  const postMutation = useMutation({
    mutationFn: (id: string) => invokeApi("orders.post", auth.token ?? undefined, id),
    onMutate: () => {
      setError(null);
      setNotice(null);
    },
    onSuccess: invalidateOperationalData,
    onError: (mutationError) => setError((mutationError as Error).message)
  });

  const postAllMutation = useMutation({
    mutationFn: () => invokeApi<BulkPostOrdersResult>("orders.postAll", auth.token ?? undefined, orderListFilters),
    onMutate: () => {
      setError(null);
      setNotice(null);
    },
    onSuccess: async (result) => {
      setPostAllConfirmOpen(false);
      await invalidateOperationalData();

      if (result.failed.length > 0) {
        const failedOrders = result.failed.map((row) => row.orderNo).join(", ");
        setError(`تم ترحيل ${result.postedCount} طلبية، وتعذر ترحيل ${result.failed.length} طلبية: ${failedOrders}`);
        return;
      }

      setNotice(
        result.postedCount > 0
          ? `تم ترحيل ${result.postedCount} طلبية بنجاح.`
          : "لا توجد طلبيات غير مرحلة ضمن النتائج الحالية."
      );
    },
    onError: (mutationError) => setError((mutationError as Error).message)
  });

  const unpostMutation = useMutation({
    mutationFn: (data: { id: string; reason: string }) => invokeApi("orders.unpost", auth.token ?? undefined, data),
    onSuccess: async () => {
      setUnpostOrderId(null);
      await invalidateOperationalData();
    },
    onError: (mutationError) => setError((mutationError as Error).message)
  });

  const previewMutation = useMutation({
    mutationFn: (ticketId: string) => invokeApi<RenderedDocument>("tickets.preview", auth.token ?? undefined, ticketId),
    onSuccess: setPreview,
    onError: (mutationError) => setError((mutationError as Error).message)
  });

  const printMutation = useMutation({
    mutationFn: (ticketId: string) => invokeApi<RenderedDocument>("tickets.print", auth.token ?? undefined, ticketId),
    onSuccess: invalidateOperationalData,
    onError: (mutationError) => setError((mutationError as Error).message)
  });

  const deleteOrderMutation = useMutation({
    mutationFn: (id: string) => invokeApi("orders.delete", auth.token ?? undefined, id),
    onSuccess: async () => {
      setSelectedOrderId(null);
      setDeleteDialog(null);
      await invalidateOperationalData();
      setNotice("تم حذف الطلبية بنجاح.");
    },
    onError: (mutationError) => setError((mutationError as Error).message)
  });

  const deleteTicketMutation = useMutation({
    mutationFn: (id: string) => invokeApi("tickets.delete", auth.token ?? undefined, id),
    onSuccess: async () => {
      setSelectedTicketId(null);
      setDeleteDialog(null);
      await invalidateOperationalData();
      setNotice("تم حذف الإيصال بنجاح.");
    },
    onError: (mutationError) => setError((mutationError as Error).message)
  });

  const triggerDeleteOrder = async (order: OrderListRow): Promise<void> => {
    const initialState: DeleteDialogState = {
      type: "order",
      id: order.id,
      title: `حذف الطلبية رقم ${order.orderNo}`,
      loading: true,
      safety: null
    };
    setDeleteDialog(initialState);
    setError(null);

    try {
      const safety = await invokeApi<DeleteSafetyResult>("orders.deleteBlockers", auth.token ?? undefined, order.id);
      setDeleteDialog({ ...initialState, loading: false, safety });
    } catch (deleteError) {
      setDeleteDialog(null);
      setError((deleteError as Error).message);
    }
  };

  const triggerDeleteTicket = async (ticket: DeliveryTicket): Promise<void> => {
    const printedWarning =
      ticket.printStatus !== "NOT_PRINTED" || ticket.printCount > 0
        ? "تنبيه: هذا الإيصال مطبوع سابقاً. الحذف النهائي مسموح فقط إذا كانت طلبيته غير مرحلة."
        : undefined;
    const initialState: DeleteDialogState = {
      type: "ticket",
      id: ticket.id,
      title: `حذف الإيصال رقم ${ticket.ticketNo}`,
      loading: true,
      safety: null,
      printedWarning
    };
    setDeleteDialog(initialState);
    setError(null);

    try {
      const safety = await invokeApi<DeleteSafetyResult>("tickets.deleteBlockers", auth.token ?? undefined, ticket.id);
      setDeleteDialog({ ...initialState, loading: false, safety });
    } catch (deleteError) {
      setDeleteDialog(null);
      setError((deleteError as Error).message);
    }
  };


  const filterProjects = useMemo(() => {
    const projects = bootstrap.data?.projects ?? [];
    if (!filterCustomerId) {
      return projects;
    }
    return projects.filter((project) => project.customerId === filterCustomerId);
  }, [bootstrap.data?.projects, filterCustomerId]);

  const clearOrderFilters = (): void => {
    setOrderSearch("");
    setFilterPostingStatus("");
    setFilterCustomerId("");
    setFilterProjectId("");
    setFilterPumpTypeId("");
    setFilterMaterialKey("");
  };

  const selectedDetails = details.data;
  const selectedTicket = selectedDetails?.tickets.find((ticket) => ticket.id === selectedTicketId) ?? null;
  const postableOrderCount = (orders.data ?? []).filter(
    (order) => order.postingStatus === "DRAFT" || order.postingStatus === "UNPOSTED"
  ).length;
  const canModifySelectedTickets = Boolean(
    selectedDetails && (selectedDetails.order.postingStatus === "DRAFT" || selectedDetails.order.postingStatus === "UNPOSTED")
  );
  const canEditSelected = Boolean(
    selectedDetails && (selectedDetails.order.postingStatus === "DRAFT" || selectedDetails.order.postingStatus === "UNPOSTED")
  );
  const canPrintSelectedTicket = Boolean(
    selectedTicket && (selectedTicket.printCount === 0 ? auth.has("tickets.print") : auth.has("tickets.reprint"))
  );
  const canEditSelectedTicket = Boolean(
    selectedTicket && selectedTicket.status === "ACTIVE" && canModifySelectedTickets && auth.has("tickets.edit")
  );

  const orderColumns = useMemo<Array<ColumnDef<OrderListRow>>>(
    () => [
      { header: "رقم", accessorKey: "orderNo" },
      { header: "الزبون", accessorKey: "customerName" },
      { header: "المشروع", accessorKey: "projectName" },
      { header: "العيار", accessorKey: "concreteGradeName" },
      { header: "نوع الصب", accessorKey: "pumpType" },
      { header: "المطلوب", accessorKey: "requestedQuantityM3" },
      { header: "المحمل", accessorKey: "deliveredQuantityM3" },
      { header: "المتبقي", accessorKey: "remainingQuantityM3" },
      { header: "المسافة", accessorKey: "distanceKm" },
      {
        header: "الحالة",
        cell: ({ row }) => <OrderStatusBadge status={row.original.postingStatus} />
      }
    ],
    []
  );

  const getOrderRowClassName = (row: OrderListRow) => {
    let className = "transition-all cursor-pointer ";
    className += row.postingStatus === "POSTED" ? "row-order-posted " : "row-order-unposted ";
    if (row.id === selectedOrderId) {
      className += "row-active-selection ";
    }
    return className;
  };

  const getTicketRowClassName = (row: DeliveryTicket) => {
    let className = "transition-all cursor-pointer ";
    className += row.printStatus === "PRINTED" || row.printStatus === "REPRINTED" ? "row-ticket-printed " : "row-ticket-unprinted ";
    if (row.id === selectedTicketId) {
      className += "row-active-selection ";
    }
    return className;
  };

  const ticketColumns = useMemo<Array<ColumnDef<DeliveryTicket>>>(
    () => [
      { header: "رقم", accessorKey: "ticketNo" },
      { header: "التاريخ", accessorKey: "ticketDate" },
      { header: "الوقت", accessorKey: "departureTime" },
      { header: "السيارة", accessorKey: "vehicleNo" },
      { header: "اللوحة", accessorKey: "plateNo" },
      { header: "ملكية السيارة", cell: ({ row }) => translateOwnership(row.original.vehicleOwnership) },
      { header: "السائق", accessorKey: "driverName" },
      { header: "الكمية", accessorKey: "deliveredQuantityM3" },
      {
        header: "الكمية التراكمية",
        cell: ({ row }) => {
          const tickets = selectedDetails?.tickets ?? [];
          const currentIndex = tickets.findIndex((t) => t.id === row.original.id);
          const cumulative = tickets
            .slice(0, currentIndex + 1)
            .filter(t => t.status === "ACTIVE")
            .reduce((sum, t) => sum + t.deliveredQuantityM3, 0);
          return formatNumber(cumulative);
        }
      },
      { header: "المسافة", accessorKey: "ticketDistanceSnapshotKm" },
      {
        header: "حالة الإيصال",
        cell: ({ row }) => <TicketStatusBadge status={row.original.status} />
      },
      {
        header: "الطباعة",
        cell: ({ row }) => <PrintStatusBadge status={row.original.printStatus} />
      },
      {
        id: "actions",
        header: "",
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            {row.original.status === "ACTIVE" && canModifySelectedTickets && auth.has("tickets.edit") && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setError(null);
                  setEditingTicket(row.original);
                  ticketForm.reset({
                    ticketDate: row.original.ticketDate,
                    departureTime: row.original.departureTime,
                    vehicleId: row.original.vehicleId,
                    vehicleOwnership: (row.original.vehicleOwnership || "owned") as "owned" | "rented",
                    driverId: row.original.driverId,
                    deliveredQuantityM3: row.original.deliveredQuantityM3
                  });
                }}
              >
                <Edit size={14} />
                تعديل
              </Button>
            )}
            <Button type="button" variant="secondary" onClick={() => previewMutation.mutate(row.original.id)}>
              معاينة
            </Button>
            {(row.original.printCount === 0 ? auth.has("tickets.print") : auth.has("tickets.reprint")) && (
              <Button type="button" loading={printMutation.isPending && selectedTicketId === row.original.id} onClick={() => printMutation.mutate(row.original.id)}>
                <Printer size={15} />
                طباعة
              </Button>
            )}
          </div>
        )
      }
    ],
    [auth, canModifySelectedTickets, previewMutation, printMutation, ticketForm, selectedTicketId]
  );

  const openCreateOrder = (): void => {
    setError(null);
    setEditingOrder(null);
    orderForm.reset({
      orderDate: selectedDate,
      customerId: "",
      projectId: "",
      concreteGradeId: "",
      mixtureId: "",
      requestedQuantityM3: "" as any,
      distanceKm: "" as any,
      pumpType: "",
      pumpTypeId: "",
      delegateId: "",
      castElementId: "",
      pumpOwnership: "owned"
    });
    setOrderModalOpen(true);
  };

  const openCreateTicket = (): void => {
    setError(null);
    ticketForm.reset({
      ticketDate: selectedDate,
      departureTime: new Date().toTimeString().slice(0, 5),
      vehicleId: "",
      vehicleOwnership: "owned",
      driverId: "",
      deliveredQuantityM3: "" as any
    });
    setTicketModalOpen(true);
  };

  const triggerEditOrder = async (orderId: string) => {
    try {
      setError(null);
      const orderDetails = await invokeApi<OrderDetails>("orders.get", auth.token ?? undefined, orderId);
      if (!orderDetails) {
        throw new Error("تعذر تحميل تفاصيل الطلبية.");
      }
      
      if (orderDetails.order.postingStatus === "POSTED") {
        alert("لا يمكن تعديل طلبية مرحلة!");
        return;
      }
      
      setEditingOrder(orderDetails);
      orderForm.reset({
        orderDate: orderDetails.order.orderDate,
        customerId: orderDetails.order.customerId,
        projectId: orderDetails.order.projectId,
        concreteGradeId: orderDetails.order.concreteGradeId || "",
        mixtureId: orderDetails.order.mixtureId || "",
        requestedQuantityM3: orderDetails.order.requestedQuantityM3,
        distanceKm: orderDetails.order.distanceKm,
        pumpType: orderDetails.order.pumpType,
        pumpTypeId: orderDetails.order.pumpTypeId || "",
        delegateId: orderDetails.order.delegateId || "",
        castElementId: orderDetails.order.castElementId || "",
        pumpOwnership: (orderDetails.order.pumpOwnership || "owned") as "owned" | "rented"
      });
      setOrderModalOpen(true);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const openCustomerStatement = async (customerId: string, customerName: string) => {
    setStatementCustomerId(customerId);
    setStatementCustomerName(customerName);
    setStatementOrders([]);
    setStatementLoading(true);
    setStatementModalOpen(true);
    try {
      const rows = await invokeApi<OrderListRow[]>("orders.list", auth.token ?? undefined, { customerId });
      setStatementOrders(rows || []);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setStatementLoading(false);
    }
  };

  const printCustomerStatement = async () => {
    const settings = bootstrap.data?.settings;
    if (!settings) {
      setError("إعدادات الشركة غير متوفرة لطباعة كشف الحساب.");
      return;
    }
    setPrintingStatement(true);
    try {
      const totalRequested = statementOrders.reduce((sum, o) => sum + o.requestedQuantityM3, 0);
      const totalDelivered = statementOrders.reduce((sum, o) => sum + o.deliveredQuantityM3, 0);
      const totalRemaining = statementOrders.reduce((sum, o) => sum + o.remainingQuantityM3, 0);

      const html = `
<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <title>كشف حساب زبون</title>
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
      <div class="company-desc">${settings.address}</div>
      <div class="company-desc">هاتف : ${settings.phone}</div>
      <div class="company-desc">موبايل : ${settings.mobile}</div>
    </div>
    
    <div class="header-col header-middle">
      <div class="logo-wrapper">
        <img class="logo-image" src="${settings.logoPath}" alt="الشعار" onerror="this.style.display='none'" />
      </div>
      <h1 class="title-ar">كشف حساب زبون</h1>
      <h2 class="title-en">CUSTOMER STATEMENT</h2>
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
    <div>اسم الزبون : <span style="text-decoration: underline;">${statementCustomerName}</span></div>
    <div style="text-align: left;">التاريخ : ${new Date().toLocaleDateString('ar-SY')}</div>
  </div>

  <table class="data-table">
    <thead>
      <tr>
        <th>التاريخ</th>
        <th>رقم الطلبية</th>
        <th>المشروع</th>
        <th>العيار / الخلطة</th>
        <th>نوع الصب</th>
        <th>الكمية المطلوبة (م3)</th>
        <th>الكمية المحملة (م3)</th>
        <th>الكمية المتبقية (م3)</th>
        <th>الحالة</th>
      </tr>
    </thead>
    <tbody>
      ${statementOrders.map(o => `
        <tr>
          <td>${o.orderDate}</td>
          <td>${o.orderNo}</td>
          <td>${o.projectName}</td>
          <td>${o.concreteGradeName || ""}</td>
          <td>${o.pumpType || ""}</td>
          <td>${o.requestedQuantityM3.toFixed(2)}</td>
          <td>${o.deliveredQuantityM3.toFixed(2)}</td>
          <td>${o.remainingQuantityM3.toFixed(2)}</td>
          <td>${o.postingStatus === 'POSTED' ? 'مرحلة' : 'غير مرحلة'}</td>
        </tr>
      `).join('')}
    </tbody>
    <tfoot>
      <tr style="background: #e9e9e9;">
        <td colspan="5" style="text-align: left; font-size: 12px; font-weight: 800;">المجموع الإجمالي:</td>
        <td>${totalRequested.toFixed(2)} م3</td>
        <td>${totalDelivered.toFixed(2)} م3</td>
        <td>${totalRemaining.toFixed(2)} م3</td>
        <td></td>
      </tr>
    </tfoot>
  </table>

  <hr class="divider" />

  <div class="signatures-section">
    <div class="signature-col">توقيع المحاسب</div>
    <div class="signature-col">توقيع المدير</div>
    <div class="signature-col">توقيع المستلم</div>
  </div>
</body>
</html>
      `;
      await invokeApi("print.html", auth.token ?? undefined, { html });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPrintingStatement(false);
    }
  };

  const refreshToday = async (): Promise<void> => {
    setSelectedDate(today);
    await invalidateOperationalData();
  };

  const handleOrderContextMenu = (order: OrderListRow, event: React.MouseEvent) => {
    event.preventDefault();
    setSelectedOrderId(order.id);
    setContextMenu({
      x: event.clientX,
      y: event.clientY,
      type: "order",
      id: order.id,
      data: order
    });
  };

  const handleTicketContextMenu = (ticket: DeliveryTicket, event: React.MouseEvent) => {
    event.preventDefault();
    setSelectedTicketId(ticket.id);
    setContextMenu({
      x: event.clientX,
      y: event.clientY,
      type: "ticket",
      id: ticket.id,
      data: ticket
    });
  };

  return (
    <section className="space-y-4">
      <PageTitle
        title="الطلبيات"
        actions={
          <div className="flex flex-wrap items-end gap-2">
            <div className="flex flex-col">
              <span className="mb-1 block text-xs font-semibold text-transparent select-none">عرض/إخفاء</span>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  const nextState = !(showFilters || showStats);
                  setShowFilters(nextState);
                  setShowStats(nextState);
                }}
                className="flex items-center gap-1.5 h-9"
                title={showFilters || showStats ? "إخفاء لوحة الإحصاءات والبحث" : "إظهار لوحة الإحصاءات والبحث"}
              >
                {showFilters || showStats ? <EyeOff size={15} /> : <Eye size={15} />}
                <span>{showFilters || showStats ? "إخفاء لوحة التحكم" : "إظهار لوحة التحكم"}</span>
              </Button>
            </div>

            <Field label="تاريخ التشغيل">
              <div className="flex items-center gap-2">
                <Input type="date" value={selectedDate} onChange={(event) => setSelectedDate(event.target.value)} />
                <Button type="button" variant="secondary" loading={orders.isFetching} onClick={() => void refreshToday()}>
                  <RefreshCw size={16} className={orders.isFetching ? "animate-spin" : ""} />
                  تحديث
                </Button>
              </div>
            </Field>
          </div>
        }
      />

      {showStats && (
        <div className="grid grid-cols-5 gap-3 animate-fade-in">
          <StatCard title="عدد الطلبيات" value={summary.data?.orderCount ?? 0} />
          <StatCard title="مجموع الكميات المطلوبة" value={formatNumber(summary.data?.totalRequestedQuantityM3 ?? 0)} />
          <StatCard title="مجموع الكميات المحملة" value={formatNumber(summary.data?.totalDeliveredQuantityM3 ?? 0)} />
          <StatCard title="مصروف الإسمنت" value={`${formatNumber(summary.data?.totalCementConsumptionKg ?? 0)} كغ`} />
          <StatCard title="رصيد الإسمنت الحالي" value={`${formatNumber(summary.data?.cementBalanceKg ?? 0)} كغ`} />
        </div>
      )}

      {showFilters && (
        <section className="rounded-lg border border-line bg-white shadow-sm overflow-hidden animate-fade-in">
          <div 
            onClick={() => setShowFilters(!showFilters)}
            className="flex items-center justify-between px-4 py-3 bg-slate-50/50 border-b border-line cursor-pointer hover:bg-slate-50 transition-colors select-none"
          >
            <div className="flex items-center gap-2">
              <Filter size={16} className="text-slate-500" />
              <h3 className="text-sm font-bold text-slate-800">أدوات البحث وتصفية الطلبيات</h3>
            </div>
            <button
              type="button"
              className="flex items-center gap-1.5 text-xs font-bold text-blue-600 hover:text-blue-800 transition"
            >
              <span>{showFilters ? "إخفاء الفلاتر" : "إظهار الفلاتر"}</span>
              {showFilters ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>
          </div>

          <div className={cn("transition-all duration-300 ease-in-out p-4 opacity-100 max-h-[500px]")}>
            <div className="grid grid-cols-6 gap-3">
              <Field label="بحث داخل طلبيات اليوم">
                <Input
                  value={orderSearch}
                  onChange={(event) => setOrderSearch(event.target.value)}
                  placeholder="رقم، زبون، مشروع، منطقة، عيار"
                />
              </Field>
              <Field label="الحالة">
                <Select value={filterPostingStatus} onChange={(event) => setFilterPostingStatus(event.target.value)}>
                  <option value="">كل الحالات</option>
                  <option value="DRAFT">غير مرحلة</option>
                  <option value="POSTED">مرحلة</option>
                  <option value="UNPOSTED">مفتوحة بعد إلغاء الترحيل</option>
                  <option value="CLOSED">مغلقة</option>
                  <option value="CANCELLED">ملغاة</option>
                </Select>
              </Field>
              <Field label="الزبون">
                <Select
                  value={filterCustomerId}
                  onChange={(event) => {
                    setFilterCustomerId(event.target.value);
                    setFilterProjectId("");
                  }}
                >
                  <option value="">كل الزبائن</option>
                  {(bootstrap.data?.customers ?? []).map((customer) => (
                    <option key={customer.id} value={customer.id}>
                      {customer.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="المشروع">
                <Select value={filterProjectId} onChange={(event) => setFilterProjectId(event.target.value)}>
                  <option value="">كل المشاريع</option>
                  {filterProjects.map((project) => (
                    <option key={project.id} value={project.id}>
                      {project.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="نوع الصب">
                <Select value={filterPumpTypeId} onChange={(event) => setFilterPumpTypeId(event.target.value)}>
                  <option value="">كل الأنواع</option>
                  {(bootstrap.data?.pumpTypes ?? []).map((pumpType) => (
                    <option key={pumpType.id} value={pumpType.id}>
                      {pumpType.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="العيار/الخلطة">
                <Select value={filterMaterialKey} onChange={(event) => setFilterMaterialKey(event.target.value)}>
                  <option value="">الكل</option>
                  {(bootstrap.data?.concreteGrades ?? []).map((grade) => (
                    <option key={grade.id} value={`grade:${grade.id}`}>
                      عيار {grade.name}
                    </option>
                  ))}
                  {(bootstrap.data?.mixtures ?? []).map((mixture) => (
                    <option key={mixture.id} value={`mixture:${mixture.id}`}>
                      خلطة {mixture.name}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
              <div className="text-xs font-semibold text-slate-500">
                النتائج المعروضة: {orders.data?.length ?? 0}
              </div>
              <Button type="button" variant="secondary" onClick={clearOrderFilters}>
                مسح الفلاتر
              </Button>
            </div>
          </div>
        </section>
      )}

      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-white p-3 shadow-sm">
        {auth.has("orders.create") && (
          <Button type="button" onClick={openCreateOrder}>
            <FilePlus2 size={16} />
            إضافة طلبية
          </Button>
        )}
        {auth.has("tickets.create") && canEditSelected && (
          <Button type="button" onClick={openCreateTicket}>
            <Truck size={16} />
            إضافة إيصال
          </Button>
        )}
        {auth.has("orders.edit") && canEditSelected && selectedDetails && (
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setError(null);
              setEditingOrder(selectedDetails);
              orderForm.reset({
                orderDate: selectedDetails.order.orderDate,
                customerId: selectedDetails.order.customerId,
                projectId: selectedDetails.order.projectId,
                concreteGradeId: selectedDetails.order.concreteGradeId || "",
                mixtureId: selectedDetails.order.mixtureId || "",
                requestedQuantityM3: selectedDetails.order.requestedQuantityM3,
                distanceKm: selectedDetails.order.distanceKm,
                pumpType: selectedDetails.order.pumpType,
                pumpTypeId: selectedDetails.order.pumpTypeId || "",
                delegateId: selectedDetails.order.delegateId || "",
                castElementId: selectedDetails.order.castElementId || "",
                pumpOwnership: (selectedDetails.order.pumpOwnership || "owned") as "owned" | "rented"
              });
              setOrderModalOpen(true);
            }}
          >
            تعديل الطلبية
          </Button>
        )}
        {auth.has("orders.post") && selectedDetails && selectedDetails.order.postingStatus !== "POSTED" && (
          <Button type="button" loading={postMutation.isPending} onClick={() => postMutation.mutate(selectedDetails.order.id)}>
            <Send size={16} />
            ترحيل
          </Button>
        )}
        {auth.has("orders.post") && postableOrderCount > 0 && (
          <Button
            type="button"
            variant="secondary"
            loading={postAllMutation.isPending}
            onClick={() => {
              setError(null);
              setNotice(null);
              setPostAllConfirmOpen(true);
            }}
          >
            <Send size={16} />
            ترحيل كل الطلبيات
          </Button>
        )}
        {auth.has("orders.unpost") && selectedDetails?.order.postingStatus === "POSTED" && (
          <Button type="button" variant="danger" onClick={() => setUnpostOrderId(selectedDetails.order.id)}>
            <RotateCcw size={16} />
            إلغاء ترحيل
          </Button>
        )}
        {auth.has("tickets.edit") && canEditSelectedTicket && selectedTicket && (
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setError(null);
              setEditingTicket(selectedTicket);
              ticketForm.reset({
                ticketDate: selectedTicket.ticketDate,
                departureTime: selectedTicket.departureTime,
                vehicleId: selectedTicket.vehicleId,
                vehicleOwnership: (selectedTicket.vehicleOwnership || "owned") as "owned" | "rented",
                driverId: selectedTicket.driverId,
                deliveredQuantityM3: selectedTicket.deliveredQuantityM3
              });
            }}
          >
            <Edit size={16} />
            تعديل الإيصال
          </Button>
        )}
        <Button
          type="button"
          variant="secondary"
          disabled={!selectedTicket}
          onClick={() => selectedTicket && previewMutation.mutate(selectedTicket.id)}
        >
          معاينة الإيصال
        </Button>
        <Button
          type="button"
          disabled={!canPrintSelectedTicket}
          loading={printMutation.isPending && selectedTicketId === selectedTicket?.id}
          onClick={() => selectedTicket && printMutation.mutate(selectedTicket.id)}
        >
          <Printer size={16} />
          طباعة
        </Button>
      </div>

      {error && <div className="rounded-md bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{translateErrorMessage(error)}</div>}
      {notice && <div className="rounded-md bg-green-50 px-3 py-2 text-sm font-semibold text-green-700">{notice}</div>}

      {searchFocusMessage && (
        <div className="flex items-center justify-between gap-3 rounded-md border border-blue-100 bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-800">
          <span>{searchFocusMessage}</span>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setPendingSearchFocus(null);
              setSearchFocusMessage(null);
            }}
          >
            إلغاء التركيز
          </Button>
        </div>
      )}

      <section ref={ordersSectionRef} className="rounded-lg border border-line bg-white p-3 shadow-sm">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-base font-bold text-ink">طلبيات {selectedDate}</h2>
          <div className="text-sm text-slate-500">اضغط على أي طلبية لعرض إيصالاتها</div>
        </div>
        <DataTable
          data={orders.data ?? []}
          columns={orderColumns}
          onRowClick={(row) => setSelectedOrderId(row.id)}
          onRowContextMenu={handleOrderContextMenu}
          getRowId={(row) => row.id}
          getRowClassName={getOrderRowClassName}
        />
      </section>

      <section ref={ticketsSectionRef} className="rounded-lg border border-line bg-white p-3 shadow-sm">
        <div className="mb-2 grid grid-cols-[1fr_auto] items-center gap-3">
          <div>
            <h2 className="text-base font-bold text-ink">إيصالات الطلبية المحددة</h2>
            {selectedDetails ? (
              <div className="mt-1 flex flex-wrap gap-3 text-sm text-slate-600">
                <span>الطلبية: {selectedDetails.order.orderNo}</span>
                <span>الزبون: {selectedDetails.customerName}</span>
                <span>المشروع: {selectedDetails.projectName}</span>
                <span>المحمل: {formatNumber(selectedDetails.deliveredQuantityM3)}</span>
                <span>المتبقي: {formatNumber(selectedDetails.remainingQuantityM3)}</span>
                <span>الإسمنت المتوقع: {formatNumber(selectedDetails.cementConsumptionKg)} كغ</span>
              </div>
            ) : (
              <div className="mt-1 text-sm text-slate-500">لا توجد طلبية محددة</div>
            )}
          </div>
          {selectedDetails && <OrderStatusBadge status={selectedDetails.order.postingStatus} />}
        </div>
        <DataTable
          data={selectedDetails?.tickets ?? []}
          columns={ticketColumns}
          onRowClick={(row) => setSelectedTicketId(row.id)}
          onRowContextMenu={handleTicketContextMenu}
          getRowId={(row) => row.id}
          getRowClassName={getTicketRowClassName}
        />
      </section>




      <Modal title="إضافة إيصال" open={ticketModalOpen} onClose={() => setTicketModalOpen(false)}>
        <form className="grid grid-cols-2 gap-3" onSubmit={ticketForm.handleSubmit((values) => createTicket.mutate(values))}>
          <Field label="التاريخ">
            <Input type="date" {...ticketForm.register("ticketDate")} />
          </Field>
          <Field label="وقت المغادرة">
            <Input type="time" {...ticketForm.register("departureTime")} />
          </Field>
          <Field label="السيارة">
            <VehicleCombobox
              value={ticketForm.watch("vehicleId")}
              onChange={(id, metadata) => {
                ticketForm.setValue("vehicleId", id);
                ticketForm.setValue("vehicleOwnership", ownershipFromVehicleMetadata(metadata), { shouldValidate: true });
                if (metadata?.defaultDriverId) {
                  ticketForm.setValue("driverId", metadata.defaultDriverId);
                }
              }}
            />
          </Field>
          <Field label="ملكية السيارة">
            <Select {...ticketForm.register("vehicleOwnership")}>
              <option value="owned">مملوكة</option>
              <option value="rented">مستأجرة</option>
            </Select>
          </Field>
          <Field label="السائق">
            <DriverCombobox
              value={ticketForm.watch("driverId")}
              onChange={(id) => ticketForm.setValue("driverId", id)}
            />
          </Field>
          <Field label="الكمية م3">
            <Input type="number" step="0.01" {...ticketForm.register("deliveredQuantityM3")} />
          </Field>
          {error && <div className="col-span-2 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
          <div className="col-span-2 flex flex-col gap-2 mt-2">
            <Button type="submit" className="w-full" loading={createTicket.isPending}>حفظ الإيصال</Button>
            <Button type="button" variant="secondary" className="w-full" onClick={() => setTicketModalOpen(false)}>
              إلغاء
            </Button>
          </div>
        </form>
      </Modal>

      <UnpostModal
        open={Boolean(unpostOrderId)}
        onClose={() => setUnpostOrderId(null)}
        onSubmit={(reason) => unpostOrderId && unpostMutation.mutate({ id: unpostOrderId, reason })}
      />

      <Modal title="تأكيد ترحيل كل الطلبيات" open={postAllConfirmOpen} onClose={() => setPostAllConfirmOpen(false)}>
        <div className="space-y-3">
          <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800">
            سيقوم النظام بترحيل كل الطلبيات غير المرحلة ضمن النتائج الحالية وعددها {postableOrderCount}. هل تريد المتابعة؟
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setPostAllConfirmOpen(false)}>
              إلغاء
            </Button>
            <Button type="button" variant="danger" loading={postAllMutation.isPending} onClick={() => postAllMutation.mutate()}>
              تأكيد الترحيل
            </Button>
          </div>
        </div>
      </Modal>

      {/* Edit Ticket Modal */}
      <Modal title="تعديل الإيصال" open={Boolean(editingTicket)} onClose={() => setEditingTicket(null)}>
        <form className="grid grid-cols-2 gap-3" onSubmit={ticketForm.handleSubmit((values) => editingTicket && updateTicket.mutate({ id: editingTicket.id, values }))}>
          <Field label="التاريخ">
            <Input type="date" {...ticketForm.register("ticketDate")} />
          </Field>
          <Field label="وقت المغادرة">
            <Input type="time" {...ticketForm.register("departureTime")} />
          </Field>
          <Field label="السيارة">
            <VehicleCombobox
              value={ticketForm.watch("vehicleId")}
              displayValue={editingTicket ? `${editingTicket.vehicleNo} - ${editingTicket.plateNo}` : ""}
              onChange={(id, metadata) => {
                ticketForm.setValue("vehicleId", id);
                ticketForm.setValue("vehicleOwnership", ownershipFromVehicleMetadata(metadata), { shouldValidate: true });
                if (metadata?.defaultDriverId) {
                  ticketForm.setValue("driverId", metadata.defaultDriverId);
                }
              }}
            />
          </Field>
          <Field label="ملكية السيارة">
            <Select {...ticketForm.register("vehicleOwnership")}>
              <option value="owned">مملوكة</option>
              <option value="rented">مستأجرة</option>
            </Select>
          </Field>
          <Field label="السائق">
            <DriverCombobox
              value={ticketForm.watch("driverId")}
              displayValue={editingTicket?.driverName || ""}
              onChange={(id) => ticketForm.setValue("driverId", id)}
            />
          </Field>
          <Field label="الكمية م3">
            <Input type="number" step="0.01" {...ticketForm.register("deliveredQuantityM3")} />
          </Field>
          {error && <div className="col-span-2 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
          <div className="col-span-2 flex flex-col gap-2 mt-2">
            <Button type="submit" className="w-full" loading={updateTicket.isPending}>حفظ التعديلات</Button>
            <Button type="button" variant="secondary" className="w-full" onClick={() => setEditingTicket(null)}>
              إلغاء
            </Button>
          </div>
        </form>
      </Modal>

      <Modal title="معاينة الإيصال" open={Boolean(preview)} onClose={() => setPreview(null)} wide>
        <iframe title="preview" className="h-[70vh] w-full rounded-md border border-line bg-white" srcDoc={preview?.html ?? ""} />
      </Modal>

      <OrderFormModal
        open={orderModalOpen}
        editing={editingOrder}
        bootstrap={bootstrap.data}
        orderForm={orderForm}
        error={error}
        onClose={() => setOrderModalOpen(false)}
        onSubmit={(values) => saveOrder.mutate(values)}
        onQuickAddCustomer={(name) => {
          setQuickAddCustomerName(name);
          setQuickAddCustomerOpen(true);
        }}
        onQuickAddProject={(name) => {
          setQuickAddProjectOpen(true);
        }}
      />

      <QuickAddCustomerModal
        open={quickAddCustomerOpen}
        name={quickAddCustomerName}
        onClose={() => setQuickAddCustomerOpen(false)}
        onSubmit={(values) => createCustomer.mutate(values)}
      />

      {/* Customer Statement Modal */}
      <Modal title={`كشف حساب زبون: ${statementCustomerName}`} open={statementModalOpen} onClose={() => setStatementModalOpen(false)} wide>
        <div className="space-y-6">
          {statementLoading ? (
            <div className="flex flex-col items-center justify-center py-12 gap-3 text-slate-500">
              <RefreshCw className="animate-spin text-primary" size={24} />
              <span className="text-sm font-semibold">جاري تحميل كشف الحساب...</span>
            </div>
          ) : (
            <>
              {/* Receipt-style Header Preview */}
              <div className="rounded-xl border border-slate-100 bg-slate-50/50 p-6 shadow-inner font-medium text-slate-800 dir-rtl">
                {/* 3-Column Header Grid */}
                <div className="grid grid-cols-3 items-start border-b-2 border-slate-800 pb-4 mb-4 gap-4">
                  {/* Right: Arabic Info */}
                  <div className="text-right text-xs space-y-1">
                    <div className="font-extrabold text-base text-slate-900">{bootstrap.data?.settings?.companyNameAr}</div>
                    <div className="font-bold text-xs text-slate-600">بيتون مجبول - مواد بناء</div>
                    <div>{bootstrap.data?.settings?.address}</div>
                    <div>هاتف : {bootstrap.data?.settings?.phone}</div>
                    <div>موبايل : {bootstrap.data?.settings?.mobile}</div>
                  </div>
                  
                  {/* Middle: Logo & Title */}
                  <div className="flex flex-col items-center justify-center">
                    {bootstrap.data?.settings?.logoPath && (
                      <div className="mb-2 h-12 flex items-center justify-center">
                        <img className="max-h-12 object-contain" src={bootstrap.data.settings.logoPath} alt="الشعار" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
                      </div>
                    )}
                    <h1 className="text-lg font-extrabold text-slate-900 whitespace-nowrap">كشف حساب زبون</h1>
                    <h2 className="text-[10px] font-bold text-slate-500 whitespace-nowrap tracking-wider">CUSTOMER STATEMENT</h2>
                  </div>

                  {/* Left: English Info */}
                  <div className="text-left text-xs space-y-1 dir-ltr">
                    <div className="font-extrabold text-base text-slate-900">{bootstrap.data?.settings?.companyNameEn}</div>
                    <div className="font-bold text-xs text-slate-600">Ready Concrete - Building Materials</div>
                    <div>{bootstrap.data?.settings?.address}</div>
                    <div>Phone : {bootstrap.data?.settings?.phone}</div>
                    <div>Mobile : {bootstrap.data?.settings?.mobile}</div>
                  </div>
                </div>

                {/* Info row */}
                <div className="flex justify-between items-center mb-6 font-bold text-sm">
                  <div>اسم الزبون : <span className="underline decoration-slate-400 decoration-2 underline-offset-4">{statementCustomerName}</span></div>
                  <div className="text-left">التاريخ : {new Date().toLocaleDateString('ar-SY')}</div>
                </div>

                {/* Table */}
                <div className="overflow-x-auto rounded-lg border border-slate-300">
                  <table className="min-w-full divide-y divide-slate-300 text-center text-xs">
                    <thead>
                      <tr className="bg-slate-100 font-extrabold text-slate-900 border-b border-slate-300">
                        <th className="px-3 py-2 border-l border-slate-300">التاريخ</th>
                        <th className="px-3 py-2 border-l border-slate-300">رقم الطلبية</th>
                        <th className="px-3 py-2 border-l border-slate-300">المشروع</th>
                        <th className="px-3 py-2 border-l border-slate-300">العيار / الخلطة</th>
                        <th className="px-3 py-2 border-l border-slate-300">نوع الصب</th>
                        <th className="px-3 py-2 border-l border-slate-300">الكمية المطلوبة (م3)</th>
                        <th className="px-3 py-2 border-l border-slate-300">الكمية المحملة (م3)</th>
                        <th className="px-3 py-2 border-l border-slate-300">الكمية المتبقية (م3)</th>
                        <th className="px-3 py-2">الحالة</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-300 bg-white font-bold text-slate-800">
                      {statementOrders.map((o) => (
                        <tr key={o.id} className="hover:bg-slate-50 transition-colors">
                          <td className="px-3 py-2 border-l border-slate-300 whitespace-nowrap">{o.orderDate}</td>
                          <td className="px-3 py-2 border-l border-slate-300 font-extrabold text-slate-900">{o.orderNo}</td>
                          <td className="px-3 py-2 border-l border-slate-300">{o.projectName}</td>
                          <td className="px-3 py-2 border-l border-slate-300">{o.concreteGradeName}</td>
                          <td className="px-3 py-2 border-l border-slate-300">{o.pumpType}</td>
                          <td className="px-3 py-2 border-l border-slate-300 font-extrabold">{o.requestedQuantityM3.toFixed(2)}</td>
                          <td className="px-3 py-2 border-l border-slate-300 font-extrabold text-emerald-600">{o.deliveredQuantityM3.toFixed(2)}</td>
                          <td className="px-3 py-2 border-l border-slate-300 font-extrabold text-amber-600">{o.remainingQuantityM3.toFixed(2)}</td>
                          <td className="px-3 py-2">
                            <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-extrabold ${o.postingStatus === 'POSTED' ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-amber-50 text-amber-700 border border-amber-200'}`}>
                              {o.postingStatus === 'POSTED' ? 'مرحلة' : 'غير مرحلة'}
                            </span>
                          </td>
                        </tr>
                      ))}
                      {statementOrders.length === 0 && (
                        <tr>
                          <td colSpan={9} className="px-3 py-8 text-center text-slate-500 font-medium bg-slate-50">
                            لا توجد طلبيات مسجلة لهذا الزبون.
                          </td>
                        </tr>
                      )}
                    </tbody>
                    <tfoot className="bg-slate-100/80 border-t border-slate-300 text-slate-900 font-extrabold">
                      <tr>
                        <td colSpan={5} className="px-3 py-2.5 border-l border-slate-300 text-right font-extrabold text-sm">المجموع الإجمالي:</td>
                        <td className="px-3 py-2.5 border-l border-slate-300 text-sm font-extrabold">
                          {statementOrders.reduce((sum, o) => sum + o.requestedQuantityM3, 0).toFixed(2)} م3
                        </td>
                        <td className="px-3 py-2.5 border-l border-slate-300 text-sm font-extrabold text-emerald-700">
                          {statementOrders.reduce((sum, o) => sum + o.deliveredQuantityM3, 0).toFixed(2)} م3
                        </td>
                        <td className="px-3 py-2.5 border-l border-slate-300 text-sm font-extrabold text-amber-700">
                          {statementOrders.reduce((sum, o) => sum + o.remainingQuantityM3, 0).toFixed(2)} م3
                        </td>
                        <td className="px-3 py-2.5"></td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {/* Signatures footer */}
                <hr className="border-t-[3px] border-slate-800 my-6" />
                <div className="flex justify-between items-center px-8 font-extrabold text-sm text-slate-950 mt-4">
                  <div>توقيع المحاسب</div>
                  <div>توقيع المدير</div>
                  <div>توقيع المستلم</div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex justify-end gap-3 mt-4">
                <Button type="button" variant="secondary" onClick={() => setStatementModalOpen(false)}>
                  إغلاق
                </Button>
                {statementOrders.length > 0 && (
                  <Button type="button" loading={printingStatement} onClick={printCustomerStatement}>
                    <Printer size={16} />
                    طباعة كشف الحساب
                  </Button>
                )}
              </div>
            </>
          )}
        </div>
      </Modal>

      <NoProjectWarningModal
        open={noProjectWarningOpen}
        onClose={() => setNoProjectWarningOpen(false)}
        onAddProject={() => {
          setNoProjectWarningOpen(false);
          setQuickAddProjectOpen(true);
        }}
      />

      <QuickAddProjectModal
        open={quickAddProjectOpen}
        customerId={lastCreatedCustomerId || orderForm.getValues("customerId")}
        onClose={() => setQuickAddProjectOpen(false)}
        onSubmit={(values) => createProject.mutate(values)}
      />

      {deleteDialog && (
        <Modal title={deleteDialog.title} open onClose={() => setDeleteDialog(null)}>
          {deleteDialog.loading ? (
            <div className="py-8 text-center text-sm font-semibold text-slate-500">جاري فحص الارتباطات قبل الحذف…</div>
          ) : deleteDialog.safety?.canDelete ? (
            <div className="space-y-4">
              {deleteDialog.printedWarning && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm font-semibold text-amber-800">
                  {deleteDialog.printedWarning}
                </div>
              )}
              <p className="text-sm font-semibold text-slate-700">
                لا توجد ارتباطات تمنع الحذف. سيتم حذف السجل نهائياً ولا يمكن التراجع عن هذه العملية.
              </p>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="secondary" onClick={() => setDeleteDialog(null)}>
                  إلغاء
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  loading={deleteOrderMutation.isPending || deleteTicketMutation.isPending}
                  onClick={() => {
                    if (deleteDialog.type === "order") {
                      deleteOrderMutation.mutate(deleteDialog.id);
                    } else {
                      deleteTicketMutation.mutate(deleteDialog.id);
                    }
                  }}
                >
                  <Trash2 size={14} />
                  حذف نهائي
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700">
                <div className="mb-1 flex items-center gap-2">
                  <AlertTriangle size={16} />
                  لا يمكن حذف هذا السجل بسبب وجود ارتباطات.
                </div>
                <div className="text-xs font-medium text-red-700/90">
                  عالج العناصر المرتبطة أولاً، ثم أعد المحاولة.
                </div>
              </div>
              {(deleteDialog.safety?.blockers ?? []).map((blocker) => (
                <div key={blocker.type} className="rounded-lg border border-amber-200 bg-amber-50/70 p-3">
                  <div className="mb-1.5 text-xs font-bold text-amber-700">
                    {blocker.label} ({blocker.count})
                  </div>
                  <ul className="space-y-0.5">
                    {blocker.examples.map((example) => (
                      <li key={example} className="truncate text-xs text-slate-600" title={example}>
                        · {example}
                      </li>
                    ))}
                    {blocker.count > blocker.examples.length && (
                      <li className="text-xs text-slate-400">… و {blocker.count - blocker.examples.length} عناصر أخرى</li>
                    )}
                  </ul>
                </div>
              ))}
              <div className="flex justify-end">
                <Button type="button" variant="secondary" onClick={() => setDeleteDialog(null)}>
                  إغلاق
                </Button>
              </div>
            </div>
          )}
        </Modal>
      )}

      {contextMenu && (
        <div
          style={{
            position: "fixed",
            left: `${contextMenu.x}px`,
            top: `${contextMenu.y}px`,
            zIndex: 9999
          }}
          className="min-w-[160px] rounded-lg border border-slate-200 bg-white/90 p-1.5 shadow-xl backdrop-blur-md transition-all duration-150 scale-100 origin-top-left animate-in fade-in zoom-in-95 text-right font-medium text-slate-700"
          onClick={(e) => e.stopPropagation()}
        >
          {contextMenu.type === "order" ? (
            <div className="flex flex-col gap-0.5">
              <button
                type="button"
                className="flex w-full items-center justify-end gap-2 rounded px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
                onClick={() => {
                  setContextMenu(null);
                  void triggerEditOrder(contextMenu.id);
                }}
              >
                <span>تعديل الطلبية</span>
                <Edit3 size={14} className="text-slate-500" />
              </button>
              <button
                type="button"
                className="flex w-full items-center justify-end gap-2 rounded px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
                onClick={() => {
                  const orderRow = contextMenu.data as OrderListRow;
                  setContextMenu(null);
                  void openCustomerStatement(orderRow.customerId || "", orderRow.customerName);
                }}
              >
                <span>كشف حساب للزبون</span>
                <FileText size={14} className="text-slate-500" />
              </button>
              <div className="my-1 border-t border-slate-100" />
              <button
                type="button"
                className="flex w-full items-center justify-end gap-2 rounded px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors"
                onClick={() => {
                  setContextMenu(null);
                  void triggerDeleteOrder(contextMenu.data);
                }}
              >
                <span>حذف الطلبية</span>
                <Trash2 size={14} className="text-red-500" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="flex w-full items-center justify-end gap-2 rounded px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors"
              onClick={() => {
                setContextMenu(null);
                void triggerDeleteTicket(contextMenu.data);
              }}
            >
              <span>حذف الإيصال</span>
              <Trash2 size={14} className="text-red-500" />
            </button>
          )}
        </div>
      )}
    </section>
  );
}

function parseOrdersSearchFocus(target: SearchNavigationTarget | null): PendingSearchFocus | null {
  if (!target || target.page !== "orders") {
    return null;
  }

  const metadata = target.metadata ?? {};
  const orderId = stringMetadata(metadata.orderId) || (target.entityType === "orders" ? target.entityId : "");
  const ticketId = stringMetadata(metadata.ticketId) || (target.entityType === "delivery_tickets" ? target.entityId : "");
  if (!orderId) {
    return null;
  }

  return {
    orderId,
    ticketId: ticketId || null,
    date: firstDateValue(metadata.ticketDate, metadata.orderDate, target.subtitle),
    label: target.title,
    nonce: target.nonce
  };
}

function stringMetadata(value: unknown): string {
  return typeof value === "string" && value.trim().length > 0 ? value : "";
}

function firstDateValue(...values: unknown[]): string | null {
  for (const value of values) {
    if (typeof value !== "string") {
      continue;
    }
    const match = value.match(/\d{4}-\d{2}-\d{2}/);
    if (match?.[0]) {
      return match[0];
    }
  }
  return null;
}

function scrollDataRowIntoView(ref: RefObject<HTMLElement | null>, rowId: string): void {
  window.setTimeout(() => {
    const row = ref.current?.querySelector<HTMLElement>(`[data-row-id="${escapeDataAttribute(rowId)}"]`);
    row?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, 80);
}

function escapeDataAttribute(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function OrderStatusBadge({ status }: { status: string }): JSX.Element {
  const styles: Record<string, string> = {
    POSTED: "bg-green-100 text-green-700",
    DRAFT: "bg-amber-100 text-amber-700",
    UNPOSTED: "bg-orange-100 text-orange-700",
    CLOSED: "bg-slate-200 text-slate-700",
    CANCELLED: "bg-red-100 text-red-700"
  };
  const labels: Record<string, string> = {
    POSTED: "مرحلة",
    DRAFT: "غير مرحلة",
    UNPOSTED: "مفتوحة بعد إلغاء الترحيل",
    CLOSED: "مغلقة",
    CANCELLED: "ملغاة"
  };
  return (
    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${styles[status] ?? styles.DRAFT}`}>
      {labels[status] ?? status}
    </span>
  );
}

function TicketStatusBadge({ status }: { status: string }): JSX.Element {
  return (
    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${status === "ACTIVE" ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>
      {status === "ACTIVE" ? "فعال" : "ملغى"}
    </span>
  );
}

function PrintStatusBadge({ status }: { status: string }): JSX.Element {
  const styles: Record<string, string> = {
    NOT_PRINTED: "bg-slate-100 text-slate-700",
    PRINTED: "bg-blue-100 text-blue-700",
    REPRINTED: "bg-purple-100 text-purple-700"
  };
  const labels: Record<string, string> = {
    NOT_PRINTED: "غير مطبوع",
    PRINTED: "مطبوع",
    REPRINTED: "معاد طباعته"
  };
  return <span className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${styles[status] ?? styles.NOT_PRINTED}`}>{labels[status] ?? status}</span>;
}

function translateOwnership(value: string): string {
  return value === "rented" ? "مستأجرة" : "مملوكة";
}

function ownershipFromVehicleMetadata(metadata: Record<string, unknown> | undefined): "owned" | "rented" {
  return metadata?.ownership === "rented" ? "rented" : "owned";
}

function UnpostModal({
  open,
  onClose,
  onSubmit
}: {
  open: boolean;
  onClose(): void;
  onSubmit(reason: string): void;
}): JSX.Element {
  const [reason, setReason] = useState("");
  return (
    <Modal title="إلغاء الترحيل" open={open} onClose={onClose}>
      <div className="space-y-3">
        <Field label="سبب إلغاء الترحيل">
          <Textarea value={reason} onChange={(event) => setReason(event.target.value)} />
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button type="button" variant="danger" onClick={() => onSubmit(reason)}>
            تأكيد
          </Button>
        </div>
      </div>
    </Modal>
  );
}


function QuickAddCustomerModal({
  open,
  name,
  onClose,
  onSubmit
}: {
  open: boolean;
  name: string;
  onClose(): void;
  onSubmit(values: any): void;
}): JSX.Element {
  const form = useForm({
    defaultValues: {
      name,
      phone: "",
      address: "",
      taxNumber: ""
    }
  });

  useEffect(() => {
    if (open) {
      form.reset({ name, phone: "", address: "", taxNumber: "" });
    }
  }, [open, name, form]);

  return (
    <Modal title="إضافة زبون جديد" open={open} onClose={onClose}>
      <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)}>
        <Field label="اسم الزبون">
          <Input {...form.register("name")} required />
        </Field>
        <Field label="الهاتف">
          <Input {...form.register("phone")} />
        </Field>
        <Field label="العنوان">
          <Input {...form.register("address")} />
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button type="submit" loading={form.formState.isSubmitting}>حفظ</Button>
        </div>
      </form>
    </Modal>
  );
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value);
}

function translateErrorMessage(message: string): string {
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

function OrderFormModal({
  open,
  editing,
  bootstrap,
  orderForm,
  error,
  onClose,
  onSubmit,
  onQuickAddCustomer,
  onQuickAddProject
}: {
  open: boolean;
  editing: any;
  bootstrap: any;
  orderForm: any;
  error: string | null;
  onClose(): void;
  onSubmit(values: any): void;
  onQuickAddCustomer(name: string): void;
  onQuickAddProject(name: string): void;
}): JSX.Element {
  const selectedCustomerId = orderForm.watch("customerId");

  const filteredProjects = useMemo(() => {
    if (!bootstrap?.projects) return [];
    if (!selectedCustomerId) return [];
    return bootstrap.projects.filter((p: any) => p.customerId === selectedCustomerId);
  }, [bootstrap?.projects, selectedCustomerId]);

  const selectedPumpTypeId = orderForm.watch("pumpTypeId");
  useEffect(() => {
    if (selectedPumpTypeId && bootstrap?.pumpTypes) {
      const type = bootstrap.pumpTypes.find((t: any) => t.id === selectedPumpTypeId);
      if (type) {
        orderForm.setValue("pumpType", type.name, { shouldValidate: true });
      }
    }
  }, [selectedPumpTypeId, bootstrap?.pumpTypes, orderForm]);

  const onInvalid = (errors: any) => {
    const errorKeys = Object.keys(errors);
    if (errorKeys.length > 0) {
      const firstKey = errorKeys[0];
      if (firstKey) {
        orderForm.setFocus(firstKey);
      }
    }
  };

  const errors = orderForm.formState.errors;

  return (
    <Modal title={editing ? "تعديل طلبية" : "طلبية جديدة"} open={open} onClose={onClose} wide>
      <form 
        className="grid grid-cols-3 gap-x-4 gap-y-3 pb-16" 
        onSubmit={orderForm.handleSubmit(onSubmit, onInvalid)}
      >
        {Object.keys(errors).length > 0 && (
          <div className="col-span-3 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm font-semibold text-red-700 flex items-center gap-2 animate-pulse">
            <svg className="w-5 h-5 text-red-500 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
            </svg>
            <span>يرجى تعبئة الحقول المطلوبة بشكل صحيح (محددة باللون الأحمر أدناه)</span>
          </div>
        )}

        <Field label="التاريخ">
          <Input 
            type="date" 
            {...orderForm.register("orderDate")} 
            className={errors.orderDate ? "border-red-500 ring-2 ring-red-100" : ""}
          />
          {errors.orderDate && (
            <span className="mt-1 block text-xs font-bold text-red-600">{errors.orderDate.message}</span>
          )}
        </Field>

        <Field label="الزبون">
          <CustomerCombobox
            value={selectedCustomerId}
            displayValue={editing?.customerName || ""}
            onChange={(id) => {
              orderForm.setValue("customerId", id, { shouldValidate: true });
              orderForm.setValue("projectId", "", { shouldValidate: true });
              orderForm.clearErrors("customerId");
            }}
            allowCreate
            onCreateNew={onQuickAddCustomer}
            className={errors.customerId ? "border-red-500 ring-2 ring-red-100" : ""}
          />
          <input type="hidden" {...orderForm.register("customerId")} />
          {errors.customerId && (
            <span className="mt-1 block text-xs font-bold text-red-600">{errors.customerId.message}</span>
          )}
        </Field>

        <Field label="المشروع">
          <ProjectCombobox
            value={orderForm.watch("projectId")}
            displayValue={editing?.projectName || ""}
            customerId={selectedCustomerId}
            onChange={(id) => {
              orderForm.setValue("projectId", id, { shouldValidate: true });
              orderForm.clearErrors("projectId");
            }}
            allowCreate
            onCreateNew={(name) => {
              if (selectedCustomerId) {
                onQuickAddProject(name);
              }
            }}
            className={errors.projectId ? "border-red-500 ring-2 ring-red-100" : ""}
          />
          <input type="hidden" {...orderForm.register("projectId")} />
          {errors.projectId && (
            <span className="mt-1 block text-xs font-bold text-red-600">{errors.projectId.message}</span>
          )}
        </Field>

        <Field label="العيار">
          <GradeCombobox
            value={orderForm.watch("concreteGradeId")}
            displayValue={editing?.concreteGrade?.name || ""}
            onChange={(id) => {
              orderForm.setValue("concreteGradeId", id, { shouldValidate: true });
              if (id) {
                orderForm.setValue("mixtureId", "", { shouldValidate: true });
              }
              orderForm.clearErrors("concreteGradeId");
              orderForm.clearErrors("mixtureId");
            }}
            className={errors.concreteGradeId ? "border-red-500 ring-2 ring-red-100" : ""}
          />
          <input type="hidden" {...orderForm.register("concreteGradeId")} />
          {errors.concreteGradeId && (
            <span className="mt-1 block text-xs font-bold text-red-600">{errors.concreteGradeId.message}</span>
          )}
        </Field>

        <Field label="الخلطة">
          <MixtureCombobox
            value={orderForm.watch("mixtureId")}
            displayValue={editing?.mixture?.name || ""}
            onChange={(id) => {
              orderForm.setValue("mixtureId", id, { shouldValidate: true });
              if (id) {
                orderForm.setValue("concreteGradeId", "", { shouldValidate: true });
              }
              orderForm.clearErrors("concreteGradeId");
              orderForm.clearErrors("mixtureId");
            }}
            className={errors.mixtureId ? "border-red-500 ring-2 ring-red-100" : ""}
          />
          <input type="hidden" {...orderForm.register("mixtureId")} />
          {errors.mixtureId && (
            <span className="mt-1 block text-xs font-bold text-red-600">{errors.mixtureId.message}</span>
          )}
        </Field>

        <Field label="الكمية المطلوبة م3">
          <Input 
            type="number" 
            step="0.01" 
            {...orderForm.register("requestedQuantityM3")} 
            className={errors.requestedQuantityM3 ? "border-red-500 ring-2 ring-red-100" : ""}
          />
          {errors.requestedQuantityM3 && (
            <span className="mt-1 block text-xs font-bold text-red-600">{errors.requestedQuantityM3.message}</span>
          )}
        </Field>

        <Field label="المسافة كم">
          <Input 
            type="number" 
            step="0.01" 
            {...orderForm.register("distanceKm")} 
            className={errors.distanceKm ? "border-red-500 ring-2 ring-red-100" : ""}
          />
          {errors.distanceKm && (
            <span className="mt-1 block text-xs font-bold text-red-600">{errors.distanceKm.message}</span>
          )}
        </Field>

        <Field label="نوع الصب">
          <PumpTypeCombobox
            value={orderForm.watch("pumpTypeId")}
            displayValue={editing?.order.pumpType || ""}
            onChange={(id, name) => {
              orderForm.setValue("pumpTypeId", id, { shouldValidate: true });
              orderForm.setValue("pumpType", name, { shouldValidate: true });
              orderForm.clearErrors("pumpTypeId");
            }}
            className={errors.pumpTypeId ? "border-red-500 ring-2 ring-red-100" : ""}
          />
          <input type="hidden" {...orderForm.register("pumpTypeId")} />
          <input type="hidden" {...orderForm.register("pumpType")} />
          {errors.pumpTypeId && (
            <span className="mt-1 block text-xs font-bold text-red-600">{errors.pumpTypeId.message}</span>
          )}
        </Field>

        <Field label="ملكية المضخة">
          <select
            className={cn(
              "h-10 w-full rounded-lg border bg-white px-3 text-sm outline-none transition-all focus:border-accent focus:ring-2 focus:ring-blue-100",
              errors.pumpOwnership ? "border-red-500 ring-2 ring-red-100" : "border-line"
            )}
            value={orderForm.watch("pumpOwnership")}
            onChange={(e) => {
              orderForm.setValue("pumpOwnership", e.target.value as "owned" | "rented", { shouldValidate: true });
              orderForm.clearErrors("pumpOwnership");
            }}
          >
            <option value="">اختر الملكية</option>
            <option value="owned">مملوكة</option>
            <option value="rented">مؤجرة</option>
          </select>
          {errors.pumpOwnership && (
            <span className="mt-1 block text-xs font-bold text-red-600">{errors.pumpOwnership.message}</span>
          )}
        </Field>

        <Field label="العنصر المصبوب">
          <CastElementCombobox
            value={orderForm.watch("castElementId")}
            displayValue={editing?.castElementName || ""}
            onChange={(id) => {
              orderForm.setValue("castElementId", id, { shouldValidate: true });
              orderForm.clearErrors("castElementId");
            }}
            className={errors.castElementId ? "border-red-500 ring-2 ring-red-100" : ""}
          />
          <input type="hidden" {...orderForm.register("castElementId")} />
          {errors.castElementId && (
            <span className="mt-1 block text-xs font-bold text-red-600">{errors.castElementId.message}</span>
          )}
        </Field>

        <Field label="المعتمد/المندوب">
          <DelegateCombobox
            value={orderForm.watch("delegateId")}
            displayValue={editing?.delegateName || ""}
            onChange={(id) => {
              orderForm.setValue("delegateId", id, { shouldValidate: true });
              orderForm.clearErrors("delegateId");
            }}
            className={errors.delegateId ? "border-red-500 ring-2 ring-red-100" : ""}
          />
          <input type="hidden" {...orderForm.register("delegateId")} />
          {errors.delegateId && (
            <span className="mt-1 block text-xs font-bold text-red-600">{errors.delegateId.message}</span>
          )}
        </Field>

        {error && <div className="col-span-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{translateErrorMessage(error)}</div>}

        <div className="col-span-3 sticky bottom-0 bg-white border-t border-line -mx-6 -mb-6 mt-4 p-4 flex justify-end gap-2 z-10 flex-shrink-0">
          <Button type="button" variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button type="submit" loading={orderForm.formState.isSubmitting}>حفظ</Button>
        </div>
      </form>
    </Modal>
  );
}

function NoProjectWarningModal({
  open,
  onClose,
  onAddProject
}: {
  open: boolean;
  onClose(): void;
  onAddProject(): void;
}): JSX.Element {
  return (
    <Modal title="تنبيه" open={open} onClose={onClose}>
      <div className="space-y-4 text-center">
        <div className="py-4 text-lg font-medium text-slate-900">الزبون بلا مشروع، يرجى إضافة مشروع لهذا الزبون.</div>
        <div className="flex justify-center gap-3">
          <Button variant="secondary" onClick={onClose}>
            إغلاق
          </Button>
          <Button onClick={onAddProject}>إضافة مشروع</Button>
        </div>
      </div>
    </Modal>
  );
}

function QuickAddProjectModal({
  open,
  customerId,
  onClose,
  onSubmit
}: {
  open: boolean;
  customerId: string;
  onClose(): void;
  onSubmit(values: any): void;
}): JSX.Element {
  const { register, handleSubmit, reset, formState } = useForm({
    defaultValues: {
      customerId,
      name: "مشروع جديد",
      area: "",
      address: ""
    }
  });

  useEffect(() => {
    if (open) {
      reset({ customerId, name: "مشروع جديد", area: "", address: "" });
    }
  }, [open, customerId, reset]);

  return (
    <Modal title="إضافة مشروع سريع" open={open} onClose={onClose}>
      <form className="space-y-3" onSubmit={handleSubmit(onSubmit)}>
        <input type="hidden" {...register("customerId")} />
        <Field label="اسم المشروع">
          <Input {...register("name")} autoFocus />
        </Field>
        <Field label="المنطقة">
          <Input {...register("area")} />
        </Field>
        <Field label="العنوان">
          <Input {...register("address")} />
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button type="submit" loading={formState.isSubmitting}>حفظ المشروع</Button>
        </div>
      </form>
    </Modal>
  );
}
