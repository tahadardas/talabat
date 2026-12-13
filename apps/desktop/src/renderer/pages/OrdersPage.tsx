import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { RefreshCw, Eye, EyeOff, Printer } from "lucide-react";
import defaultBrandLogoUrl from "../assets/ready-mix-logo.png?inline";
import { buildDailyOrdersHtml } from "../lib/printDocuments";
import { Button, Field, Input, Modal, PageTitle, Select, Textarea } from "../components/ui";
import { invokeApi, invokeLocalApi } from "../lib/api";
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
import { useToast } from "../components/ToastProvider";
import { ErrorBanner } from "../components/ErrorBanner";
import { APP_SHORTCUT_EVENT } from "../lib/keyboardShortcuts";
import { applyPageSetup } from "@ready-mix/shared";

// Modular Subcomponents
import { OrdersStatsPanel } from "./orders/OrdersStatsPanel";
import { OrdersFiltersPanel } from "./orders/OrdersFiltersPanel";
import { OrdersActionsBar } from "./orders/OrdersActionsBar";
import { OrdersTable } from "./orders/OrdersTable";
import { TicketsTable } from "./orders/TicketsTable";
import { CustomerDeliveriesReportModal } from "./orders/CustomerDeliveriesReportModal";
import { DeleteSafetyDialog, type DeleteDialogState, type DeleteSafetyResult } from "./orders/DeleteSafetyDialog";
import { OrderContextMenu } from "./orders/OrderContextMenu";
import { TicketContextMenu } from "./orders/TicketContextMenu";

import { formatNumber, translateErrorMessage, ownershipFromVehicleMetadata } from "./orders/utils";
import type { BootstrapData, DeliveryTicket, OrderDetails, OrderListRow, OrdersDaySummary, RenderedDocument } from "../lib/types";
import type { SearchNavigationTarget } from "../components/Layout";

const today = new Date().toISOString().slice(0, 10);

