import { useEffect, useState, type ReactNode } from "react";
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState
} from "@tanstack/react-table";
import { ArrowUpDown, ArrowUp, ArrowDown } from "lucide-react";
import { EmptyState } from "./EmptyState";

export function DataTable<T extends object>({
  data,
  columns,
  empty = "لا توجد بيانات",
  onRowClick,
  onRowDoubleClick,
  onRowContextMenu,
  getRowId,
  getRowClassName,
  loading,
  selectedRowId,
  getRowStatus,
  density = "comfortable",
  enableSorting = true,
  pageSize = 100,
  emptyTitle,
  emptyDescription,
  emptyAction,
  footer
}: {
  data: T[];
  columns: Array<ColumnDef<T>>;
  empty?: string;
  onRowClick?(row: T): void;
  onRowDoubleClick?(row: T): void;
  onRowContextMenu?(row: T, event: React.MouseEvent): void;
  getRowId?(row: T): string | undefined;
  getRowClassName?(row: T): string;
  loading?: boolean;
  selectedRowId?: string;
  getRowStatus?(row: T): string | undefined;
  density?: "compact" | "comfortable";
  enableSorting?: boolean;
  pageSize?: number;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
  footer?: ReactNode;
}): JSX.Element {
  const [sorting, setSorting] = useState<SortingState>([]);
  const [pageIndex, setPageIndex] = useState(0);

  const table = useReactTable({
    data,
    columns,
    state: {
      sorting
    },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel()
  });

  const rows = table.getRowModel().rows;
  const pageCount = Math.max(1, Math.ceil(rows.length / Math.max(pageSize, 1)));
  const currentPage = Math.min(pageIndex, pageCount - 1);
  const pageStart = currentPage * Math.max(pageSize, 1);
  const pageRows = rows.slice(pageStart, pageStart + Math.max(pageSize, 1));

  useEffect(() => {
    setPageIndex(0);
  }, [data.length, pageSize]);

  const paddingClass = density === "compact" ? "px-3 py-1.5 text-xs" : "px-4 py-3 text-sm";
  const headerPaddingClass = density === "compact" ? "px-3 py-2 text-xs" : "px-4 py-3.5 text-sm";

  return (
    <div className="flex w-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_10px_30px_-24px_rgba(15,23,42,0.45)]">
      <div className="overflow-x-auto overflow-y-auto max-h-[600px] w-full custom-scrollbar">
        <table className="w-full border-collapse text-right" aria-busy={loading || undefined}>
          <thead className="sticky top-0 z-20 border-b border-slate-200 bg-slate-50/95 text-slate-700 backdrop-blur-sm">
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  const canSort = header.column.getCanSort() && enableSorting;
                  const sortDirection = header.column.getIsSorted();
                  return (
                    <th
                      key={header.id}
                      scope="col"
                      aria-sort={sortDirection === "asc" ? "ascending" : sortDirection === "desc" ? "descending" : undefined}
                      className={`font-extrabold ${headerPaddingClass}`}
                    >
                      {canSort ? (
                      <button
                        type="button"
                        onClick={header.column.getToggleSortingHandler()}
                        className="flex min-h-8 w-full select-none items-center justify-start gap-1 rounded-lg text-right transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                        aria-label={`ترتيب حسب ${String(header.column.columnDef.header ?? "العمود")}`}
                      >
                        <span>
                          {header.isPlaceholder
                            ? null
                            : flexRender(header.column.columnDef.header, header.getContext())}
                        </span>
                          <span className="shrink-0 text-slate-400" aria-hidden="true">
                            {sortDirection === "asc" ? (
                              <ArrowUp size={14} className="text-primary font-bold" />
                            ) : sortDirection === "desc" ? (
                              <ArrowDown size={14} className="text-primary font-bold" />
                            ) : (
                              <ArrowUpDown size={13} className="opacity-50" />
                            )}
                          </span>
                      </button>
                      ) : (
                        <div className="flex min-h-8 items-center justify-start">
                          {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                        </div>
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <tr key={`skeleton-${i}`} className="animate-pulse">
                  {columns.map((_, colIdx) => (
                    <td key={`skeleton-cell-${colIdx}`} className={paddingClass}>
                      <div className="h-4 bg-slate-100 rounded w-3/4 inline-block"></div>
                    </td>
                  ))}
                </tr>
              ))
            ) : rows.length === 0 ? (
              <tr>
                <td className="px-4 py-12" colSpan={columns.length}>
                  <div className="flex justify-center w-full">
                    <EmptyState
                      title={emptyTitle || empty}
                      description={emptyDescription}
                      action={emptyAction}
                    />
                  </div>
                </td>
              </tr>
            ) : (
              pageRows.map((row) => {
                const rowDomId = getRowId?.(row.original);
                const isSelected = selectedRowId && rowDomId === selectedRowId;
                const status = getRowStatus?.(row.original);
                const statusClass = status ? `row-status-${status.toLowerCase()}` : "";
                const selectedClass = isSelected ? "row-selected row-active-selection" : "";
                const customClass = getRowClassName?.(row.original) ?? "";

                return (
                  <tr
                    key={row.id}
                    data-row-id={rowDomId}
                    tabIndex={onRowClick || onRowDoubleClick ? 0 : undefined}
                    aria-selected={isSelected || undefined}
                    className={`border-b border-slate-100 transition-colors hover:bg-blue-50/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${
                      onRowClick || onRowDoubleClick ? "cursor-pointer" : ""
                    } ${statusClass} ${selectedClass} ${customClass}`}
                    onClick={() => onRowClick?.(row.original)}
                    onDoubleClick={() => onRowDoubleClick?.(row.original)}
                    onContextMenu={(event) => onRowContextMenu?.(row.original, event)}
                    onKeyDown={(event) => {
                      if ((event.key === "Enter" || event.key === " ") && onRowClick) {
                        event.preventDefault();
                        onRowClick(row.original);
                      }
                    }}
                  >
                    {row.getVisibleCells().map((cell) => {
                      const value = cell.column.accessorFn ? cell.getValue() : undefined;
                      const isDate = typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value);
                      const isActions = cell.column.id === "actions";
                      return (
                        <td
                          key={cell.id}
                          className={`${paddingClass} text-slate-800 ${isDate ? "whitespace-nowrap" : ""} ${isActions ? "sticky left-0 z-10 bg-white" : ""}`}
                        >
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      {rows.length > pageSize ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-600">
          <span>
            عرض {pageStart + 1}–{Math.min(pageStart + pageSize, rows.length)} من {rows.length}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPageIndex(currentPage - 1)}
              disabled={currentPage === 0}
              className="min-h-8 rounded-lg border border-slate-200 bg-white px-3 py-1 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-40"
            >
              السابق
            </button>
            <span>
              صفحة {currentPage + 1} من {pageCount}
            </span>
            <button
              type="button"
              onClick={() => setPageIndex(currentPage + 1)}
              disabled={currentPage >= pageCount - 1}
              className="min-h-8 rounded-lg border border-slate-200 bg-white px-3 py-1 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-40"
            >
              التالي
            </button>
          </div>
        </div>
      ) : null}
      {footer && <div className="border-t border-slate-200 bg-slate-50 p-3">{footer}</div>}
    </div>
  );
}
