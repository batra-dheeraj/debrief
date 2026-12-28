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
import { track } from "@/lib/analytics";
import { authClient } from "@/lib/auth-client";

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
          <form onSubmit={onSubmit}>
            <FieldGroup>
              {googleEnabled ? (
                <>
                  <Field>
                    <Button variant="outline" type="button" onClick={signInWithGoogle}>
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                      >
                        <path
                          d="M12.48 10.92v3.28h7.84c-.24 1.84-.853 3.187-1.787 4.133-1.147 1.147-2.933 2.4-6.053 2.4-4.827 0-8.6-3.893-8.6-8.72s3.773-8.72 8.6-8.72c2.6 0 4.507 1.027 5.907 2.347l2.307-2.307C18.747 1.44 16.133 0 12.48 0 5.867 0 .307 5.387.307 12s5.56 12 12.173 12c3.573 0 6.267-1.173 8.373-3.36 2.16-2.16 2.84-5.213 2.84-7.667 0-.76-.053-1.467-.173-2.053H12.48z"
                          fill="currentColor"
                        />
                      </svg>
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
                      <Link to="/signup" search={{ redirect }}>
                        Sign up
                      </Link>
                    </>
                  ) : (
                    <>
                      Already have an account?{" "}
                      <Link to="/login" search={{ redirect }}>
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
