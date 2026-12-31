import { getPublicConfigOptions } from "@debrief/api-client";
import { Button } from "@debrief/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@debrief/ui/components/card";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldSeparator,
} from "@debrief/ui/components/field";
import { Input } from "@debrief/ui/components/input";
import { Logo } from "@debrief/ui/components/logo";
import { Wave } from "@debrief/ui/components/wave";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { type FormEvent, useState } from "react";
import { clicks, track, trackOnce } from "@/lib/analytics";
import { authClient } from "@/lib/auth-client";
import { GoogleMark } from "./google-mark";

/** Adapted from the shadcn login-03 / signup-03 blocks. */
export function AuthForm({
  mode,
  redirect,
  onSuccess,
  callbackURL,
}: {
  mode: "login" | "signup";
  /** Kept when switching between signing in and signing up. */
  redirect?: string;
  onSuccess: () => void;
  callbackURL: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const config = useQuery({ ...getPublicConfigOptions(), staleTime: Number.POSITIVE_INFINITY });
  const googleEnabled = config.data?.authProviders.google ?? false;

  async function signInWithGoogle() {
    setError(null);
    const res = await authClient.signIn.social({ provider: "google", callbackURL });
    if (res.error) setError(res.error.message ?? "Google sign-in failed");
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email"));
    const password = String(form.get("password"));
    setPending(true);
    setError(null);
    const res =
      mode === "signup"
        ? await authClient.signUp.email({ email, password, name: String(form.get("name")) })
        : await authClient.signIn.email({ email, password });
    setPending(false);
    if (res.error) {
      setError(res.error.message ?? "Could not sign in");
      const code = res.error.code ?? "";
      void track(mode === "signup" ? "sign-up failed" : "sign-in failed", {
        reason: code.startsWith("USER_ALREADY_EXISTS")
          ? "already has an account"
          : code === "INVALID_EMAIL_OR_PASSWORD"
            ? "wrong email or password"
            : "other",
      });
      return;
    }
    void track("signed in");
    onSuccess();
  }

  return (
    <div className="flex flex-col gap-6">
      <Card className="border-0">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl tracking-tight">
            {mode === "login" ? "Welcome back" : "Create your Debrief account"}
          </CardTitle>
          <CardDescription>
            {mode === "login"
              ? "Sign in to see your meeting notes"
              : "Record Google Meet calls and get structured notes"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={onSubmit}
            onInput={() => {
              if (mode === "signup") trackOnce("sign-up started");
            }}
          >
            <FieldGroup>
              {googleEnabled ? (
                <>
                  <Field>
                    <Button
                      {...clicks("google")}
                      variant="outline"
                      type="button"
                      onClick={signInWithGoogle}
                    >
                      <GoogleMark />
                      Continue with Google
                    </Button>
                  </Field>
                  <FieldSeparator className="*:data-[slot=field-separator-content]:bg-card">
                    Or continue with email
                  </FieldSeparator>
                </>
              ) : null}
              {mode === "signup" ? (
                <Field>
                  <FieldLabel htmlFor="name">Name</FieldLabel>
                  <Input id="name" name="name" autoComplete="name" required />
                </Field>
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
                  minLength={8}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  required
                />
              </Field>
              {error ? <p className="text-sm text-destructive">{error}</p> : null}
              <Field>
                <Button type="submit" disabled={pending}>
                  {pending ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}
                </Button>
                <FieldDescription className="text-center">
                  {mode === "login" ? (
                    <>
                      Don&apos;t have an account?{" "}
                      <Link {...clicks("switch to sign up")} to="/signup" search={{ redirect }}>
                        Sign up
                      </Link>
                    </>
                  ) : (
                    <>
                      Already have an account?{" "}
                      <Link {...clicks("switch to sign in")} to="/login" search={{ redirect }}>
                        Sign in
                      </Link>
                    </>
                  )}
                </FieldDescription>
              </Field>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

export function AuthPage({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-svh lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-brand p-12 text-white lg:block">
        <Link to="/">
          <Logo />
        </Link>
        <p className="text-title mt-[16vh]">
          Meetings in.
          <br />
          Notes out.
        </p>
        <Wave className="absolute inset-x-0 bottom-0 h-2/5" />
      </div>
      <div className="flex flex-col items-center justify-center gap-6 p-6 md:p-10">
        <div className="flex w-full max-w-sm flex-col gap-6">
          <Link to="/" className="self-center lg:hidden">
            <Logo />
          </Link>
          {children}
          <Link to="/privacy" className="text-center text-xs text-muted-foreground hover:underline">
            Privacy policy
          </Link>
        </div>
      </div>
    </div>
  );
}
