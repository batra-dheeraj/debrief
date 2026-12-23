import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { AuthForm, AuthPage } from "@/components/auth-form";

export const Route = createFileRoute("/signup")({
  validateSearch: z.object({ redirect: z.string().optional() }),
  component: Page,
});

function Page() {
  const { redirect } = Route.useSearch();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const target = redirect?.startsWith("/") ? redirect : "/";
  return (
    <AuthPage>
      <AuthForm
        mode="signup"
        callbackURL={window.location.origin + target}
        onSuccess={async () => {
          await queryClient.invalidateQueries();
          navigate({ to: target });
        }}
      />
    </AuthPage>
  );
}
