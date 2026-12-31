import { Button } from "@debrief/ui/components/button";
import { Logo } from "@debrief/ui/components/logo";
import { useQueryClient } from "@tanstack/react-query";
import { Link, redirect, useNavigate } from "@tanstack/react-router";
import { LogOut as LogOutIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import { toast } from "sonner";
import { stopCountingThisBrowser } from "@/lib/analytics";
import { adminAuthClient } from "@/lib/auth-client";

/** Admin has its own sign-in, apart from the dashboard. */
export async function requireAdmin() {
  const { data } = await adminAuthClient.getSession();
  if (!data) throw redirect({ to: "/admin/login" });
  stopCountingThisBrowser();
  return { email: data.user.email };
}

function LogOut() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);
  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={pending}
      onClick={async () => {
        setPending(true);
        const signedOut = await adminAuthClient.signOut().then(
          (res) => !res.error,
          () => false,
        );
        setPending(false);
        if (!signedOut) {
          toast.error("Couldn’t log you out. You’re still signed in. Please try again.");
          return;
        }
        // Emails included, so nothing stays behind for the next person at this computer.
        queryClient.clear();
        navigate({ to: "/admin/login" });
      }}
    >
      <LogOutIcon /> Log out
    </Button>
  );
}

const tab =
  "rounded-full px-3 py-1.5 text-sm font-medium text-muted-foreground hover:text-foreground aria-[current=page]:bg-secondary aria-[current=page]:text-foreground";

export function AdminPage({ email, children }: { email: string; children: ReactNode }) {
  return (
    <div className="min-h-svh bg-background">
      <header className="border-b">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-5 lg:px-10">
          <Logo className="max-sm:hidden" />
          <nav aria-label="Admin" className="flex gap-1 sm:ml-3">
            <Link to="/admin" activeOptions={{ exact: true }} className={tab}>
              Overview
            </Link>
            <Link to="/admin/people" className={tab}>
              People
            </Link>
          </nav>
          <span className="ml-auto hidden truncate text-sm text-muted-foreground md:block">
            {email}
          </span>
          <div className="ml-auto md:ml-0">
            <LogOut />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 pt-6 pb-20 lg:px-10">{children}</main>
    </div>
  );
}
