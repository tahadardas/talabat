import { useMemo } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { Edit, Printer } from "lucide-react";
import { DataTable } from "../../components/DataTable";
import { Button } from "../../components/ui";
import { StatusBadge } from "../../components/StatusBadge";
import { ticketStatusStyles, printStatusStyles, type TicketStatus, type PrintStatus } from "../../lib/statusStyles";
import { formatNumber, translateOwnership } from "./utils";
import type { DeliveryTicket } from "../../lib/types";

export interface TicketsTableProps {
  data: DeliveryTicket[];
  selectedTicketId: string | null;
  onRowSelect(id: string): void;
  onRowContextMenu(ticket: DeliveryTicket, event: React.MouseEvent): void;
  canModifySelectedTickets: boolean;
  canMutateTicket(ticket: DeliveryTicket): boolean;
  hasPermission(perm: string): boolean;
  onEditTicket(ticket: DeliveryTicket): void;
  onPreviewTicket(ticketId: string): void;
  onPrintTicket(ticketId: string): void;
  printPending: boolean;
  loading?: boolean;
}

export function TicketsTable({
  data,
  selectedTicketId,
  onRowSelect,
  onRowContextMenu,
  canModifySelectedTickets,
  canMutateTicket,
  hasPermission,
  onEditTicket,
  onPreviewTicket,
  onPrintTicket,
  printPending,
  loading
}: TicketsTableProps): JSX.Element {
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
      {
        header: "رقم",
        cell: ({ row }) => (
          <span title={`رقم الإيصال الأساسي: ${row.original.ticketNo}`}>{row.index + 1}</span>
        )
      },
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
          const tickets = data ?? [];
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
        cell: ({ row }) => {
          const status = row.original.status as TicketStatus;
          const style = ticketStatusStyles[status] || ticketStatusStyles.ACTIVE;
          return <StatusBadge style={style} />;
        }
      },
      {
        header: "الطباعة",
        cell: ({ row }) => {
          const status = row.original.printStatus as PrintStatus;
          const style = printStatusStyles[status] || printStatusStyles.NOT_PRINTED;
          return <StatusBadge style={style} />;
        }
      },
      {
        id: "actions",
        header: "",
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            {row.original.status === "ACTIVE" && canModifySelectedTickets && canMutateTicket(row.original) && hasPermission("tickets.edit") && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => onEditTicket(row.original)}
              >
                <Edit size={14} />
                تعديل
              </Button>
            )}
            <Button type="button" variant="secondary" onClick={() => onPreviewTicket(row.original.id)}>
              معاينة
            </Button>
            {(row.original.printCount === 0 ? hasPermission("tickets.print") : hasPermission("tickets.reprint")) && (
              <Button
                type="button"
                loading={printPending && selectedTicketId === row.original.id}
                onClick={() => onPrintTicket(row.original.id)}
              >
                <Printer size={15} />
                طباعة
              </Button>
            )}
          </div>
        )
      }
    ],
    [data, canModifySelectedTickets, canMutateTicket, hasPermission, onEditTicket, onPreviewTicket, onPrintTicket, printPending, selectedTicketId]
  );

  return (
    <DataTable
      data={data}
      columns={ticketColumns}
      onRowClick={(row) => onRowSelect(row.id)}
      onRowContextMenu={onRowContextMenu}
      getRowId={(row) => row.id}
      getRowClassName={getTicketRowClassName}
      loading={loading}
    />
  );
}
