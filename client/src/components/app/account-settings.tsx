import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, http } from "@/lib/api";
import { startSession, type Me } from "@/lib/auth";
import { displayLogin } from "@/lib/domain";
import { Panel } from "./bits";

export function AccountSettings({ userId, email }: { userId: string; email: string }) {
  const qc = useQueryClient();
  const { data: profile } = useQuery({
    queryKey: ["profile", userId],
    queryFn: async () => (await http.get<Me>("/auth/me")).user,
  });
  const [name, setName] = useState<string | null>(null);
  const [phone, setPhone] = useState<string | null>(null);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState<"profile" | "password" | null>(null);

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Panel title="Your profile">
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy("profile");
            const { error } = await api.patch("/auth/profile", {
              full_name: (name ?? profile?.full_name ?? "").trim() || null,
              phone: (phone ?? profile?.phone ?? "").trim() || null,
            });
            setBusy(null);
            if (error) return void toast.error(error.message);
            await qc.invalidateQueries({ queryKey: ["profile", userId] });
            toast.success("Profile saved");
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="s-login">You sign in as</Label>
            <Input id="s-login" value={displayLogin(email)} readOnly disabled />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="s-name">Full name</Label>
            <Input id="s-name" maxLength={120} value={name ?? profile?.full_name ?? ""} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="s-phone">Phone</Label>
            <Input id="s-phone" type="tel" maxLength={40} value={phone ?? profile?.phone ?? ""} onChange={(e) => setPhone(e.target.value)} />
          </div>
          <Button type="submit" disabled={busy !== null}>{busy === "profile" ? <Loader2 className="animate-spin" /> : null} Save profile</Button>
        </form>
      </Panel>
      <Panel title="Change password">
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy("password");
            try {
              const res = await http.post<{ token: string }>("/auth/change-password", { current, password: next });
              startSession(res.token);
            } catch (err) {
              setBusy(null);
              return void toast.error(err instanceof Error ? err.message : "Your password could not be changed.");
            }
            setBusy(null);
            setCurrent("");
            setNext("");
            toast.success("Password changed");
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="s-current">Current password</Label>
            <Input id="s-current" type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="s-new">New password</Label>
            <Input id="s-new" type="password" autoComplete="new-password" required minLength={8} value={next} onChange={(e) => setNext(e.target.value)} />
            <p className="text-xs text-muted-foreground">At least 8 characters. Common or leaked passwords are refused.</p>
          </div>
          <Button type="submit" disabled={busy !== null}>{busy === "password" ? <Loader2 className="animate-spin" /> : null} Change password</Button>
        </form>
      </Panel>
    </div>
  );
}
