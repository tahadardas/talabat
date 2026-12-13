import { FilePlus2, Printer, RefreshCw, RotateCcw, Send, Truck, Edit } from "lucide-react";
import { Button } from "../../components/ui";
import type { OrderDetails, DeliveryTicket } from "../../lib/types";

export interface OrdersActionsBarProps {
  hasPermission(perm: string): boolean;
  selectedDetails: OrderDetails | null;
  selectedTicket: DeliveryTicket | null;
  postableOrderCount: number;
  canModifySelectedTickets: boolean;
  canEditSelected: boolean;
  canPrintSelectedTicket: boolean;
  canEditSelectedTicket: boolean;
  canMutateSelectedOrder: boolean;
  printPending: boolean;
  postPending: boolean;
  postAllPending: boolean;
  onOpenCreateOrder(): void;
  onOpenCreateTicket(): void;
  onEditOrder(): void;
  onPostOrder(): void;
  onPostAllOrders(): void;
  onUnpostOrder(): void;
  onEditTicket(): void;
  onPreviewTicket(): void;
  onPrintTicket(): void;
}

export function OrdersActionsBar({
  hasPermission,
  selectedDetails,
  selectedTicket,
  postableOrderCount,
  canModifySelectedTickets,
  canEditSelected,
  canPrintSelectedTicket,
  canEditSelectedTicket,
  canMutateSelectedOrder,
  printPending,
  postPending,
  postAllPending,
  onOpenCreateOrder,
  onOpenCreateTicket,
  onEditOrder,
  onPostOrder,
  onPostAllOrders,
  onUnpostOrder,
  onEditTicket,
  onPreviewTicket,
  onPrintTicket
}: OrdersActionsBarProps): JSX.Element {
  return (
    <section className="section-panel flex flex-wrap items-center gap-2 p-3" aria-label="إجراءات الطلبية والإيصال">
      {hasPermission("orders.create") && (
        <Button type="button" onClick={onOpenCreateOrder}>
          <FilePlus2 size={16} />
          إضافة طلبية
        </Button>
      )}
      {hasPermission("tickets.create") && canEditSelected && (
        <Button type="button" onClick={onOpenCreateTicket}>
          <Truck size={16} />
          إضافة إيصال
        </Button>
      )}
      {hasPermission("orders.edit") && canEditSelected && selectedDetails && (
        <Button
          type="button"
          variant="secondary"
          onClick={onEditOrder}
        >
          تعديل الطلبية
        </Button>
      )}
      {hasPermission("orders.post") && canMutateSelectedOrder && selectedDetails && selectedDetails.order.postingStatus !== "POSTED" && (
        <Button type="button" loading={postPending} onClick={onPostOrder}>
          <Send size={16} />
          ترحيل
        </Button>
      )}
      {hasPermission("orders.post") && postableOrderCount > 0 && (
        <Button
          type="button"
          variant="secondary"
          loading={postAllPending}
          onClick={onPostAllOrders}
        >
          <Send size={16} />
          ترحيل كل الطلبيات
        </Button>
      )}
      {hasPermission("orders.unpost") && canMutateSelectedOrder && selectedDetails?.order.postingStatus === "POSTED" && (
        <Button type="button" variant="danger" onClick={onUnpostOrder}>
          <RotateCcw size={16} />
          إلغاء ترحيل
        </Button>
      )}
      {hasPermission("tickets.edit") && canEditSelectedTicket && selectedTicket && (
        <Button
          type="button"
          variant="secondary"
          onClick={onEditTicket}
        >
          <Edit size={16} />
          تعديل الإيصال
        </Button>
      )}
      <Button
        type="button"
        variant="secondary"
        disabled={!selectedTicket}
        onClick={onPreviewTicket}
      >
        معاينة الإيصال
      </Button>
      <Button
        type="button"
        disabled={!canPrintSelectedTicket}
        loading={printPending}
        onClick={onPrintTicket}
      >
        <Printer size={16} />
        طباعة
      </Button>
    </section>
  );
}
