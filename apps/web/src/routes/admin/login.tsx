import { getPublicConfigOptions } from "@debrief/api-client";
import { Button } from "@debrief/ui/components/button";
import { Field, FieldGroup, FieldLabel, FieldSeparator } from "@debrief/ui/components/field";
import { Input } from "@debrief/ui/components/input";
import { Logo } from "@debrief/ui/components/logo";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { type FormEvent, useState } from "react";
import { z } from "zod";
import { GoogleMark } from "@/components/google-mark";
import { adminAuthClient } from "@/lib/auth-client";

export const Route = createFileRoute("/admin/login")({
  // Google sends people back with an `error` when the account isn't approved.
  validateSearch: z.object({ error: z.string().optional() }),
  beforeLoad: async () => {
    const { data } = await adminAuthClient.getSession();
    if (data) throw redirect({ to: "/admin" });
  },
  component: AdminLogin,
});

/** Doesn't say whether the password or the account was wrong, so it gives nothing away. */
const REFUSED = "That didn’t work. Only the approved admin account can sign in here.";

function AdminLogin() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const config = useQuery({ ...getPublicConfigOptions(), staleTime: Number.POSITIVE_INFINITY });
  const [refused, setRefused] = useState(Boolean(search.error));
  const [pending, setPending] = useState(false);

  async function signIn(attempt: () => Promise<{ error: unknown }>) {
    setPending(true);
    setRefused(false);
    const ok = await attempt().then(
      (res) => !res.error,
      () => false,
    );
    setPending(false);
    setRefused(!ok);
    return ok;
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email"));
    const password = String(form.get("password"));
    if (await signIn(() => adminAuthClient.signIn.email({ email, password }))) {
      navigate({ to: "/admin" });
    }
  }

  const here = `${window.location.origin}/admin`;
  return (
    <main className="grid min-h-svh place-items-center bg-background p-6">
      <div className="w-full max-w-sm space-y-8">
        <div className="space-y-4 text-center">
          <Logo className="justify-center" />
          <h1 className="text-2xl font-semibold tracking-tight">Admin sign-in</h1>
        </div>
        <form onSubmit={onSubmit}>
          <FieldGroup>
            {config.data?.authProviders.google ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  disabled={pending}
                  onClick={() =>
                    signIn(() =>
                      adminAuthClient.signIn.social({
                        provider: "google",
                        callbackURL: here,
                        errorCallbackURL: `${here}/login`,
                      }),
                    )
                  }
                >
                  <GoogleMark /> Continue with Google
                </Button>
                <FieldSeparator>Or continue with email</FieldSeparator>
              </>
            ) : null}
            <Field>
              <FieldLabel htmlFor="email">Email</FieldLabel>
              <Input id="email" name="email" type="email" autoComplete="email" required />
            </Field>
            <Field>
              <FieldLabel htmlFor="password">Password</FieldLabel>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
              />
            </Field>
            {refused ? (
              <p role="alert" className="text-sm text-destructive">
                {REFUSED}
              </p>
            ) : null}
            <Button type="submit" disabled={pending}>
              {pending ? "Please wait…" : "Sign in"}
            </Button>
          </FieldGroup>
        </form>
      </div>
    </main>
  );
}
