import { count, eq } from "drizzle-orm";
import type { PermissionCode } from "@ready-mix/domain";
import { permissions as permissionCodes, permissionDescriptions } from "@ready-mix/domain";
import type { AppDatabase } from "../database";
import type { DatabaseContext } from "../database";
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

export interface SafeUserWithRole {
  id: string;
  username: string;
  displayName: string;
  roleId: string;
  roleName: string;
  isActive: boolean;
  mustChangePassword: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface UserWithRole extends User {
  roleName: string;
}

export interface CreateUserInput {
  username: string;
  passwordHash: string;
  displayName: string;
  roleId: string;
}

export interface UpdateUserInput {
  username: string;
  displayName: string;
  roleId: string;
  isActive: boolean;
  passwordHash?: string;
}

export class AuthRepository {
  public constructor(
    private readonly db: AppDatabase,
    private readonly sqlite?: DatabaseContext["sqlite"]
  ) {}

  public findUserByUsername(username: string): User | undefined {
    return this.db.select().from(users).where(eq(users.username, username)).get();
  }

  public findUserById(id: string): User | undefined {
    return this.db.select().from(users).where(eq(users.id, id)).get();
  }

  public countAllUsers(): number {
    const row = this.db.select({ value: count() }).from(users).get();
    return row?.value ?? 0;
  }

  public getRole(roleId: string): Role | undefined {
    return this.db.select().from(roles).where(eq(roles.id, roleId)).get();
  }

  public listUsers(): SafeUserWithRole[] {
    const rows = this.db
      .select({
        id: users.id,
        username: users.username,
        displayName: users.displayName,
        roleId: users.roleId,
        isActive: users.isActive,
        mustChangePassword: users.mustChangePassword,
        version: users.version,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
        roleName: roles.name
      })
      .from(users)
      .innerJoin(roles, eq(users.roleId, roles.id))
      .all();
    return rows;
  }

  public getSafeUserById(id: string): SafeUserWithRole | undefined {
    return this.db
      .select({
        id: users.id,
        username: users.username,
        displayName: users.displayName,
        roleId: users.roleId,
        isActive: users.isActive,
        mustChangePassword: users.mustChangePassword,
        version: users.version,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
        roleName: roles.name
      })
      .from(users)
      .innerJoin(roles, eq(users.roleId, roles.id))
      .where(eq(users.id, id))
      .get();
  }

  public createUser(input: CreateUserInput): User {
    const row: User = {
      id: createId(),
      username: input.username,
      passwordHash: input.passwordHash,
      displayName: input.displayName,
      roleId: input.roleId,
      isActive: true,
      mustChangePassword: false,
      version: 1,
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

  public updateUser(userId: string, input: UpdateUserInput): User {
    this.db
      .update(users)
      .set({
        username: input.username,
        displayName: input.displayName,
        roleId: input.roleId,
        isActive: input.isActive,
        ...(input.passwordHash ? { passwordHash: input.passwordHash, mustChangePassword: false } : {}),
        version: (this.findUserById(userId)?.version ?? 0) + 1,
        updatedAt: updatedAt()
      })
      .where(eq(users.id, userId))
      .run();
    const row = this.findUserById(userId);
    if (!row) throw new Error("User not found.");
    return row;
  }

  public updateUserPasswordAndFlag(userId: string, passwordHash: string, mustChangePassword: boolean): User {
    this.db
      .update(users)
      .set({
        passwordHash,
        mustChangePassword,
        updatedAt: updatedAt()
      })
      .where(eq(users.id, userId))
      .run();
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

  public countActiveUsersInRole(roleId: string): number {
    return this.db
      .select({ isActive: users.isActive })
      .from(users)
      .where(eq(users.roleId, roleId))
      .all()
      .filter((user) => user.isActive).length;
  }

  public countUsersInRole(roleId: string): number {
    return this.db.select({ id: users.id }).from(users).where(eq(users.roleId, roleId)).all().length;
  }

  public hasUserHistoricalReferences(userId: string): boolean {
    if (!this.sqlite) {
      throw new Error("SQLite connection is required for safe user deletion.");
    }

    const tables = this.sqlite
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
      .all() as Array<{ name: string }>;

    for (const { name } of tables) {
      if (!/^[a-zA-Z0-9_]+$/.test(name)) continue;
      const foreignKeys = this.sqlite.prepare(`PRAGMA foreign_key_list("${name}")`).all() as Array<{
        table: string;
        from: string;
        to: string;
      }>;
      for (const foreignKey of foreignKeys) {
        if (foreignKey.table !== "users" || foreignKey.to !== "id" || !/^[a-zA-Z0-9_]+$/.test(foreignKey.from)) continue;
        const row = this.sqlite
          .prepare(`SELECT 1 AS found FROM "${name}" WHERE "${foreignKey.from}" = ? LIMIT 1`)
          .get(userId) as { found: number } | undefined;
        if (row) return true;
      }
    }
    return false;
  }

  public deleteUser(userId: string): void {
    this.db.delete(users).where(eq(users.id, userId)).run();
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

  public deleteRole(roleId: string): void {
    this.db.transaction(() => {
      this.db.delete(rolePermissions).where(eq(rolePermissions.roleId, roleId)).run();
      this.db.delete(roles).where(eq(roles.id, roleId)).run();
    });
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
