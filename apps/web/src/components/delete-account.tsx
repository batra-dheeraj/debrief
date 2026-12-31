import { deleteAccountMutation, errorMessage } from "@debrief/api-client";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@debrief/ui/components/alert-dialog";
import { Button } from "@debrief/ui/components/button";
import { Field, FieldError, FieldLabel } from "@debrief/ui/components/field";
import { Input } from "@debrief/ui/components/input";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { clicks } from "@/lib/analytics";
import { authClient } from "@/lib/auth-client";
import { SettingsSection } from "./settings-section";

export function DeleteAccount({ email }: { email: string }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [typed, setTyped] = useState("");
  const remove = useMutation({
    ...deleteAccountMutation(),
    meta: { inlineError: true },
    onSuccess: async () => {
      // The session is already gone; this only clears what the browser remembers of it.
      await authClient.signOut().catch(() => {});
      queryClient.clear();
      await navigate({ to: "/" });
      toast.success("Your account is deleted");
    },
  });
  const matches = typed.trim().toLowerCase() === email.toLowerCase();

  return (
    <SettingsSection
      title="Delete account"
      description="Removes your account and everything in it."
    >
      <AlertDialog
        onOpenChange={() => {
          setTyped("");
          remove.reset();
        }}
      >
        <AlertDialogTrigger asChild>
          <Button {...clicks("delete account")} variant="outline">
            Delete account
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (matches && !remove.isPending) remove.mutate({});
            }}
          >
            <AlertDialogHeader>
              <AlertDialogTitle>Delete your account?</AlertDialogTitle>
              <AlertDialogDescription>
                Your meetings, recordings and notes will be deleted for good. You can’t undo this.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <Field data-invalid={remove.isError}>
              <FieldLabel htmlFor="confirm-email">Type {email} to confirm</FieldLabel>
              <Input
                id="confirm-email"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
              />
              {remove.isError ? <FieldError>{errorMessage(remove.error)}</FieldError> : null}
            </Field>
            <AlertDialogFooter>
              <AlertDialogCancel type="button" disabled={remove.isPending}>
                Cancel
              </AlertDialogCancel>
              <Button type="submit" variant="destructive" disabled={!matches || remove.isPending}>
                {remove.isPending ? "Deleting…" : "Delete account"}
              </Button>
            </AlertDialogFooter>
          </form>
        </AlertDialogContent>
      </AlertDialog>
    </SettingsSection>
  );
}
