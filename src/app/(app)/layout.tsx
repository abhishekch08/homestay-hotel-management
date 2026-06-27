import { AppShell } from "@/components/app-shell";
import { requireUser } from "@/lib/auth";
export const dynamic="force-dynamic";
export default async function AuthenticatedLayout({children}:{children:React.ReactNode}){const session=await requireUser();return <AppShell user={{name:session.user.name,role:session.user.role.name}}>{children}</AppShell>}
