import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Pencil, Plus } from "lucide-react";
import { toast } from "sonner";

import { PageHeader, StatusBadge } from "@/components/app/bits";
import { bool, FormDialog, str, type Field, type Values } from "@/components/app/form-dialog";
import { routeStates } from "@/components/app/route-states";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { createEmployee, updateEmployee } from "@/lib/accounts";
import { isLodging, label, STAFF_ROLES, type Member } from "@/lib/domain";
import { managerOnly } from "@/lib/guards";
import { branchesQuery, teamQuery } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/app/team")({
  head: () => ({ meta: [{ title: "Team — Scamenu" }] }),
  beforeLoad: managerOnly,
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(teamQuery(context.business.id)),
      context.queryClient.ensureQueryData(branchesQuery(context.business.id)),
    ]);
  },
  ...routeStates,
  component: TeamPage,
});

type Role = (typeof STAFF_ROLES)[number]["value"];
const asRole = (v: string): Role => STAFF_ROLES.find((r) => r.value === v)?.value ?? "waiter";

function TeamPage() {
  const { business, user } = Route.useRouteContext();
  const { data: team } = useSuspenseQuery(teamQuery(business.id));
  const { data: branches } = useSuspenseQuery(branchesQuery(business.id));
  const qc = useQueryClient();
  const create = createEmployee;
  const update = updateEmployee;
  const [editing, setEditing] = useState<Member | null>(null);
  const branchOptions = branches.map((b) => ({ value: b.id, label: b.name }));
  const branchName = (id: string | null) => branches.find((b) => b.id === id)?.name ?? "All branches";

  async function run(call: () => Promise<{ ok: true } | { ok: false; error: string }>, msg: string) {
    try {
      const res = await call();
      if (!res.ok) {
        toast.error(res.error);
        return false;
      }
    } catch {
      toast.error("Please check the details and try again. Passwords need at least 8 characters.");
      return false;
    }
    await qc.invalidateQueries({ queryKey: ["biz", business.id] });
    toast.success(msg);
    return true;
  }

  const shared: Field[] = [
    { name: "name", label: "Full name", required: true },
    { name: "role", label: "Role", type: "select", required: true, options: STAFF_ROLES.filter((r) => isLodging(business.category) || !["housekeeping", "room_service"].includes(r.value)) },
    { name: "branch", label: "Branch", type: "select", placeholder: "All branches", options: branchOptions },
  ];

  const editSubmit = (v: Values) => {
    if (!editing) return Promise.resolve(false);
    const pw = String(v["password"] ?? "");
    return run(
      () =>
        update({
          data: {
            memberId: editing.id, displayName: str(v, "name"), role: asRole(str(v, "role")), branchId: str(v, "branch") || null,
            isActive: bool(v, "active"), ...(pw ? { password: pw } : {}),
          },
        }),
      "Employee saved",
    );
  };

  return (
    <>
      <PageHeader title="Team" description="Give each employee their own username and password. They sign in on the same page as you.">
        <FormDialog
          title="Add an employee"
          fields={[
            ...shared,
            { name: "username", label: "Username", required: true, help: "3–30 letters, numbers, dots, dashes or underscores. They sign in with this." },
            { name: "password", label: "Password", type: "password", required: true, minLength: 8, help: "At least 8 characters. Pass it on to them yourself." },
          ]}
          initial={{ role: "waiter" }}
          submitLabel="Create account"
          trigger={<Button><Plus /> Add employee</Button>}
          onSubmit={(v) =>
            run(
              () => create({ data: { businessId: business.id, displayName: str(v, "name"), role: asRole(str(v, "role")), branchId: str(v, "branch") || null, username: str(v, "username"), password: String(v["password"] ?? "") } }),
              "Employee account created",
            )
          }
        />
      </PageHeader>
      <div className="overflow-x-auto rounded-xl border bg-card shadow-soft">
        <Table>
          <TableHeader>
            <TableRow><TableHead>Name</TableHead><TableHead>Signs in as</TableHead><TableHead>Role</TableHead><TableHead>Branch</TableHead><TableHead>Status</TableHead><TableHead className="w-10" /></TableRow>
          </TableHeader>
          <TableBody>
            {team.map((m) => (
              <TableRow key={m.id}>
                <TableCell className="font-semibold">{m.display_name || "—"}{m.user_id === user.id ? <span className="font-normal text-muted-foreground"> (you)</span> : null}</TableCell>
                <TableCell>{m.login_name || "—"}</TableCell>
                <TableCell>{label(m.role)}</TableCell>
                <TableCell>{branchName(m.branch_id)}</TableCell>
                <TableCell><StatusBadge status={m.is_active ? "active" : "inactive"} text={m.is_active ? "Active" : "Switched off"} /></TableCell>
                <TableCell>
                  {m.role === "owner" || m.user_id === user.id ? null : (
                    <Button variant="ghost" size="icon" aria-label={`Edit ${m.display_name}`} onClick={() => setEditing(m)}><Pencil /></Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <FormDialog
        key={editing?.id ?? "none"}
        open={editing !== null}
        onOpenChange={(o) => (o ? null : setEditing(null))}
        title="Edit employee"
        fields={[
          ...shared,
          { name: "active", label: "Account can sign in", type: "switch" },
          { name: "password", label: "New password (leave empty to keep)", type: "password", minLength: 8 },
        ]}
        initial={editing ? { name: editing.display_name, role: editing.role, branch: editing.branch_id ?? "", active: editing.is_active, password: "" } : {}}
        onSubmit={editSubmit}
      />
    </>
  );
}
