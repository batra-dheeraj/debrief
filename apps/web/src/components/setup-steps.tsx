import {
  createExtensionTokenMutation,
  errorMessage,
  getPublicConfigOptions,
  getStatsOptions,
  type PublicConfig,
} from "@debrief/api-client";
import { Button } from "@debrief/ui/components/button";
import { useMutation, useQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { Check, ExternalLink } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { clicks, track, trackOnce } from "@/lib/analytics";
import { API_URL } from "@/lib/config";
import { copyLink, detectDevice } from "@/lib/device";
import { detectExtension, sendTokenToExtension } from "@/lib/extension-bridge";
import { InstallGuide } from "./install-guide";
import { OwnKeyOffer } from "./notices";
import { PageTitle } from "./page";
import { PhoneHandoff } from "./phone-handoff";

const app = getRouteApi("/_app");
const NO_ANSWER = "The extension did not respond. Reload this page and try again.";
type StepName =
  "step install" | "step connect" | "step record" | "step use a computer" | "step use chrome";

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
    meta: { inlineError: true },
    onSuccess: async (res) => {
      const ok = await sendTokenToExtension(res.token, API_URL);
      if (!ok) throw new Error(NO_ANSWER);
      localStorage.setItem(connectedKey, "1");
      setConnected(true);
      void track("connection worked");
    },
    onError: (err) => {
      const extension = errorMessage(err) === NO_ANSWER;
      void track("connection failed", {
        reason: extension ? "no answer from extension" : "no answer from debrief",
      });
    },
  });

  const installed = !!detected.data;
  const recorded = (stats.data?.totalMeetings ?? 0) > 0;
  const linked = installed && connected;
  const device = detectDevice();

  useEffect(() => trackOnce("setup opened"), []);
  const looked = detected.isSuccess;
  useEffect(() => {
    if (looked && device !== "phone") {
      trackOnce(installed ? "extension found" : "extension not found");
    }
  }, [looked, installed, device]);
  useStepCount(
    device === "phone"
      ? "step use a computer"
      : device !== "chrome"
        ? "step use chrome"
        : !looked || !stats.data || recorded
          ? null
          : !installed
            ? "step install"
            : !connected
              ? "step connect"
              : "step record",
  );

  if (device === "phone") {
    return (
      <div className="space-y-6">
        <div className="space-y-2">
          <PageTitle>{title}</PageTitle>
          <p className="text-muted-foreground">Your account is ready.</p>
        </div>
        {recorded ? (
          <Button asChild size="lg">
            <Link {...clicks("see meetings")} to="/meetings">
              See your meetings
            </Link>
          </Button>
        ) : null}
        <div className="rounded-panel border">
          <PhoneHandoff path="/extension/connect" signedIn />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <PageTitle>{title}</PageTitle>
        <p className="text-muted-foreground">Three steps to your first meeting notes.</p>
      </div>
      {device === "chrome" ? null : <WrongBrowser />}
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
                {...clicks("reconnect extension")}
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
          <Button
            {...clicks("connect extension")}
            disabled={connect.isPending}
            onClick={() => connect.mutate({})}
          >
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
            <a
              {...clicks("start test call")}
              href="https://meet.new"
              target="_blank"
              rel="noreferrer"
            >
              Start a test call <ExternalLink />
            </a>
          </Button>
        </Step>
      </ol>
      {recorded ? (
        <Button asChild>
          <Link {...clicks("see meetings")} to="/meetings">
            See your meetings
          </Link>
        </Button>
      ) : null}
      <OwnKeyOffer stats={stats.data} />
      <p className="text-sm text-muted-foreground">
        Recording laws differ by country and state. Get everyone’s consent before you record.
      </p>
    </div>
  );
}

const SLOW_MS = 60_000;

/** Counts the step someone is on, and again if they are still on it after a minute of looking. */
function useStepCount(name: StepName | null) {
  useEffect(() => {
    if (!name) return;
    trackOnce("setup step seen", { name });
    let looked = 0;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") looked += 1000;
      if (looked < SLOW_MS) return;
      trackOnce("setup step slow", { name });
      clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [name]);
}

function Install({ config }: { config: PublicConfig | undefined }) {
  const reload = (
    <Button {...clicks("installed it")} variant="outline" onClick={() => window.location.reload()}>
      I’ve installed it
    </Button>
  );
  return (
    <>
      <InstallGuide config={config} part="install" />
      {reload}
    </>
  );
}

function WrongBrowser() {
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-3 rounded-2xl bg-muted p-4 text-sm">
      <p>
        <strong>Open this page in Chrome.</strong> Debrief records from Chrome on a computer. Your
        account is ready, so just sign in there.
      </p>
      <Button
        {...clicks("copy setup link")}
        size="sm"
        variant="outline"
        onClick={async () => setCopied(await copyLink(window.location.href))}
      >
        {copied ? "Link copied" : "Copy link"}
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
    <li className={`rounded-2xl p-4 ${open ? "border bg-card" : "bg-muted/60"}`}>
      <div className="flex min-h-8 items-center gap-3">
        <span
          className={`grid size-7 shrink-0 place-items-center rounded-full text-sm font-medium ${
            done
              ? "bg-voice text-night"
              : open
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-muted-foreground"
          }`}
        >
          {done ? <Check className="size-4" aria-label="Done" /> : n}
        </span>
        <h2 className={`font-medium ${done || open ? "" : "text-muted-foreground"}`}>{title}</h2>
        {action ? <div className="ml-auto">{action}</div> : null}
      </div>
      {open ? <div className="mt-4 space-y-4 text-sm">{children}</div> : null}
    </li>
  );
}
