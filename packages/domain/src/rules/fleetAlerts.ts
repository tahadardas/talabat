import type { FleetAlert, FleetAlertKind, FleetAlertSeverity } from "../types/fleetAssets";

export interface FleetAlertCandidate {
  recordType: "MAINTENANCE" | "PART";
  recordId: string;
  vehicleId: string;
  vehicleNo: string;
  plateNo: string;
  vehicleType: string;
  title: string;
  dueDate: string | null;
  dueOdometerKm: number | null;
  latestOdometerKm: number | null;
}

export interface FleetAlertFilters {
  withinDays: number;
  withinKm: number;
}

const severityOrder: Record<FleetAlertSeverity, number> = { CRITICAL: 0, WARNING: 1, INFO: 2 };

export function buildFleetAlerts(
  candidates: readonly FleetAlertCandidate[],
  filters: FleetAlertFilters,
  today: string
): FleetAlert[] {
  const alerts: FleetAlert[] = [];

  candidates.forEach((candidate) => {
    const daysRemaining = candidate.dueDate ? daysBetween(today, candidate.dueDate) : null;
    const kmRemaining =
      candidate.dueOdometerKm !== null && candidate.latestOdometerKm !== null
        ? candidate.dueOdometerKm - candidate.latestOdometerKm
        : null;

    const overdueDate = daysRemaining !== null && daysRemaining < 0;
    const dueDateSoon = daysRemaining !== null && daysRemaining <= filters.withinDays;
    const overdueKm = kmRemaining !== null && kmRemaining < 0;
    const dueKmSoon = kmRemaining !== null && kmRemaining <= filters.withinKm;

    if (!overdueDate && !dueDateSoon && !overdueKm && !dueKmSoon) {
      return;
    }

    const kind: FleetAlertKind = overdueDate || overdueKm
      ? candidate.recordType === "PART"
        ? "WARRANTY_EXPIRING"
        : "MAINTENANCE_OVERDUE"
      : dueKmSoon && candidate.dueOdometerKm !== null
        ? "MAINTENANCE_DUE_ODOMETER"
        : candidate.recordType === "PART"
          ? "WARRANTY_EXPIRING"
          : "MAINTENANCE_DUE_DATE";

    const severity: FleetAlertSeverity = overdueDate || overdueKm
      ? candidate.recordType === "PART"
        ? "INFO"
        : "CRITICAL"
      : (daysRemaining !== null && daysRemaining <= 7) || (kmRemaining !== null && kmRemaining <= 200)
        ? "WARNING"
        : "INFO";

    alerts.push({
      id: `${candidate.recordType}:${candidate.recordId}`,
      kind,
      severity,
      vehicleId: candidate.vehicleId,
      vehicleNo: candidate.vehicleNo,
      plateNo: candidate.plateNo,
      vehicleType: candidate.vehicleType,
      recordType: candidate.recordType,
      recordId: candidate.recordId,
      title: candidate.title,
      dueDate: candidate.dueDate,
      dueOdometerKm: candidate.dueOdometerKm,
      latestOdometerKm: candidate.latestOdometerKm,
      daysRemaining,
      kmRemaining
    });
  });

  return alerts.sort((left, right) => {
    const bySeverity = severityOrder[left.severity] - severityOrder[right.severity];
    if (bySeverity !== 0) {
      return bySeverity;
    }
    return (left.dueDate ?? "9999-12-31").localeCompare(right.dueDate ?? "9999-12-31");
  });
}

export function daysBetween(fromDate: string, toDate: string): number {
  return Math.round((Date.parse(`${toDate}T00:00:00Z`) - Date.parse(`${fromDate}T00:00:00Z`)) / 86_400_000);
}
