import { eq } from "drizzle-orm";
import type { PermissionCode } from "@ready-mix/domain";
import { permissions as permissionCodes, permissionDescriptions } from "@ready-mix/domain";
import type { AppDatabase } from "../database";
import {
  permissions,
  rolePermissions,
  roles,
  users,
  type Permission,
  type Role,
  type User
} from "../schema";
import { createId, timestamps, updatedAt } from "./helpers";

export interface UserWithRole extends User {
  roleName: string;
}

export interface CreateUserInput {
  username: string;
  passwordHash: string;
  displayName: string;
  roleId: string;
}

export class AuthRepository {
  public constructor(private readonly db: AppDatabase) {}

  public findUserByUsername(username: string): User | undefined {
    return this.db.select().from(users).where(eq(users.username, username)).get();
  }

  public findUserById(id: string): User | undefined {
    return this.db.select().from(users).where(eq(users.id, id)).get();
  }

  public getRole(roleId: string): Role | undefined {
    return this.db.select().from(roles).where(eq(roles.id, roleId)).get();
  }

  public listUsers(): UserWithRole[] {
    const rows = this.db
      .select({
        id: users.id,
        username: users.username,
        passwordHash: users.passwordHash,
        displayName: users.displayName,
        roleId: users.roleId,
        isActive: users.isActive,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
        roleName: roles.name
      })
      .from(users)
      .innerJoin(roles, eq(users.roleId, roles.id))
      .all();
    return rows;
  }

  public createUser(input: CreateUserInput): User {
    const row: User = {
      id: createId(),
      username: input.username,
      passwordHash: input.passwordHash,
      displayName: input.displayName,
      roleId: input.roleId,
      isActive: true,
      ...timestamps()
    };
    this.db.insert(users).values(row).run();
    return row;
  }

  public updateUserRole(userId: string, roleId: string): User {
    this.db.update(users).set({ roleId, updatedAt: updatedAt() }).where(eq(users.id, userId)).run();
    const row = this.findUserById(userId);
    if (!row) {
      throw new Error("User not found.");
    }
    return row;
  }

  public disableUser(userId: string): User {
    this.db.update(users).set({ isActive: false, updatedAt: updatedAt() }).where(eq(users.id, userId)).run();
    const row = this.findUserById(userId);
    if (!row) {
      throw new Error("User not found.");
    }
    return row;
  }

  public listRoles(): Role[] {
    return this.db.select().from(roles).all();
  }

  public listPermissions(): Permission[] {
    return this.db.select().from(permissions).all();
  }

  public listPermissionCodesForRole(roleId: string): PermissionCode[] {
    const rows = this.db
      .select({ code: permissions.code })
      .from(rolePermissions)
      .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
      .where(eq(rolePermissions.roleId, roleId))
      .all();

    return rows
      .map((row) => row.code)
      .filter((code): code is PermissionCode => permissionCodes.includes(code as PermissionCode));
  }

  public createRole(name: string, description: string): Role {
    const row: Role = {
      id: createId(),
      name,
      description,
      ...timestamps()
    };
    this.db.insert(roles).values(row).run();
    return row;
  }

  public setRolePermissions(roleId: string, codes: readonly PermissionCode[]): void {
    const permissionRows = this.db.select().from(permissions).all();
    const ids = permissionRows.filter((permission) => codes.includes(permission.code as PermissionCode));

    this.db.delete(rolePermissions).where(eq(rolePermissions.roleId, roleId)).run();
    if (ids.length > 0) {
      this.db
        .insert(rolePermissions)
        .values(ids.map((permission) => ({ roleId, permissionId: permission.id })))
        .run();
    }
  }

  public ensurePermissionCatalog(): void {
    const existing = new Set(this.db.select({ code: permissions.code }).from(permissions).all().map((row) => row.code));
    for (const code of permissionCodes) {
      if (existing.has(code)) {
        continue;
      }
      this.db
        .insert(permissions)
        .values({
          id: createId(),
          code,
          description: permissionDescriptions[code],
          createdAt: new Date().toISOString()
        })
        .run();
    }
  }
}
