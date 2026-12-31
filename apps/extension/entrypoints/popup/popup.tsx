import { Button } from "@debrief/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@debrief/ui/components/card";
import { Logo } from "@debrief/ui/components/logo";
import { CircleStop, ExternalLink, Loader2, Mic, MicOff, RotateCcw, X } from "lucide-react";
import { useEffect, useState } from "react";
import { count } from "@/lib/analytics";
import { DEFAULT_WEB_URL } from "@/lib/config";
import { meetCodeFromUrl } from "@/lib/meet";
import type { BackgroundMessage } from "@/lib/messages";
import {
  authItem,
  consentItem,
  micGrantedItem,
  pendingUploadsItem,
  recordingItem,
} from "@/lib/state";
import { send, useElapsed, useStorageItem } from "@/lib/use-storage";

const sendBg = (m: BackgroundMessage) => send(m);
const openTab = (url: string) => chrome.tabs.create({ url });

export function Popup() {
  const auth = useStorageItem(authItem);
  const recording = useStorageItem(recordingItem);
  const pending = useStorageItem(pendingUploadsItem) ?? [];
  const consented = useStorageItem(consentItem);
  const micGranted = useStorageItem(micGrantedItem);
  const [tab, setTab] = useState<chrome.tabs.Tab>();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const elapsed = useElapsed(recording?.phase === "recording" ? recording.startedAt : undefined);
  const webUrl = auth?.webUrl ?? DEFAULT_WEB_URL;

  useEffect(() => {
    void count("popup opened");
    chrome.tabs.query({ active: true, currentWindow: true }).then(([t]) => setTab(t));
  }, []);
  const meetCode = meetCodeFromUrl(tab?.url);

  async function run(msg: BackgroundMessage) {
    setBusy(true);
    setError(null);
    const res = await sendBg(msg);
    setBusy(false);
    if (!res.ok) setError(res.error ?? "Something went wrong");
  }

  return (
    <div className="w-80 bg-background p-3 text-foreground">
      <div className="mb-3 flex items-center justify-between">
        <Logo className="text-base" />
        <Button variant="ghost" size="sm" onClick={() => openTab(`${webUrl}/meetings`)}>
          Dashboard <ExternalLink />
        </Button>
      </div>

      {auth === undefined || consented === undefined ? null : !consented ? (
        <Card className="gap-3 py-4">
          <CardHeader className="px-4">
            <CardTitle className="text-base">Before you record</CardTitle>
            <CardDescription>Review how Debrief handles your meeting data.</CardDescription>
          </CardHeader>
          <CardContent className="px-4">
            <Button
              className="w-full"
              onClick={() => openTab(chrome.runtime.getURL("/permissions.html"))}
            >
              Review and agree
            </Button>
          </CardContent>
        </Card>
      ) : !auth ? (
        <Card className="gap-3 py-4">
          <CardHeader className="px-4">
            <CardTitle className="text-base">Connect your account</CardTitle>
            <CardDescription>Sign in to Debrief and link this extension.</CardDescription>
          </CardHeader>
          <CardContent className="px-4">
            <Button
              className="w-full"
              onClick={() => {
                void count("popup clicked", undefined, "popup connect");
                openTab(`${webUrl}/extension/connect`);
              }}
            >
              Connect
            </Button>
          </CardContent>
        </Card>
      ) : recording?.phase === "recording" ? (
        <Card className="gap-3 py-4">
          <CardHeader className="px-4">
            <CardTitle className="flex items-center gap-2 text-base">
              <span className="size-2.5 animate-pulse rounded-full bg-destructive" /> Recording{" "}
              {elapsed}
            </CardTitle>
            <CardDescription className="flex items-center gap-1">
              {recording.micEnabled ? (
                <Mic className="size-3.5" />
              ) : (
                <MicOff className="size-3.5" />
              )}
              {recording.micEnabled ? "Meet audio + your microphone" : "Meet audio only"}
            </CardDescription>
          </CardHeader>
          <CardContent className="px-4">
            <Button
              variant="destructive"
              className="w-full"
              disabled={busy}
              onClick={() => run({ type: "stop-recording" })}
            >
              <CircleStop /> Stop & generate notes
            </Button>
          </CardContent>
        </Card>
      ) : recording?.phase === "uploading" ? (
        <Card className="py-4">
          <CardContent className="flex items-center gap-2 px-4 text-sm">
            <Loader2 className="size-4 animate-spin" /> Uploading recording…
          </CardContent>
        </Card>
      ) : (
        <Card className="gap-3 py-4">
          <CardHeader className="px-4">
            <CardTitle className="text-base">
              {meetCode ? `Meet: ${meetCode}` : "No Meet call in this tab"}
            </CardTitle>
            <CardDescription>
              {meetCode
                ? "Let everyone know the call is being recorded."
                : "Open a Google Meet call, then click Record."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 px-4">
            <Button
              className="w-full"
              disabled={!meetCode || !tab?.id || busy}
              onClick={() => {
                void count("popup clicked", undefined, "popup record");
                if (tab?.id) void run({ type: "start-recording", tabId: tab.id });
              }}
            >
              {busy ? (
                <Loader2 className="animate-spin" />
              ) : (
                <span className="size-2.5 rounded-full bg-voice" />
              )}
              Record with Debrief
            </Button>
            {!micGranted ? (
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                onClick={() => {
                  void count("popup clicked", undefined, "popup allow microphone");
                  openTab(chrome.runtime.getURL("/permissions.html"));
                }}
              >
                <Mic /> Allow microphone (to capture your voice)
              </Button>
            ) : null}
            <p className="text-center text-xs text-muted-foreground">Shortcut: Alt+Shift+R</p>
          </CardContent>
        </Card>
      )}

      {error ? <p className="mt-2 text-sm text-destructive">{error}</p> : null}

      {pending.length > 0 ? (
        <div className="mt-3 space-y-2">
          <p className="text-xs font-medium text-muted-foreground">Uploads that need attention</p>
          {pending.map((p) => (
            <div
              key={p.meetingId}
              className="flex items-center gap-2 rounded-md border p-2 text-xs"
            >
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{new Date(p.at).toLocaleString()}</div>
                <div className="truncate text-destructive">{p.error}</div>
              </div>
              <Button
                size="icon"
                variant="ghost"
                title="Retry upload"
                onClick={() => run({ type: "retry-upload", meetingId: p.meetingId })}
              >
                <RotateCcw />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                title="Dismiss"
                onClick={() => run({ type: "dismiss-upload", meetingId: p.meetingId })}
              >
                <X />
              </Button>
            </div>
          ))}
        </div>
      ) : null}

      {auth ? (
        <button
          type="button"
          className="mt-3 w-full text-center text-xs text-muted-foreground hover:underline"
          onClick={() => run({ type: "disconnect" })}
        >
          Disconnect account
        </button>
      ) : null}
    </div>
  );
}
