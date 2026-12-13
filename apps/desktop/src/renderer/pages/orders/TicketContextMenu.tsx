import { Trash2 } from "lucide-react";
import type { DeliveryTicket } from "../../lib/types";

export interface TicketContextMenuProps {
  x: number;
  y: number;
  ticketData: DeliveryTicket;
  onClose(): void;
  onDelete(): void;
  canDelete: boolean;
}

export function TicketContextMenu({
  x,
  y,
  ticketData,
  onClose,
  onDelete,
  canDelete
}: TicketContextMenuProps): JSX.Element {
  return (
    <div
      style={{
        position: "fixed",
        left: `${x}px`,
        top: `${y}px`,
        zIndex: 9999
      }}
      className="min-w-[160px] rounded-lg border border-slate-200 bg-white/90 p-1.5 shadow-xl backdrop-blur-md transition-all duration-150 scale-100 origin-top-left animate-in fade-in zoom-in-95 text-right font-medium text-slate-700"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      <button
        type="button"
        className="flex w-full items-center justify-end gap-2 rounded px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors"
        onClick={onDelete}
        disabled={!canDelete}
        title={!canDelete ? "يمكن للمستخدم حذف إيصالات اليوم فقط." : undefined}
      >
        <span>حذف الإيصال</span>
        <Trash2 size={14} className="text-red-500" />
      </button>
    </div>
  );
}
