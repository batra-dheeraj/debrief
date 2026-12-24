import {
  createExtensionTokenMutation,
  getPublicConfigOptions,
  getStatsOptions,
  type PublicConfig,
} from "@dictai/api-client";
import { Button } from "@dictai/ui/components/button";
import { useMutation, useQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { Check, Download, ExternalLink } from "lucide-react";
import { type ReactNode, useState } from "react";
import { API_URL } from "@/lib/config";
import { detectDevice, shareSite } from "@/lib/device";
import { detectExtension, sendTokenToExtension } from "@/lib/extension-bridge";
import { errorMessage } from "@/lib/format";

const app = getRouteApi("/_app");

/** Install, connect, record. Each step ticks itself off, and only the next one is open. */
export function SetupSteps({ title }: { title: string }) {
  const { me } = app.useRouteContext();
  const connectedKey = `debrief:connected:${me.id}`;
  const [connected, setConnected] = useState(() => localStorage.getItem(connectedKey) === "1");
  const config = useQuery({ ...getPublicConfigOptions(), staleTime: Number.POSITIVE_INFINITY });
  const detected = useQuery({
    queryKey: ["extension-detect"],
    queryFn: detectExtension,
    retry: false,
  });
  const stats = useQuery({
    ...getStatsOptions(),
    refetchInterval: (q) => (q.state.data?.totalMeetings ? false : 5000),
  });
  const connect = useMutation({
    ...createExtensionTokenMutation(),
    onSuccess: async (res) => {
      const ok = await sendTokenToExtension(res.token, API_URL);
      if (!ok) throw new Error("The extension did not respond. Reload this page and try again.");
      localStorage.setItem(connectedKey, "1");
      setConnected(true);
    },
  });

  const installed = !!detected.data;
  const recorded = (stats.data?.totalMeetings ?? 0) > 0;
  const linked = installed && connected;
  const minutes = config.data?.minutesPerUser;
  const device = detectDevice();

  return (
    <div className="w-full max-w-2xl space-y-8 px-4 py-8 lg:px-6">
      <div className="space-y-2">
        <h2 className="text-2xl font-semibold tracking-tight text-balance">{title}</h2>
        <p className="text-muted-foreground">
          Three steps to your first meeting notes.
          {minutes ? ` You have ${minutes} minutes of recording, free.` : ""}
        </p>
      </div>
      {device === "chrome" ? null : <WrongDevice phone={device === "phone"} />}
      <ol className="space-y-3">
        <Step n={1} title="Add Debrief to Chrome" done={installed} open={!installed}>
          {detected.isPending ? (
            <p className="text-muted-foreground">Looking for the extension…</p>
          ) : (
            <Install config={config.data} />
          )}
        </Step>
        <Step
          n={2}
          title="Connect it to your account"
          done={linked}
          open={installed && !connected}
          action={
            linked ? (
              <Button
                variant="ghost"
                size="sm"
                disabled={connect.isPending}
                onClick={() => connect.mutate({})}
              >
                {connect.isPending ? "Connecting…" : "Reconnect"}
              </Button>
            ) : null
          }
        >
          <p className="text-muted-foreground">This lets the extension save recordings for you.</p>
          <Button disabled={connect.isPending} onClick={() => connect.mutate({})}>
            {connect.isPending ? "Connecting…" : "Connect extension"}
          </Button>
        </Step>
        {connect.isError ? (
          <li className="text-sm text-destructive" role="alert">
            {errorMessage(connect.error)}
          </li>
        ) : null}
        <Step n={3} title="Record your first meeting" done={recorded} open={linked && !recorded}>
          <ol className="list-decimal space-y-1.5 pl-5">
            <li>Start or join a Google Meet call. A test call on your own works too.</li>
            <li>
              Tell everyone first: “I’d like to record this for notes. Is that OK with everyone?”
            </li>
            <li>
              Click the Debrief icon, then <strong>Record with Debrief</strong>. If you can’t see
              the icon, it’s under the puzzle piece at the top right of Chrome.
            </li>
            <li>
              Press <strong>Stop &amp; generate notes</strong> when you’re done.
            </li>
          </ol>
          <Button asChild>
            <a href="https://meet.new" target="_blank" rel="noreferrer">
              Start a test call <ExternalLink />
            </a>
          </Button>
        </Step>
      </ol>
      {recorded ? (
        <Button asChild>
          <Link to="/meetings">See your meetings</Link>
        </Button>
      ) : null}
      <p className="text-sm text-muted-foreground">
        Recording laws differ by country and state. Get everyone’s consent before you record.
      </p>
    </div>
  );
}

function Install({ config }: { config: PublicConfig | undefined }) {
  const reload = (
    <Button variant="outline" onClick={() => window.location.reload()}>
      I’ve installed it
    </Button>
  );
  if (config?.chromeStoreUrl) {
    return (
      <>
        <p className="text-muted-foreground">
          Choose <strong>Add to Chrome</strong> on the store page. Debrief then asks for your
          agreement and your microphone.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <a href={config.chromeStoreUrl} target="_blank" rel="noreferrer">
              Add to Chrome <ExternalLink />
            </a>
          </Button>
          {reload}
        </div>
      </>
    );
  }
  if (!config?.extensionDownload) {
    return (
      <>
        <p className="text-muted-foreground">
          Install the Debrief extension in Chrome, then come back here.
        </p>
        {reload}
      </>
    );
  }
  return (
    <>
      <p className="text-muted-foreground">
        Debrief isn’t in the Chrome Web Store yet, so you add it by hand. It takes about a minute.
      </p>
      <ol className="list-decimal space-y-1.5 pl-5">
        <li>Download the file and unzip it.</li>
        <li>
          Open a new tab and go to{" "}
          <code className="rounded bg-muted px-1 py-0.5 select-all">chrome://extensions</code>
        </li>
        <li>
          Turn on <strong>Developer mode</strong> at the top right.
        </li>
        <li>
          Click <strong>Load unpacked</strong> and choose the unzipped folder. Keep that folder,
          because Chrome runs Debrief from it.
        </li>
        <li>Agree to the notice and allow your microphone in the tab that opens.</li>
      </ol>
      <div className="flex flex-wrap gap-2">
        <Button asChild>
          <a href="/downloads/debrief-extension.zip" download>
            <Download /> Download extension
          </a>
        </Button>
        {reload}
      </div>
    </>
  );
}

function WrongDevice({ phone }: { phone: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-3 rounded-lg border bg-muted/50 p-4 text-sm">
      <p>
        <strong>{phone ? "Continue on your computer." : "Open this page in Chrome."}</strong>{" "}
        Debrief records from Chrome on a computer. Your account is ready, so just sign in there.
      </p>
      <Button size="sm" variant="outline" onClick={async () => setCopied(await shareSite())}>
        {copied ? "Link copied" : phone ? "Send me the link" : "Copy link"}
      </Button>
    </div>
  );
}

function Step({
  n,
  title,
  done,
  open,
  action,
  children,
}: {
  n: number;
  title: string;
  done: boolean;
  open: boolean;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <li className={`rounded-lg border p-4 ${open ? "bg-card shadow-xs" : ""}`}>
      <div className="flex min-h-8 items-center gap-3">
        <span
          className={`grid size-7 shrink-0 place-items-center rounded-full text-sm font-medium ${
            done
              ? "bg-green-600 text-white"
              : open
                ? "bg-indigo-600 text-white"
                : "bg-muted text-muted-foreground"
          }`}
        >
          {done ? <Check className="size-4" aria-label="Done" /> : n}
        </span>
        <h3 className={`font-medium ${done || open ? "" : "text-muted-foreground"}`}>{title}</h3>
        {action ? <div className="ml-auto">{action}</div> : null}
      </div>
      {open ? <div className="mt-3 space-y-4 text-sm sm:pl-10">{children}</div> : null}
    </li>
  );
}
