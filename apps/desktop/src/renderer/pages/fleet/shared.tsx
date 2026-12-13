import { useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Paperclip, Trash2 } from "lucide-react";
import { Button } from "../../components/ui";
import { useToast } from "../../components/ToastProvider";
import { invokeApi } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import type { FleetAttachmentMeta } from "./types";

const MAX_ATTACHMENT_BYTES = 1_572_864;

export function AttachmentManager({
  vehicleId,
  entityType,
  entityId,
  canManage
}: {
  vehicleId: string;
  entityType: "MAINTENANCE" | "PART";
  entityId: string;
  canManage: boolean;
}): JSX.Element {
  const auth = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);

  const attachments = useQuery({
    queryKey: ["fleet-attachments", entityType, entityId],
    queryFn: () => invokeApi<FleetAttachmentMeta[]>("fleet.attachments", auth.token ?? undefined, { entityType, entityId }),
    enabled: Boolean(entityId) && auth.has("fleet.assets.view")
  });

  const upload = useMutation({
    mutationFn: async (file: File) => {
      const dataBase64 = await readFileBase64(file);
      return invokeApi("fleet.attachments.add", auth.token ?? undefined, {
        vehicleId,
        entityType,
        entityId,
        fileName: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
        dataBase64
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["fleet-attachments", entityType, entityId] });
      toast.showToast("تم رفع المرفق بنجاح.");
    },
    onError: (error: Error) => toast.showToast(error.message || "تعذر رفع المرفق.", "error")
  });

  const remove = useMutation({
    mutationFn: (attachmentId: string) => invokeApi("fleet.attachments.delete", auth.token ?? undefined, { attachmentId }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["fleet-attachments", entityType, entityId] });
      toast.showToast("تم حذف المرفق.");
    },
    onError: (error: Error) => toast.showToast(error.message || "تعذر حذف المرفق.", "error")
  });

  const download = useMutation({
    mutationFn: (attachmentId: string) => invokeApi<{ fileName: string; mimeType: string; dataBase64: string }>(
      "fleet.attachments.get",
      auth.token ?? undefined,
      { attachmentId }
    ),
    onSuccess: (file) => {
      const anchor = document.createElement("a");
      anchor.href = `data:${file.mimeType};base64,${file.dataBase64}`;
      anchor.download = file.fileName;
      anchor.click();
    },
    onError: (error: Error) => toast.showToast(error.message || "تعذر تنزيل المرفق.", "error")
  });

  const rows = attachments.data ?? [];

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-black text-slate-700">
          <Paperclip size={15} /> مرفقات الفاتورة ({rows.length})
        </div>
        {canManage && (
          <>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,application/pdf"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) return;
                if (file.size > MAX_ATTACHMENT_BYTES) {
                  toast.showToast("حجم المرفق يتجاوز 1.5 ميغابايت.", "warning");
                  return;
                }
                upload.mutate(file);
              }}
            />
            <Button type="button" variant="secondary" className="min-h-8 px-3 text-xs" loading={upload.isPending} onClick={() => fileRef.current?.click()}>
              <Paperclip size={13} /> رفع مرفق
            </Button>
          </>
        )}
      </div>
      {rows.length === 0 ? (
        <p className="text-xs font-semibold text-slate-500">لا توجد مرفقات. يمكن رفع صورة فاتورة أو PDF بحجم أقصى 1.5 ميغابايت.</p>
      ) : (
        <ul className="space-y-1.5">
          {rows.map((row) => (
            <li key={row.id} className="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 text-xs font-bold">
              <span className="truncate" title={row.fileName}>
                {row.fileName} <span className="text-slate-400">({Math.max(1, Math.round(row.sizeBytes / 1024))} KB)</span>
              </span>
              <span className="flex shrink-0 gap-1">
                <Button type="button" variant="secondary" className="min-h-7 px-2 text-[11px]" onClick={() => download.mutate(row.id)}>
                  <Download size={12} /> تنزيل
                </Button>
                {canManage && (
                  <Button
                    type="button"
                    variant="danger"
                    className="min-h-7 px-2 text-[11px]"
                    onClick={() => {
                      if (window.confirm(`حذف المرفق ${row.fileName}؟`)) remove.mutate(row.id);
                    }}
                  >
                    <Trash2 size={12} />
                  </Button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function readFileBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      const commaIndex = result.indexOf(",");
      resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : result);
    };
    reader.onerror = () => reject(reader.error ?? new Error("تعذر قراءة الملف."));
    reader.readAsDataURL(file);
  });
}

export function buildListExportHtml({
  title,
  subtitle,
  columns,
  rows
}: {
  title: string;
  subtitle: string;
  columns: string[];
  rows: string[][];
}): string {
  const header = columns.map((column) => `<th>${escapeHtml(column)}</th>`).join("");
  const body = rows
    .map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`)
    .join("");
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>
    @page { size: A4 landscape; margin: 8mm; }
    body { font-family: Tahoma, Arial, sans-serif; color: #172033; margin: 0; font-size: 11px; }
    h1 { margin: 0 0 4px; font-size: 18px; }
    p { margin: 0 0 10px; color: #526071; font-size: 11px; font-weight: 700; }
    table { width: 100%; border-collapse: collapse; }
    th, td { border: 1px solid #b9c4d4; padding: 5px 6px; text-align: right; font-weight: 700; }
    th { background: #edf4ff; }
  </style></head><body><h1>${escapeHtml(title)}</h1><p>${escapeHtml(subtitle)}</p><table><thead><tr>${header}</tr></thead><tbody>${body || `<tr><td colspan="${columns.length}">لا توجد بيانات</td></tr>`}</tbody></table></body></html>`;
}

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[character] ?? character);
}
