import { requirePagePermission } from "@/lib/auth";
import type { PermissionKey } from "@/lib/permissions";
export async function PermissionLayout({permission,children}:{permission:PermissionKey;children:React.ReactNode}){await requirePagePermission(permission);return children}
