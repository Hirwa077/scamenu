import { createFileRoute } from "@tanstack/react-router";

import { AccountSettings } from "@/components/app/account-settings";
import { PageHeader } from "@/components/app/bits";

export const Route = createFileRoute("/_authenticated/app/account")({
  head: () => ({ meta: [{ title: "My account — Scamenu" }] }),
  component: AccountPage,
});

function AccountPage() {
  const { user } = Route.useRouteContext();
  return (
    <>
      <PageHeader title="My account" description="Your name, phone number and password." />
      <AccountSettings userId={user.id} email={user.email} />
    </>
  );
}
