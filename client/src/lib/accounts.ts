// Account management calls. Each returns { ok: true } or { ok: false, error } so the pages can show the message.
import { api } from "./api";

type Outcome = { ok: true } | { ok: false; error: string };

async function outcome(run: ReturnType<typeof api.post>): Promise<Outcome> {
  const { error } = await run;
  return error ? { ok: false, error: error.message } : { ok: true };
}

export const createEmployee = ({ data }: { data: { businessId: string; username: string; password: string; displayName: string; role: string; branchId: string | null } }) =>
  outcome(api.post(`/businesses/${data.businessId}/employees`, data));

export const updateEmployee = ({ data }: { data: { memberId: string; displayName?: string; role?: string; branchId?: string | null; isActive?: boolean; password?: string } }) => {
  const { memberId, ...rest } = data;
  return outcome(api.patch(`/employees/${memberId}`, rest));
};

export const createSupportAdmin = ({ data }: { data: { username: string; password: string; fullName: string } }) => outcome(api.post("/admin/support-admins", data));
export const deleteSupportAdmin = ({ data }: { data: { userId: string } }) => outcome(api.delete(`/admin/support-admins/${data.userId}`));
export const resetPassword = ({ data }: { data: { userId: string; password: string } }) =>
  outcome(api.post(`/admin/users/${data.userId}/reset-password`, { password: data.password }));
