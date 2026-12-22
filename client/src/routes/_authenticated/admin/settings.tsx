import { createFileRoute } from "@tanstack/react-router";

import { PageHeader } from "@/components/app/bits";
import { AccountSettings } from "@/components/app/account-settings";

export const Route = createFileRoute("/_authenticated/admin/settings")({
  head: () => ({ meta: [{ title: "Settings — Scamenu" }] }),
  component: AdminSettings,
});

function AdminSettings() {
  const { user } = Route.useRouteContext();
  return (
    <>
      <PageHeader title="Settings" description="Your own account. Plans and prices are managed on the Plans page." />
      <AccountSettings userId={user.id} email={user.email} />
    </>
  );
}
