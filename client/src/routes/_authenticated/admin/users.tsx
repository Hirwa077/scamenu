import { useState } from "react";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { KeyRound, Plus, ShieldOff } from "lucide-react";
import { toast } from "sonner";

import { PageHeader, StatusBadge } from "@/components/app/bits";
import { Confirm } from "@/components/app/confirm";
import { FormDialog, str } from "@/components/app/form-dialog";
import { routeStates } from "@/components/app/route-states";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { createSupportAdmin, deleteSupportAdmin, resetPassword } from "@/lib/accounts";
import { displayLogin, fmtDate, label } from "@/lib/domain";
import { adminUsersQuery } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/admin/users")({
  head: () => ({ meta: [{ title: "Users — Scamenu" }] }),
  beforeLoad: ({ context }) => {
    if (!context.isSuper) throw redirect({ to: "/admin" });
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(adminUsersQuery),
  ...routeStates,
  component: UsersPage,
});

function UsersPage() {
  const { user } = Route.useRouteContext();
  const { data: users } = useSuspenseQuery(adminUsersQuery);
  const qc = useQueryClient();
  const addSupport = createSupportAdmin;
  const removeSupport = deleteSupportAdmin;
  const reset = resetPassword;
  const [resetting, setResetting] = useState<{ id: string; name: string } | null>(null);

  async function done(res: { ok: true } | { ok: false; error: string }, msg: string) {
    if (!res.ok) {
      toast.error(res.error);
      return false;
    }
    await qc.invalidateQueries({ queryKey: ["admin"] });
    toast.success(msg);
    return true;
  }
  const guard = async (run: () => Promise<{ ok: true } | { ok: false; error: string }>, msg: string) => {
    try {
      return await done(await run(), msg);
    } catch {
      toast.error("Please check the details and try again. Passwords need at least 8 characters.");
      return false;
    }
  };

  return (
    <>
      <PageHeader title="Users" description="Everyone with an account: platform staff, business owners and their employees.">
        <FormDialog
          title="Add a support admin"
          description="Support admins can see businesses, tickets and messages, but cannot change plans, payments or account status."
          fields={[
            { name: "fullName", label: "Full name", required: true },
            { name: "username", label: "Username", required: true, help: "3–30 letters, numbers, dots, dashes or underscores." },
            { name: "password", label: "Password", type: "password", required: true, minLength: 8 },
          ]}
          submitLabel="Create account"
          trigger={<Button><Plus /> Add support admin</Button>}
          onSubmit={(v) => guard(() => addSupport({ data: { fullName: str(v, "fullName"), username: str(v, "username"), password: String(v["password"] ?? "") } }), "Support admin created")}
        />
      </PageHeader>
      <div className="overflow-x-auto rounded-xl border bg-card shadow-soft">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead><TableHead>Signs in as</TableHead><TableHead>Role</TableHead><TableHead>Business</TableHead>
              <TableHead>Joined</TableHead><TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((u) => {
              const member = u.business_members[0];
              const name = u.full_name || displayLogin(u.email);
              return (
                <TableRow key={u.id}>
                  <TableCell className="font-medium">{name}{u.id === user.id ? <span className="text-muted-foreground"> (you)</span> : null}</TableCell>
                  <TableCell>{displayLogin(u.email)}</TableCell>
                  <TableCell>
                    {u.platformRoles.length > 0
                      ? u.platformRoles.map((r) => <StatusBadge key={r} status={r === "super_admin" ? "active" : "confirmed"} text={label(r)} />)
                      : member ? label(member.role) : "—"}
                  </TableCell>
                  <TableCell>{member?.businesses?.name ?? "—"}</TableCell>
                  <TableCell className="whitespace-nowrap">{fmtDate(u.created_at)}</TableCell>
                  <TableCell>
                    {u.id === user.id ? null : (
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="sm" onClick={() => setResetting({ id: u.id, name })}><KeyRound /> Reset password</Button>
                        {u.platformRoles.includes("support_admin") ? (
                          <Confirm
                            trigger={<Button variant="ghost" size="sm" className="text-destructive"><ShieldOff /> Remove access</Button>}
                            title={`Remove ${name}'s support access?`}
                            text="They will no longer be able to open the platform dashboard."
                            action="Remove access"
                            onConfirm={() => void guard(() => removeSupport({ data: { userId: u.id } }), "Support access removed")}
                          />
                        ) : null}
                      </div>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      <FormDialog
        key={resetting?.id ?? "none"}
        open={resetting !== null}
        onOpenChange={(o) => (o ? null : setResetting(null))}
        title={`Reset password${resetting ? ` — ${resetting.name}` : ""}`}
        description="Set a new password and pass it on to them yourself."
        fields={[{ name: "password", label: "New password", type: "password", required: true, minLength: 8 }]}
        submitLabel="Set password"
        onSubmit={(v) => (resetting ? guard(() => reset({ data: { userId: resetting.id, password: String(v["password"] ?? "") } }), "Password changed") : Promise.resolve(false))}
      />
    </>
  );
}
