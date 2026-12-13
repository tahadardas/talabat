import { AppError } from "@ready-mix/shared";
import type { PermissionCode } from "../types/permissions";

export function hasPermission(userPermissions: readonly PermissionCode[], permission: PermissionCode): boolean {
  return userPermissions.includes(permission);
}

export function requirePermission(userPermissions: readonly PermissionCode[], permission: PermissionCode): void {
  if (!hasPermission(userPermissions, permission)) {
    throw new AppError("PERMISSION_DENIED", `ليس لديك الصلاحية المطلوبة لتنفيذ هذه العملية (${permission}).`, 403);
  }
}
