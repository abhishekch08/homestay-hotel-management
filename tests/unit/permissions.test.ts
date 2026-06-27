import { describe, expect, it } from "vitest";
import { hasPermission, PERMISSIONS } from "@/lib/permissions";

describe("role permissions", () => {
  it("allows owners to override a conflict", () => expect(hasPermission("OWNER", PERMISSIONS.bookingOverride)).toBe(true));
  it("prevents staff from seeing profitability", () => expect(hasPermission("STAFF", PERMISSIONS.profitView)).toBe(false));
  it("allows staff to create a manual booking", () => expect(hasPermission("STAFF", PERMISSIONS.bookingCreate)).toBe(true));
  it("prevents managers from managing users", () => expect(hasPermission("MANAGER", PERMISSIONS.usersManage)).toBe(false));
});
