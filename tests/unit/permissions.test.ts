import { describe, expect, it } from "vitest";
import { hasPermission, PERMISSIONS } from "@/lib/permissions";

describe("owner permissions", () => {
  it("gives the owner every application permission", () => {
    expect(Object.values(PERMISSIONS).every((permission) => hasPermission("OWNER", permission))).toBe(true);
  });
  it("denies unknown access profiles", () => expect(hasPermission("UNKNOWN", PERMISSIONS.dashboardView)).toBe(false));
});
