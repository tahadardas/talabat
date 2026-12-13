import { describe, expect, it } from "vitest";
import { deletionFieldLabel, formatDeletionDetailValue, safeDeletionEntries, searchableDeletionDetails } from "./deletionDetails";

describe("deletion detail presentation", () => {
  it("labels operational fields in Arabic and formats statuses", () => {
    expect(deletionFieldLabel("ticketNo")).toBe("رقم الإيصال");
    expect(formatDeletionDetailValue("POSTED")).toBe("مرحّل");
    expect(formatDeletionDetailValue(true)).toBe("نعم");
  });

  it("never exposes credential-like fields from a snapshot", () => {
    const snapshot = {
      username: "operator",
      passwordHash: "should-not-render",
      recoveryToken: "should-not-render",
      nested: { ticketNo: 55 }
    };

    expect(safeDeletionEntries(snapshot).map(([key]) => key)).toEqual(["username", "nested"]);
    const searchable = searchableDeletionDetails(snapshot);
    expect(searchable).toContain("operator");
    expect(searchable).toContain("55");
    expect(searchable).not.toMatch(/[٠-٩]/);
    expect(searchable).not.toContain("should-not-render");
  });
});
