import { requirePermission } from "./permissions";
import type { DeliveryTicketForRules } from "../types/core";
import type { PermissionCode } from "../types/permissions";

export function markTicketPrinted(
  ticket: DeliveryTicketForRules,
  userPermissions: readonly PermissionCode[]
): Pick<DeliveryTicketForRules, "printCount" | "printStatus"> {
  if (ticket.printCount > 0) {
    requirePermission(userPermissions, "tickets.reprint");
  } else {
    requirePermission(userPermissions, "tickets.print");
  }

  const printCount = ticket.printCount + 1;
  return {
    printCount,
    printStatus: printCount === 1 ? "PRINTED" : "REPRINTED"
  };
}
