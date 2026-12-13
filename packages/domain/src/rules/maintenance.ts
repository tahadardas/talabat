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
  const latestOilChangeByVehicle = new Map<string, OilChangeRecordForRules>();
  for (const change of oilChanges) {
    const current = latestOilChangeByVehicle.get(change.vehicleId);
    if (!current || change.changedAt.localeCompare(current.changedAt) > 0) {
      latestOilChangeByVehicle.set(change.vehicleId, change);
    }
  }

  const activeTicketsByVehicle = new Map<string, DeliveryTicketForRules[]>();
  const activePumpTicketsByType = new Map<string, DeliveryTicketForRules[]>();
  for (const ticket of tickets) {
    if (ticket.status !== "ACTIVE") {
      continue;
    }
    const vehicleBucket = activeTicketsByVehicle.get(ticket.vehicleId);
    if (vehicleBucket) {
      vehicleBucket.push(ticket);
    } else {
      activeTicketsByVehicle.set(ticket.vehicleId, [ticket]);
    }
    if (ticket.pumpOwnership === "owned" && ticket.pumpTypeId) {
      const pumpBucket = activePumpTicketsByType.get(ticket.pumpTypeId);
      if (pumpBucket) {
        pumpBucket.push(ticket);
      } else {
        activePumpTicketsByType.set(ticket.pumpTypeId, [ticket]);
      }
    }
  }

  const leasedOutTicketsByVehicle = new Map<string, LeasedOutTicketForRules[]>();
  for (const ticket of leasedOutTickets) {
    const bucket = leasedOutTicketsByVehicle.get(ticket.vehicleId);
    if (bucket) {
      bucket.push(ticket);
    } else {
      leasedOutTicketsByVehicle.set(ticket.vehicleId, [ticket]);
    }
  }

  return vehicles.map((vehicle) => {
    const latestOilChange = latestOilChangeByVehicle.get(vehicle.id);
    const cutoff = latestOilChange?.changedAt;
    const isAfterLatestChange = (ticketDate: string): boolean => (cutoff ? ticketDate > cutoff : true);

    let distanceSinceLastOilChangeKm = 0;

    if (vehicle.type === "PUMP") {
      let deliveryQty = 0;
      for (const ticket of activeTicketsByVehicle.get(vehicle.id) ?? []) {
        if (isAfterLatestChange(ticket.ticketDate)) {
          deliveryQty += ticket.deliveredQuantityM3;
        }
      }
      if (vehicle.pumpTypeId) {
        for (const ticket of activePumpTicketsByType.get(vehicle.pumpTypeId) ?? []) {
          if (ticket.vehicleId !== vehicle.id && isAfterLatestChange(ticket.ticketDate)) {
            deliveryQty += ticket.deliveredQuantityM3;
          }
        }
      }

      let leasedQty = 0;
      for (const ticket of leasedOutTicketsByVehicle.get(vehicle.id) ?? []) {
        if (isAfterLatestChange(ticket.ticketDate)) {
          leasedQty += ticket.deliveredQuantityM3;
        }
      }

      distanceSinceLastOilChangeKm = deliveryQty + leasedQty;
    } else {
      for (const ticket of activeTicketsByVehicle.get(vehicle.id) ?? []) {
        if (isAfterLatestChange(ticket.ticketDate)) {
          distanceSinceLastOilChangeKm += ticket.ticketDistanceSnapshotKm;
        }
      }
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