const orderSchema = z.object({
  orderDate: z.string().min(1, "التاريخ مطلوب"),
  customerId: z.string().trim().min(1, "الزبون مطلوب"),
  projectId: z.string().trim().min(1, "المشروع مطلوب"),
  concreteGradeId: z.preprocess((val) => val === "" ? null : val, z.string().trim().min(1, "العيار غير صالح").nullable().optional()),
  mixtureId: z.preprocess((val) => val === "" ? null : val, z.string().trim().min(1, "الخلطة غير صالحة").nullable().optional()),
  requestedQuantityM3: z.preprocess(
    (val) => (val === "" || val === null || val === undefined ? undefined : Number(val)),
    z.number({ message: "الكمية المطلوبة مطلوبة" }).positive("الكمية المطلوبة يجب أن تكون أكبر من صفر")
  ),
  distanceKm: z.preprocess(
    (val) => (val === "" || val === null || val === undefined ? undefined : Number(val)),
    z.number({ message: "المسافة مطلوبة" }).positive("المسافة يجب أن تكون أكبر من صفر")
  ),
  pumpType: z.string().optional().default(""),
  pumpTypeId: z.preprocess((val) => val === "" ? null : val, z.string().trim().min(1).nullable().optional()),
  delegateId: z.preprocess((val) => val === "" ? null : val, z.string().trim().min(1).nullable().optional()),
  castElementId: z.preprocess((val) => val === "" ? null : val, z.string().trim().min(1).nullable().optional()),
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
  vehicleId: z.string().trim().min(1, "السيارة مطلوبة"),
  vehicleOwnership: z.enum(["owned", "rented"]).default("owned"),
  driverId: z.string().trim().min(1, "السائق مطلوب"),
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

export function OrdersPage({ navigationTarget = null }: { navigationTarget?: SearchNavigationTarget | null }): JSX.Element {
  const auth = useAuth();
  const toast = useToast();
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
  
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  
  const [quickAddCustomerOpen, setQuickAddCustomerOpen] = useState(false);
  const [quickAddCustomerName, setQuickAddCustomerName] = useState("");
  const [noProjectWarningOpen, setNoProjectWarningOpen] = useState(false);
  const [quickAddProjectOpen, setQuickAddProjectOpen] = useState(false);
  const [quickAddProjectName, setQuickAddProjectName] = useState("");
  
  const [showFilters, setShowFilters] = useState(false);
  const [showStats, setShowStats] = useState(true);
  const [pendingSearchFocus, setPendingSearchFocus] = useState<PendingSearchFocus | null>(null);
  const [searchFocusMessage, setSearchFocusMessage] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [deleteDialog, setDeleteDialog] = useState<DeleteDialogState | null>(null);
  const [deleteReason, setDeleteReason] = useState("");
  
  const [statementModalOpen, setStatementModalOpen] = useState(false);
  const [statementCustomerId, setStatementCustomerId] = useState("");
  const [statementCustomerName, setStatementCustomerName] = useState("");
  const [statementOrders, setStatementOrders] = useState<OrderListRow[]>([]);
  const [statementLoading, setStatementLoading] = useState(false);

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

  const printDailyTable = useMutation({
    mutationFn: async () => {
      const settings = bootstrap.data?.settings;
      if (!settings) throw new Error("إعدادات الشركة غير متوفرة للطباعة.");
      await invokeLocalApi("print.html", {
        html: buildDailyOrdersHtml({ settings, orders: orders.data ?? [], date: selectedDate, fallbackLogoSource: defaultBrandLogoUrl }),
        pageSize: "A4",
        orientation: "portrait",
        marginMm: 8,
        silent: false
      });
    },
    onError: (mutationError: Error) => toast.showToast(mutationError.message || "تعذرت طباعة جدول اليوم.", "error")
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
      toast.showToast(editingOrder ? "تم تعديل الطلبية بنجاح" : "تم إنشاء الطلبية بنجاح", "success");
    },
    onError: (mutationError) => {
      setError((mutationError as Error).message);
      toast.showToast((mutationError as Error).message, "error");
    }
  });

  const createCustomer = useMutation({
    mutationFn: (values: any) => invokeApi("customers.create", auth.token ?? undefined, values),
    onSuccess: async (newCustomer: any) => {
      setQuickAddCustomerOpen(false);
      await client.invalidateQueries({ queryKey: ["bootstrap"] });
      orderForm.setValue("customerId", newCustomer.id);
      setNoProjectWarningOpen(true);
      toast.showToast("تم إضافة الزبون بنجاح", "success");
    },
    onError: (mutationError) => {
      toast.showToast((mutationError as Error).message || "تعذر إضافة الزبون", "error");
    }
  });

  const createProject = useMutation({
    mutationFn: (values: any) => invokeApi("projects.create", auth.token ?? undefined, values),
    onSuccess: async (newProject: any) => {
      setQuickAddProjectOpen(false);
      await client.invalidateQueries({ queryKey: ["bootstrap"] });
      orderForm.setValue("projectId", newProject.id);
      toast.showToast("تم إضافة المشروع بنجاح", "success");
    },
    onError: (mutationError) => {
      toast.showToast((mutationError as Error).message || "تعذر إضافة المشروع", "error");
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
      toast.showToast("تم إضافة الإيصال بنجاح", "success");
    },
    onError: (mutationError) => {
      setError((mutationError as Error).message);
      toast.showToast((mutationError as Error).message, "error");
    }
  });

  const updateTicket = useMutation({
    mutationFn: (data: { id: string; values: TicketValues }) =>
      invokeApi("tickets.update", auth.token ?? undefined, data),
    onSuccess: async () => {
      setEditingTicket(null);
      await invalidateOperationalData();
      toast.showToast("تم تعديل الإيصال بنجاح", "success");
    },
    onError: (mutationError) => {
      setError((mutationError as Error).message);
      toast.showToast((mutationError as Error).message, "error");
    }
  });

  const postMutation = useMutation({
    mutationFn: (id: string) => invokeApi("orders.post", auth.token ?? undefined, id),
    onMutate: () => {
      setError(null);
      setNotice(null);
    },
    onSuccess: async () => {
      await invalidateOperationalData();
      toast.showToast("تم ترحيل الطلبية بنجاح", "success");
    },
    onError: (mutationError) => {
      setError((mutationError as Error).message);
      toast.showToast((mutationError as Error).message, "error");
    }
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
        toast.showToast(`تم ترحيل ${result.postedCount} طلبية، وتعذر ترحيل ${result.failed.length}`, "warning");
        return;
      }

      const msg = result.postedCount > 0
        ? `تم ترحيل ${result.postedCount} طلبية بنجاح.`
        : "لا توجد طلبيات غير مرحلة ضمن النتائج الحالية.";
      setNotice(msg);
      toast.showToast(msg, "success");
    },
    onError: (mutationError) => {
      setError((mutationError as Error).message);
      toast.showToast((mutationError as Error).message, "error");
    }
  });

  const unpostMutation = useMutation({
    mutationFn: (data: { id: string; reason: string }) => invokeApi("orders.unpost", auth.token ?? undefined, data),
    onSuccess: async () => {
      setUnpostOrderId(null);
      await invalidateOperationalData();
      toast.showToast("تم إلغاء ترحيل الطلبية بنجاح", "success");
    },
    onError: (mutationError) => {
      setError((mutationError as Error).message);
      toast.showToast((mutationError as Error).message, "error");
    }
  });

  const previewMutation = useMutation({
    mutationFn: (ticketId: string) => invokeApi<RenderedDocument>("tickets.preview", auth.token ?? undefined, ticketId),
    onSuccess: setPreview,
    onError: (mutationError) => {
      setError((mutationError as Error).message);
      toast.showToast((mutationError as Error).message, "error");
    }
  });

  const printMutation = useMutation({
    mutationFn: async (ticketId: string) => {
      const rendered = await invokeApi<RenderedDocument>("tickets.printPrepare", auth.token ?? undefined, ticketId);
      await invokeLocalApi("print.html", {
        html: rendered.html,
        pageSize: rendered.paperSize,
        orientation: rendered.orientation,
        marginMm: rendered.marginMm,
        silent: true
      });
      await invokeApi<boolean>("tickets.confirmPrinted", auth.token ?? undefined, ticketId);
      return rendered;
    },
    onSuccess: async () => {
      await invalidateOperationalData();
      toast.showToast("تم إرسال أمر الطباعة وتحديث الإيصال", "success");
    },
    onError: (mutationError) => {
      setError((mutationError as Error).message);
      toast.showToast((mutationError as Error).message, "error");
    }
  });

  const deleteOrderMutation = useMutation({
    mutationFn: (request: { id: string; reason: string }) => invokeApi("orders.delete", auth.token ?? undefined, request),
    onSuccess: async () => {
      setSelectedOrderId(null);
      setDeleteDialog(null);
      await invalidateOperationalData();
      setNotice("تم حذف الطلبية بنجاح.");
      toast.showToast("تم حذف الطلبية بنجاح", "success");
    },
    onError: (mutationError) => {
      setError((mutationError as Error).message);
      toast.showToast((mutationError as Error).message, "error");
    }
  });

  const deleteTicketMutation = useMutation({
    mutationFn: (request: { id: string; reason: string }) => invokeApi("tickets.delete", auth.token ?? undefined, request),
    onSuccess: async () => {
      setSelectedTicketId(null);
      setDeleteDialog(null);
      await invalidateOperationalData();
      setNotice("تم حذف الإيصال بنجاح.");
      toast.showToast("تم حذف الإيصال بنجاح", "success");
    },
    onError: (mutationError) => {
      setError((mutationError as Error).message);
      toast.showToast((mutationError as Error).message, "error");
    }
  });

  const triggerDeleteOrder = async (order: OrderListRow): Promise<void> => {
    setDeleteReason("");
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
    setDeleteReason("");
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
  const serverToday = summary.data?.serverToday;
  const selectedOrderIsHistorical = Boolean(
    selectedDetails && serverToday && selectedDetails.order.orderDate < serverToday && !auth.isAdmin
  );
  const selectedTicketIsHistorical = Boolean(
    selectedTicket && serverToday && selectedTicket.ticketDate < serverToday && !auth.isAdmin
  );
  
  const postableOrderCount = (orders.data ?? []).filter(
    (order) => order.postingStatus === "DRAFT" || order.postingStatus === "UNPOSTED"
  ).length;
  
  const canModifySelectedTickets = Boolean(
    selectedDetails && !selectedOrderIsHistorical && (selectedDetails.order.postingStatus === "DRAFT" || selectedDetails.order.postingStatus === "UNPOSTED")
  );
  
  const canEditSelected = Boolean(
    selectedDetails && !selectedOrderIsHistorical && (selectedDetails.order.postingStatus === "DRAFT" || selectedDetails.order.postingStatus === "UNPOSTED")
  );
  
  const canPrintSelectedTicket = Boolean(
    selectedTicket && (selectedTicket.printCount === 0 ? auth.has("tickets.print") : auth.has("tickets.reprint"))
  );
  
  const canEditSelectedTicket = Boolean(
    selectedTicket && !selectedTicketIsHistorical && selectedTicket.status === "ACTIVE" && canModifySelectedTickets && auth.has("tickets.edit")
  );

  const openCreateOrder = useCallback((): void => {
    setError(null);
    setBannerError(null);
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
  }, [orderForm, selectedDate]);

  useEffect(() => {
    if (!auth.has("orders.create")) return undefined;
    const handleCreateShortcut = (): void => openCreateOrder();
    window.addEventListener(APP_SHORTCUT_EVENT, handleCreateShortcut);
    return () => window.removeEventListener(APP_SHORTCUT_EVENT, handleCreateShortcut);
  }, [auth, openCreateOrder]);

  const openCreateTicket = (): void => {
    setError(null);
    setBannerError(null);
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
      setBannerError(null);
      const orderDetails = await invokeApi<OrderDetails>("orders.get", auth.token ?? undefined, orderId);
      if (!orderDetails) {
        throw new Error("تعذر تحميل تفاصيل الطلبية.");
      }
      
      if (orderDetails.order.postingStatus === "POSTED") {
        setBannerError("لا يمكن تعديل طلبية مرحلة. قم بإلغاء الترحيل أولاً إذا كانت لديك صلاحية.");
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

  const openCustomerDeliveriesReport = async (customerId: string, customerName: string) => {
    setStatementCustomerId(customerId);
    setStatementCustomerName(customerName);
    setStatementOrders([]);
    setStatementLoading(true);
    setStatementModalOpen(true);
    setError(null);
    setBannerError(null);
    try {
      const rows = await invokeApi<OrderListRow[]>("orders.list", auth.token ?? undefined, { customerId });
      setStatementOrders(rows || []);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setStatementLoading(false);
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
                className="flex items-center gap-1.5"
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

      {bannerError && <ErrorBanner message={bannerError} onClose={() => setBannerError(null)} />}

      {showStats && (
        <OrdersStatsPanel
          orderCount={summary.data?.orderCount ?? 0}
          ticketCount={summary.data?.ticketCount ?? 0}
          totalRequestedQuantityM3={summary.data?.totalRequestedQuantityM3 ?? 0}
          totalDeliveredQuantityM3={summary.data?.totalDeliveredQuantityM3 ?? 0}
          totalCementConsumptionKg={summary.data?.totalCementConsumptionKg ?? 0}
          cementBalanceKg={summary.data?.cementBalanceKg ?? 0}
        />
      )}

      <OrdersFiltersPanel
        orderSearch={orderSearch}
        setOrderSearch={setOrderSearch}
        filterPostingStatus={filterPostingStatus}
        setFilterPostingStatus={setFilterPostingStatus}
        filterCustomerId={filterCustomerId}
        setFilterCustomerId={setFilterCustomerId}
        filterProjectId={filterProjectId}
        setFilterProjectId={setFilterProjectId}
        filterPumpTypeId={filterPumpTypeId}
        setFilterPumpTypeId={setFilterPumpTypeId}
        filterMaterialKey={filterMaterialKey}
        setFilterMaterialKey={setFilterMaterialKey}
        bootstrapData={bootstrap.data}
        clearFilters={clearOrderFilters}
        resultsCount={orders.data?.length ?? 0}
        showFilters={showFilters}
        setShowFilters={setShowFilters}
      />

      <OrdersActionsBar
        hasPermission={(perm) => auth.has(perm as any)}
        selectedDetails={selectedDetails ?? null}
        selectedTicket={selectedTicket}
        postableOrderCount={postableOrderCount}
        canModifySelectedTickets={canModifySelectedTickets}
        canEditSelected={canEditSelected}
        canPrintSelectedTicket={canPrintSelectedTicket}
        canEditSelectedTicket={canEditSelectedTicket}
        canMutateSelectedOrder={!selectedOrderIsHistorical}
        printPending={printMutation.isPending}
        postPending={postMutation.isPending}
        postAllPending={postAllMutation.isPending}
        onOpenCreateOrder={openCreateOrder}
        onOpenCreateTicket={openCreateTicket}
        onEditOrder={() => selectedDetails && triggerEditOrder(selectedDetails.order.id)}
        onPostOrder={() => selectedDetails && postMutation.mutate(selectedDetails.order.id)}
        onPostAllOrders={() => {
          setError(null);
          setNotice(null);
          setPostAllConfirmOpen(true);
        }}
        onUnpostOrder={() => selectedDetails && setUnpostOrderId(selectedDetails.order.id)}
        onEditTicket={() => {
          if (!selectedTicket) return;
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
        onPreviewTicket={() => selectedTicket && previewMutation.mutate(selectedTicket.id)}
        onPrintTicket={() => selectedTicket && printMutation.mutate(selectedTicket.id)}
      />

      {error && <ErrorBanner message={translateErrorMessage(error)} onClose={() => setError(null)} />}
      {notice && <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 shadow-sm" role="status">{notice}</div>}

      {searchFocusMessage && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm font-semibold text-blue-900 shadow-sm">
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

      <section ref={ordersSectionRef} className="section-panel p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-black tracking-tight text-slate-950">طلبيات {selectedDate}</h2>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
              عدد الطلبيات: {orders.data?.length ?? 0}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <div className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">حدد طلبية لعرض إيصالاتها</div>
            {auth.has("reports.print") && (
              <Button
                type="button"
                variant="secondary"
                disabled={!orders.data?.length}
                loading={printDailyTable.isPending}
                onClick={() => printDailyTable.mutate()}
              >
                <Printer size={16} />
                طباعة جدول اليوم
              </Button>
            )}
          </div>
        </div>
        <OrdersTable
          data={orders.data ?? []}
          selectedOrderId={selectedOrderId}
          onRowSelect={setSelectedOrderId}
          onRowContextMenu={handleOrderContextMenu}
          loading={orders.isFetching}
        />
      </section>

      <section ref={ticketsSectionRef} className="section-panel p-4">
        <div className="mb-2 grid grid-cols-[1fr_auto] items-center gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-black tracking-tight text-slate-950">إيصالات الطلبية المحددة</h2>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                عدد الإيصالات: {selectedDetails?.tickets.length ?? 0}
              </span>
            </div>
            {selectedDetails ? (
              <div className="mt-1 flex flex-wrap gap-3 text-sm text-slate-600">
                <span>الطلبية: {selectedDetails.order.orderNo}</span>
                <span>الزبون: {selectedDetails.customerName}</span>
                <span>المشروع: {selectedDetails.projectName}</span>
                <span>المحمل: {formatNumber(selectedDetails.deliveredQuantityM3)}</span>
                <span>المتبقي: {formatNumber(selectedDetails.remainingQuantityM3)}</span>
                <span>مصروف الإسمنت: {formatNumber(selectedDetails.cementConsumptionKg)} كغ</span>
                {selectedOrderIsHistorical && (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 font-bold text-amber-800" title="البيانات التاريخية لا يمكن تعديلها إلا بواسطة مدير النظام.">
                    🔒 سجل تاريخي — للقراءة فقط
                  </span>
                )}
                {selectedTicketIsHistorical && (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 font-bold text-amber-800" title="البيانات التاريخية لا يمكن تعديلها إلا بواسطة مدير النظام.">
                    🔒 الإيصال المحدد تاريخي — للقراءة فقط
                  </span>
                )}
              </div>
            ) : (
              <div className="mt-1 text-sm text-slate-500">لا توجد طلبية محددة</div>
            )}
          </div>
        </div>
        <TicketsTable
          data={selectedDetails?.tickets ?? []}
          selectedTicketId={selectedTicketId}
          onRowSelect={setSelectedTicketId}
          onRowContextMenu={handleTicketContextMenu}
          canModifySelectedTickets={canModifySelectedTickets}
          canMutateTicket={(ticket) => auth.isAdmin || !serverToday || ticket.ticketDate >= serverToday}
          hasPermission={(perm) => auth.has(perm as any)}
          onEditTicket={(ticket) => {
            setError(null);
            setEditingTicket(ticket);
            ticketForm.reset({
              ticketDate: ticket.ticketDate,
              departureTime: ticket.departureTime,
              vehicleId: ticket.vehicleId,
              vehicleOwnership: (ticket.vehicleOwnership || "owned") as "owned" | "rented",
              driverId: ticket.driverId,
              deliveredQuantityM3: ticket.deliveredQuantityM3
            });
          }}
          onPreviewTicket={(id) => previewMutation.mutate(id)}
          onPrintTicket={(id) => printMutation.mutate(id)}
          printPending={printMutation.isPending}
          loading={details.isFetching}
        />
      </section>

      <Modal title="إضافة إيصال" open={ticketModalOpen} onClose={() => setTicketModalOpen(false)}>
        <form className="grid grid-cols-1 gap-4 sm:grid-cols-2" onSubmit={ticketForm.handleSubmit((values) => createTicket.mutate(values))}>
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
          {error && <div className="col-span-full rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</div>}
          <div className="col-span-full mt-2 flex flex-col gap-2 border-t border-slate-200 pt-4 sm:flex-row sm:justify-end">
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
        <iframe
          title="preview"
          className="h-[70vh] w-full rounded-md border border-line bg-white"
          srcDoc={
            preview
              ? applyPageSetup(
                  preview.html,
                  {
                    paperSize: preview.paperSize,
                    orientation: preview.orientation,
                    marginMm: preview.marginMm
                  },
                  "screen"
                )
              : ""
          }
        />
      </Modal>

      <OrderFormModal
        open={orderModalOpen && !quickAddCustomerOpen && !noProjectWarningOpen && !quickAddProjectOpen}
        editing={editingOrder}
        bootstrap={bootstrap.data}
        orderForm={orderForm}
        error={error}
        pending={saveOrder.isPending}
        onClose={() => setOrderModalOpen(false)}
        onSubmit={(values) => saveOrder.mutate(values)}
        onQuickAddCustomer={(name) => {
          createCustomer.reset();
          setQuickAddCustomerName(name);
          setQuickAddCustomerOpen(true);
        }}
        onQuickAddProject={(name) => {
          createProject.reset();
          setQuickAddProjectName(name);
          setQuickAddProjectOpen(true);
        }}
      />

      <QuickAddCustomerModal
        open={quickAddCustomerOpen}
        name={quickAddCustomerName}
        pending={createCustomer.isPending}
        error={createCustomer.error instanceof Error ? createCustomer.error.message : null}
        onClose={() => {
          createCustomer.reset();
          setQuickAddCustomerOpen(false);
        }}
        onSubmit={(values) => createCustomer.mutate(values)}
      />

      <CustomerDeliveriesReportModal
        open={statementModalOpen}
        customerId={statementCustomerId}
        customerName={statementCustomerName}
        orders={statementOrders}
        loading={statementLoading}
        onClose={() => setStatementModalOpen(false)}
        companySettings={bootstrap.data?.settings}
        authToken={auth.token ?? undefined}
      />

      <NoProjectWarningModal
        open={noProjectWarningOpen}
        onClose={() => setNoProjectWarningOpen(false)}
        onAddProject={() => {
          setNoProjectWarningOpen(false);
          setQuickAddProjectName("");
          setQuickAddProjectOpen(true);
        }}
      />

      <QuickAddProjectModal
        open={quickAddProjectOpen}
        customerId={orderForm.getValues("customerId")}
        name={quickAddProjectName}
        pending={createProject.isPending}
        error={createProject.error instanceof Error ? createProject.error.message : null}
        onClose={() => {
          createProject.reset();
          setQuickAddProjectOpen(false);
        }}
        onSubmit={(values) => createProject.mutate(values)}
      />

      <DeleteSafetyDialog
        open={Boolean(deleteDialog)}
        dialogState={deleteDialog}
        reason={deleteReason}
        onReasonChange={setDeleteReason}
        onClose={() => {
          setDeleteReason("");
          setDeleteDialog(null);
        }}
        onConfirmDelete={() => {
          if (!deleteDialog) return;
          if (deleteDialog.type === "order") {
            deleteOrderMutation.mutate({ id: deleteDialog.id, reason: deleteReason });
          } else {
            deleteTicketMutation.mutate({ id: deleteDialog.id, reason: deleteReason });
          }
        }}
        deletePending={deleteOrderMutation.isPending || deleteTicketMutation.isPending}
      />

      {contextMenu && (
        contextMenu.type === "order" ? (
          <OrderContextMenu
            x={contextMenu.x}
            y={contextMenu.y}
            orderData={contextMenu.data}
            onClose={() => setContextMenu(null)}
            onEdit={() => {
              setContextMenu(null);
              void triggerEditOrder(contextMenu.id);
            }}
            onShowStatement={() => {
              const orderRow = contextMenu.data as OrderListRow;
              setContextMenu(null);
              void openCustomerDeliveriesReport(orderRow.customerId || "", orderRow.customerName);
            }}
            onDelete={() => {
              setContextMenu(null);
              void triggerDeleteOrder(contextMenu.data);
            }}
            canEdit={auth.isAdmin || !serverToday || contextMenu.data.orderDate >= serverToday}
            canDelete={auth.isAdmin || Boolean(serverToday && contextMenu.data.orderDate === serverToday)}
          />
        ) : (
          <TicketContextMenu
            x={contextMenu.x}
            y={contextMenu.y}
            ticketData={contextMenu.data}
            onClose={() => setContextMenu(null)}
            onDelete={() => {
              setContextMenu(null);
              void triggerDeleteTicket(contextMenu.data);
            }}
            canDelete={auth.isAdmin || Boolean(serverToday && contextMenu.data.ticketDate === serverToday)}
          />
        )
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
  pending,
  error,
  onClose,
  onSubmit
}: {
  open: boolean;
  name: string;
  pending: boolean;
  error: string | null;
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
          <Input {...form.register("name")} required autoFocus />
        </Field>
        <Field label="الهاتف">
          <Input {...form.register("phone")} />
        </Field>
        <Field label="العنوان">
          <Input {...form.register("address")} />
        </Field>
        <Field label="الرقم الضريبي">
          <Input {...form.register("taxNumber")} />
        </Field>
        {error && <ErrorBanner message={error} />}
        <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
          <Button type="button" variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button type="submit" loading={pending}>حفظ الزبون</Button>
        </div>
      </form>
    </Modal>
  );
}

function OrderFormModal({
  open,
  editing,
  bootstrap,
  orderForm,
  error,
  pending,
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
  pending: boolean;
  onClose(): void;
  onSubmit(values: any): void;
  onQuickAddCustomer(name: string): void;
  onQuickAddProject(name: string): void;
}): JSX.Element {
  const auth = useAuth();
  const selectedCustomerId = orderForm.watch("customerId");

  const filteredProjects = useMemo(() => {
    if (!bootstrap?.projects) return [];
    if (!selectedCustomerId) return [];
    return bootstrap.projects.filter((p: any) => p.customerId === selectedCustomerId);
  }, [bootstrap?.projects, selectedCustomerId]);
  const selectedCustomerName = bootstrap?.customers?.find((customer: any) => customer.id === selectedCustomerId)?.name ?? editing?.customerName ?? "";
  const selectedProjectId = orderForm.watch("projectId");
  const selectedProjectName = bootstrap?.projects?.find((project: any) => project.id === selectedProjectId)?.name ?? editing?.projectName ?? "";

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
        className="grid grid-cols-1 gap-x-4 gap-y-4 pb-16 md:grid-cols-2 xl:grid-cols-3"
        onSubmit={orderForm.handleSubmit(onSubmit, onInvalid)}
      >
        {Object.keys(errors).length > 0 && (
          <div className="col-span-full flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700" role="alert">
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
            displayValue={selectedCustomerName}
            onChange={(id) => {
              orderForm.setValue("customerId", id, { shouldValidate: true });
              orderForm.setValue("projectId", "", { shouldValidate: true });
              orderForm.clearErrors("customerId");
            }}
            allowCreate={auth.has("orders.create")}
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
            value={selectedProjectId}
            displayValue={selectedProjectName}
            customerId={selectedCustomerId}
            onChange={(id) => {
              orderForm.setValue("projectId", id, { shouldValidate: true });
              orderForm.clearErrors("projectId");
            }}
            allowCreate={auth.has("orders.create")}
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
          <Select
            className={cn(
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
          </Select>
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

        {error && <div className="col-span-full rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{translateErrorMessage(error)}</div>}

        <div className="sticky bottom-0 z-10 -mx-6 -mb-6 mt-4 flex shrink-0 justify-end gap-2 border-t border-slate-200 bg-white/95 p-4 backdrop-blur-sm col-span-full">
          <Button type="button" variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button type="submit" loading={pending || orderForm.formState.isSubmitting}>حفظ الطلبية</Button>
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
    <Modal title="إضافة مشروع للزبون" open={open} onClose={onClose}>
      <div className="space-y-5 text-center">
        <div className="rounded-2xl border border-blue-100 bg-blue-50 p-5">
          <div className="text-base font-black text-blue-950">تم حفظ الزبون بنجاح</div>
          <p className="mt-1 text-sm font-semibold leading-6 text-blue-800">تحتاج الطلبية إلى مشروع مرتبط بهذا الزبون. يمكنك إضافته الآن دون فقدان بيانات الطلبية.</p>
        </div>
        <div className="flex justify-center gap-3 border-t border-slate-200 pt-4">
          <Button variant="secondary" onClick={onClose}>
            العودة للطلبية
          </Button>
          <Button onClick={onAddProject}>إضافة المشروع الآن</Button>
        </div>
      </div>
    </Modal>
  );
}

function QuickAddProjectModal({
  open,
  customerId,
  name,
  pending,
  error,
  onClose,
  onSubmit
}: {
  open: boolean;
  customerId: string;
  name: string;
  pending: boolean;
  error: string | null;
  onClose(): void;
  onSubmit(values: any): void;
}): JSX.Element {
  const { register, handleSubmit, reset, formState } = useForm({
    defaultValues: {
      customerId,
      name,
      area: "",
      address: ""
    }
  });

  useEffect(() => {
    if (open) {
      reset({ customerId, name, area: "", address: "" });
    }
  }, [open, customerId, name, reset]);

  return (
    <Modal title="إضافة مشروع سريع" open={open} onClose={onClose}>
      <form className="space-y-3" onSubmit={handleSubmit(onSubmit)}>
        <input type="hidden" {...register("customerId")} />
        <Field label="اسم المشروع">
          <Input {...register("name")} required autoFocus placeholder="مثال: مشروع الأبراج" />
        </Field>
        <Field label="المنطقة">
          <Input {...register("area")} />
        </Field>
        <Field label="العنوان">
          <Input {...register("address")} />
        </Field>
        {error && <ErrorBanner message={error} />}
        <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
          <Button type="button" variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button type="submit" loading={pending || formState.isSubmitting}>حفظ المشروع</Button>
        </div>
      </form>
    </Modal>
  );
}
