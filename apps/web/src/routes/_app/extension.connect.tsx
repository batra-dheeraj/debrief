import { createExtensionTokenMutation } from "@dictai/api-client";
import { Button } from "@dictai/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@dictai/ui/components/card";
import { useMutation, useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { CheckCircle2, Puzzle, ShieldAlert } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { API_URL } from "@/lib/config";
import { detectExtension, sendTokenToExtension } from "@/lib/extension-bridge";
import { errorMessage } from "@/lib/format";

export const Route = createFileRoute("/_app/extension/connect")({
  component: ConnectExtension,
});

function ConnectExtension() {
  const detected = useQuery({
    queryKey: ["extension-detect"],
    queryFn: detectExtension,
    retry: false,
  });
  const connect = useMutation({
    ...createExtensionTokenMutation(),
    onSuccess: async (res) => {
      const ok = await sendTokenToExtension(res.token, API_URL);
      if (!ok) throw new Error("The extension did not respond. Reload this page and try again.");
    },
  });

  return (
    <>
      <SiteHeader title="Chrome extension" />
      <div className="grid gap-4 p-4 lg:max-w-3xl lg:p-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Puzzle className="size-5" /> Connect the DictAI extension
            </CardTitle>
            <CardDescription>
              The extension records Google Meet audio (other participants and your microphone) and
              uploads it to your DictAI account when the call ends.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {detected.isPending ? (
              <p className="text-muted-foreground">Looking for the extension…</p>
            ) : detected.data ? (
              <p className="flex items-center gap-2">
                <CheckCircle2 className="size-4 text-green-600" />
                Extension detected{detected.data.version ? ` (v${detected.data.version})` : ""}.
              </p>
            ) : (
              <ol className="list-decimal space-y-1 pl-5 text-muted-foreground">
                <li>
                  Build it with <code>pnpm --filter @dictai/extension build</code>.
                </li>
                <li>
                  Open <code>chrome://extensions</code>, turn on Developer mode, and click{" "}
                  <em>Load unpacked</em>.
                </li>
                <li>
                  Select <code>apps/extension/.output/chrome-mv3</code>, then reload this page.
                </li>
              </ol>
            )}
            {connect.isSuccess ? (
              <p className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="size-4 text-green-600" /> Connected. Open a Google Meet to
                start recording.
              </p>
            ) : null}
            {connect.isError ? (
              <p className="text-destructive">{errorMessage(connect.error)}</p>
            ) : null}
          </CardContent>
          <CardFooter>
            <Button
              disabled={!detected.data || connect.isPending}
              onClick={() => connect.mutate({})}
            >
              {connect.isSuccess ? "Reconnect" : "Connect extension"}
            </Button>
          </CardFooter>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldAlert className="size-4" /> Recording etiquette
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            Recording laws differ by country and state. Tell everyone in the call that DictAI is
            recording before you start.
          </CardContent>
        </Card>
      </div>
    </>
  );
}
