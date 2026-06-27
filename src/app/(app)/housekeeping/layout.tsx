import { PermissionLayout } from "@/components/permission-layout";import { PERMISSIONS } from "@/lib/permissions";
export default function Layout({children}:{children:React.ReactNode}){return <PermissionLayout permission={PERMISSIONS.housekeepingManage}>{children}</PermissionLayout>}
