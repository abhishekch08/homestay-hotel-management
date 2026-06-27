export const PERMISSIONS = {
  dashboardView: "dashboard.view",
  bookingView: "booking.view",
  bookingCreate: "booking.create",
  bookingManage: "booking.manage",
  bookingOverride: "booking.override",
  guestManage: "guest.manage",
  documentManage: "document.manage",
  documentView: "document.view",
  paymentManage: "payment.manage",
  expenseManage: "expense.manage",
  invoiceManage: "invoice.manage",
  housekeepingManage: "housekeeping.manage",
  financeView: "finance.view",
  profitView: "profit.view",
  settingsManage: "settings.manage",
  usersManage: "users.manage",
  auditView: "audit.view",
  channelManage: "channel.manage",
  reportExport: "report.export",
} as const;

export type PermissionKey = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const ROLE_PERMISSION_KEYS: Record<string, PermissionKey[]> = {
  OWNER: Object.values(PERMISSIONS),
  MANAGER: Object.values(PERMISSIONS).filter(
    (key) => !([PERMISSIONS.usersManage, PERMISSIONS.bookingOverride, PERMISSIONS.settingsManage] as PermissionKey[]).includes(key),
  ),
  STAFF: [
    PERMISSIONS.dashboardView,
    PERMISSIONS.bookingView,
    PERMISSIONS.bookingCreate,
    PERMISSIONS.guestManage,
    PERMISSIONS.documentManage,
    PERMISSIONS.documentView,
    PERMISSIONS.paymentManage,
    PERMISSIONS.housekeepingManage,
  ],
};

export function hasPermission(role: string, permission: PermissionKey) {
  return ROLE_PERMISSION_KEYS[role]?.includes(permission) ?? false;
}
