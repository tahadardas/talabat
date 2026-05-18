import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef
} from "@tanstack/react-table";

export function DataTable<T extends object>({
  data,
  columns,
  empty = "لا توجد بيانات",
  onRowClick,
  onRowDoubleClick,
  onRowContextMenu,
  getRowId,
  getRowClassName
}: {
  data: T[];
  columns: Array<ColumnDef<T>>;
  empty?: string;
  onRowClick?(row: T): void;
  onRowDoubleClick?(row: T): void;
  onRowContextMenu?(row: T, event: React.MouseEvent): void;
  getRowId?(row: T): string | undefined;
  getRowClassName?(row: T): string;
}): JSX.Element {
  const table = useReactTable({ data, columns, getCoreRowModel: getCoreRowModel() });

  return (
    <div className="overflow-hidden rounded-lg border border-line bg-white">
      <table className="w-full border-collapse text-sm">
        <thead className="bg-slate-100 text-slate-600">
          {table.getHeaderGroups().map((headerGroup) => (
            <tr key={headerGroup.id}>
              {headerGroup.headers.map((header) => (
                <th key={header.id} className="border-b border-line px-3 py-2 text-right font-bold">
                  {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody>
          {table.getRowModel().rows.length === 0 ? (
            <tr>
              <td className="px-3 py-8 text-center text-slate-500" colSpan={columns.length}>
                {empty}
              </td>
            </tr>
          ) : (
            table.getRowModel().rows.map((row) => {
              const rowDomId = getRowId?.(row.original);
              return (
                <tr
                  key={row.id}
                  data-row-id={rowDomId}
                  className={`border-b border-line last:border-0 hover:bg-slate-50 ${onRowClick || onRowDoubleClick ? "cursor-pointer" : ""} ${
                    getRowClassName?.(row.original) ?? ""
                  }`}
                  onClick={() => onRowClick?.(row.original)}
                  onDoubleClick={() => onRowDoubleClick?.(row.original)}
                  onContextMenu={(event) => onRowContextMenu?.(row.original, event)}
                >
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className="px-3 py-2 text-right text-ink">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
