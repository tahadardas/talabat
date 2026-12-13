import { Edit3, FileText, Trash2 } from "lucide-react";
import type { OrderListRow } from "../../lib/types";

export interface OrderContextMenuProps {
  x: number;
  y: number;
  orderData: OrderListRow;
  onClose(): void;
  onEdit(): void;
  onShowStatement(): void;
  onDelete(): void;
  canEdit: boolean;
  canDelete: boolean;
}

export function OrderContextMenu({
  x,
  y,
  orderData,
  onClose,
  onEdit,
  onShowStatement,
  onDelete,
  canEdit,
  canDelete
}: OrderContextMenuProps): JSX.Element {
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
      <div className="flex flex-col gap-0.5">
        <button
          type="button"
          className="flex w-full items-center justify-end gap-2 rounded px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
          onClick={onEdit}
          disabled={!canEdit}
          title={!canEdit ? "البيانات التاريخية لا يمكن تعديلها إلا بواسطة مدير النظام." : undefined}
        >
          <span>تعديل الطلبية</span>
          <Edit3 size={14} className="text-slate-500" />
        </button>
        <button
          type="button"
          className="flex w-full items-center justify-end gap-2 rounded px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
          onClick={onShowStatement}
        >
          <span>تقرير توريدات الزبون</span>
          <FileText size={14} className="text-slate-500" />
        </button>
        <div className="my-1 border-t border-slate-100" />
        <button
          type="button"
          className="flex w-full items-center justify-end gap-2 rounded px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors"
          onClick={onDelete}
          disabled={!canDelete}
          title={!canDelete ? "يمكن للمستخدم حذف طلبيات اليوم فقط." : undefined}
        >
          <span>حذف الطلبية</span>
          <Trash2 size={14} className="text-red-500" />
        </button>
      </div>
    </div>
  );
}
