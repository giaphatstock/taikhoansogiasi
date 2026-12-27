import { redirect } from "next/navigation";
import { getCurrentActor } from "@/lib/auth/rbac";
import { AdminShell } from "@/components/admin/admin-shell";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const actor = await getCurrentActor(true);
  if (!actor) redirect("/dang-nhap?next=/admin");
  if (actor.role === "customer") redirect("/");

  return (
    <AdminShell role={actor.role} actorName={actor.full_name || actor.email}>
      {children}
    </AdminShell>
  );
}
