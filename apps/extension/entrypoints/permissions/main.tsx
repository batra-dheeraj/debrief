import "@/assets/tailwind.css";
import { Button } from "@debrief/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@debrief/ui/components/card";
import { CheckCircle2, Mic, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { count } from "@/lib/analytics";
import { DEFAULT_WEB_URL } from "@/lib/config";
import { consentItem, micGrantedItem } from "@/lib/state";
import { useStorageItem } from "@/lib/use-storage";

/** Shown before anything is recorded: what is captured, where it goes, and an explicit agreement. */
function Consent() {
  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ShieldCheck className="size-5" /> Before you record with Debrief
        </CardTitle>
        <CardDescription>Please read what happens to your meeting data.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <ul className="list-disc space-y-2 pl-5">
          <li>
            When you press Record, Debrief captures the audio of the Google Meet tab and, if you
            allow it, your microphone.
          </li>
          <li>
            It also saves the meeting title, code and the participant names shown in the call.
          </li>
          <li>
            When recording stops, this is uploaded to your Debrief account. AssemblyAI processes the
            audio to create the transcript and notes.
          </li>
          <li>
            Debrief counts the steps you take in it, such as opening it or stopping a recording, to
            find out what needs fixing. It never counts what is said, or any names.
          </li>
          <li>You must tell everyone in the call, and get their consent, before you record.</li>
        </ul>
        <Button
          className="w-full"
          onClick={async () => {
            await consentItem.setValue(true);
            await count("extension agreed");
          }}
        >
          I agree
        </Button>
        <p className="text-center text-xs text-muted-foreground">
          <a
            className="underline"
            href={`${DEFAULT_WEB_URL}/privacy`}
            target="_blank"
            rel="noreferrer"
          >
            Read the privacy policy
          </a>
          . To decline, close this tab. Nothing will be recorded.
        </p>
      </CardContent>
    </Card>
  );
}

/**
 * Offscreen documents can't show permission prompts, so we ask for the mic once here.
 * The grant applies to the whole extension origin, including the offscreen recorder.
 */
function Microphone() {
  const [state, setState] = useState<"idle" | "granted" | "denied">("idle");
  async function request() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      for (const t of stream.getTracks()) t.stop();
      await micGrantedItem.setValue(true);
      setState("granted");
      void count("microphone allowed");
    } catch {
      await micGrantedItem.setValue(false);
      setState("denied");
      void count("microphone blocked");
    }
  }
  const connect = (
    <Button
      variant="outline"
      onClick={() => chrome.tabs.create({ url: `${DEFAULT_WEB_URL}/extension/connect` })}
    >
      Next: connect your Debrief account
    </Button>
  );
  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Mic className="size-5" /> Allow Debrief to use your microphone
        </CardTitle>
        <CardDescription>
          Debrief records the other participants from the Meet tab. To include your own voice it
          also needs your microphone. Audio is only captured while you are recording.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {state === "granted" ? (
          <>
            <p className="flex items-center gap-2 font-medium">
              <CheckCircle2 className="size-4 text-success" /> Microphone enabled. You can close
              this tab.
            </p>
            {connect}
          </>
        ) : (
          <Button onClick={request}>Allow microphone</Button>
        )}
        {state === "denied" ? (
          <>
            <p className="text-sm text-destructive">
              Permission was blocked. Allow it from the site settings icon in the address bar, then
              try again. You can still record Meet audio without it.
            </p>
            {connect}
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}

function Welcome() {
  const consented = useStorageItem(consentItem);
  return (
    <div className="flex min-h-svh items-center justify-center bg-muted p-6">
      {consented === undefined ? null : consented ? <Microphone /> : <Consent />}
    </div>
  );
}

if (window.matchMedia("(prefers-color-scheme: dark)").matches) {
  document.documentElement.classList.add("dark");
}
const root = document.getElementById("root");
if (root) createRoot(root).render(<Welcome />);
