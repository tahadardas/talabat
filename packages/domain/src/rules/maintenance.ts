import type {
  DeliveryTicketForRules,
  LeasedOutTicketForRules,
  OilChangeRecordForRules,
  OilChangeReportRow,
  OilChangeThresholds,
  VehicleForOilReport
} from "../types/core";
import type { OilChangeHealthStatus } from "../types/enums";

export function classifyOilChangeStatus(distanceKm: number, thresholds: OilChangeThresholds): OilChangeHealthStatus {
  if (distanceKm > thresholds.dueKm) {
    return "OVERDUE";
  }
  if (distanceKm === thresholds.dueKm) {
    return "DUE";
  }
  if (distanceKm >= thresholds.warningKm) {
    return "NEAR";
  }
  return "GOOD";
}

export function buildOilChangeReport(
  vehicles: readonly VehicleForOilReport[],
  oilChanges: readonly OilChangeRecordForRules[],
  tickets: readonly DeliveryTicketForRules[],
  leasedOutTickets: readonly LeasedOutTicketForRules[],
  thresholds: OilChangeThresholds
): OilChangeReportRow[] {
  return vehicles.map((vehicle) => {
    const latestOilChange = oilChanges
      .filter((change) => change.vehicleId === vehicle.id)
      .sort((a, b) => b.changedAt.localeCompare(a.changedAt))[0];

    let distanceSinceLastOilChangeKm = 0;

    if (vehicle.type === "PUMP") {
      const deliveryQty = tickets
        .filter((ticket) => {
          const afterLatestChange = latestOilChange ? ticket.ticketDate > latestOilChange.changedAt : true;
          if (ticket.status !== "ACTIVE" || !afterLatestChange) return false;
          if (ticket.vehicleId === vehicle.id) return true;
          if (vehicle.pumpTypeId && ticket.pumpTypeId === vehicle.pumpTypeId && ticket.pumpOwnership === "owned") {
            return true;
          }
          return false;
        })
        .reduce((sum, ticket) => sum + ticket.deliveredQuantityM3, 0);

      const leasedQty = leasedOutTickets
        .filter((ticket) => {
          const afterLatestChange = latestOilChange ? ticket.ticketDate > latestOilChange.changedAt : true;
          return ticket.vehicleId === vehicle.id && afterLatestChange;
        })
        .reduce((sum, ticket) => sum + ticket.deliveredQuantityM3, 0);

      distanceSinceLastOilChangeKm = deliveryQty + leasedQty;
    } else {
      distanceSinceLastOilChangeKm = tickets
        .filter((ticket) => {
          const afterLatestChange = latestOilChange ? ticket.ticketDate > latestOilChange.changedAt : true;
          return ticket.vehicleId === vehicle.id && ticket.status === "ACTIVE" && afterLatestChange;
        })
        .reduce((sum, ticket) => sum + ticket.ticketDistanceSnapshotKm, 0);
    }

    return {
      vehicleId: vehicle.id,
      vehicleNo: vehicle.vehicleNo,
      plateNo: vehicle.plateNo,
      vehicleType: vehicle.type,
      lastOilChangeAt: latestOilChange?.changedAt ?? null,
      distanceSinceLastOilChangeKm,
      status: classifyOilChangeStatus(distanceSinceLastOilChangeKm, thresholds)
    };
  });
}
