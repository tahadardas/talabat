import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeDatabaseContext, createDatabaseContext, seedDatabase, type DatabaseContext } from "@ready-mix/db";
import { AppService } from "./appService";

let context: DatabaseContext;
let tempRoot: string;

function createService(): AppService {
  return new AppService(context, "test-jwt-secret", "test-recovery-key");
}

beforeEach(() => {
  tempRoot = mkdtempSync(join(tmpdir(), "ready-mix-setup-"));
  context = createDatabaseContext(join(tempRoot, "database.sqlite"));
});

afterEach(() => {
  closeDatabaseContext(context);
  rmSync(tempRoot, { recursive: true, force: true });
});

describe("initial admin setup", () => {
  it("reports needsSetup when production seed creates no default admin", () => {
    seedDatabase(context, { includeConcreteGradeDefaults: false, createDefaultAdmin: false });
    const service = createService();

    expect(service.setupStatus()).toEqual({ needsSetup: true });
  });

  it("does not report needsSetup when users already exist", () => {
    seedDatabase(context, { includeConcreteGradeDefaults: false });
    const service = createService();

    expect(service.setupStatus()).toEqual({ needsSetup: false });
  });

  it("creates the first admin, logs them in, and closes setup afterwards", () => {
    seedDatabase(context, { includeConcreteGradeDefaults: false, createDefaultAdmin: false });
    const service = createService();

    const result = service.createInitialAdmin({ username: "Tahad", displayName: "صاحب الشركة", password: "SuperSecret1" });

    expect(result.user.username).toBe("tahad");
    expect(result.user.displayName).toBe("صاحب الشركة");
    expect(result.user.roleName).toBe("Admin");
    expect(result.user.mustChangePassword).toBe(false);
    expect(result.token).toBeTruthy();
    expect(service.setupStatus()).toEqual({ needsSetup: false });
    expect(() => service.createInitialAdmin({ username: "someone", password: "SuperSecret2" })).toThrowError();
  }, 20000);

  it("rejects weak, default, and malformed setup input", () => {
    seedDatabase(context, { includeConcreteGradeDefaults: false, createDefaultAdmin: false });
    const service = createService();

    expect(() => service.createInitialAdmin({ username: "ab", password: "SuperSecret1" })).toThrowError();
    expect(() => service.createInitialAdmin({ username: "valid.user", password: "short1" })).toThrowError();
    expect(() => service.createInitialAdmin({ username: "valid.user", password: "admin123" })).toThrowError();
    expect(service.setupStatus()).toEqual({ needsSetup: true });
  });
});
