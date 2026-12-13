import { useMemo } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { DataTable } from "../../components/DataTable";
import { StatusBadge } from "../../components/StatusBadge";
import { orderStatusStyles, type OrderStatus } from "../../lib/statusStyles";
import type { OrderListRow } from "../../lib/types";

export interface OrdersTableProps {
  data: OrderListRow[];
  selectedOrderId: string | null;
  onRowSelect(id: string): void;
  onRowContextMenu(order: OrderListRow, event: React.MouseEvent): void;
  loading?: boolean;
}

export function OrdersTable({
  data,
  selectedOrderId,
  onRowSelect,
  onRowContextMenu,
  loading
}: OrdersTableProps): JSX.Element {
  const getOrderRowClassName = (row: OrderListRow) => {
    let className = "transition-all cursor-pointer ";
    className += row.postingStatus === "POSTED" ? "row-order-posted " : "row-order-unposted ";
    if (row.id === selectedOrderId) {
      className += "row-active-selection ";
    }
    return className;
  };

  const orderColumns = useMemo<Array<ColumnDef<OrderListRow>>>(
    () => [
      {
        header: "رقم",
        cell: ({ row }) => (
          <span title={`رقم الطلبية الأساسي: ${row.original.orderNo}`}>{row.index + 1}</span>
        )
      },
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
        cell: ({ row }) => {
          const status = row.original.postingStatus as OrderStatus;
          const style = orderStatusStyles[status] || orderStatusStyles.DRAFT;
          return <StatusBadge style={style} />;
        }
      }
    ],
    []
  );

  return (
    <DataTable
      data={data}
      columns={orderColumns}
      onRowClick={(row) => onRowSelect(row.id)}
      onRowContextMenu={onRowContextMenu}
      getRowId={(row) => row.id}
      getRowClassName={getOrderRowClassName}
      loading={loading}
    />
  );
}
