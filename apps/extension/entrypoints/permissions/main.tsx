import "@/assets/tailwind.css";
import { Button } from "@dictai/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@dictai/ui/components/card";
import { CheckCircle2, Mic } from "lucide-react";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { DEFAULT_WEB_URL } from "@/lib/config";
import { micGrantedItem } from "@/lib/state";

/**
 * Offscreen documents can't show permission prompts, so we ask for the mic once here.
 * The grant applies to the whole extension origin, including the offscreen recorder.
 */
function Permissions() {
  const [state, setState] = useState<"idle" | "granted" | "denied">("idle");
  async function request() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      for (const t of stream.getTracks()) t.stop();
      await micGrantedItem.setValue(true);
      setState("granted");
    } catch {
      await micGrantedItem.setValue(false);
      setState("denied");
    }
  }
  return (
    <div className="flex min-h-svh items-center justify-center bg-muted p-6">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Mic className="size-5" /> Allow DictAI to use your microphone
          </CardTitle>
          <CardDescription>
            DictAI records the other participants from the Meet tab. To include your own voice it
            also needs your microphone. Audio is only captured while you are recording.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {state === "granted" ? (
            <>
              <p className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="size-4 text-green-600" /> Microphone enabled. You can close
                this tab.
              </p>
              <Button
                variant="outline"
                onClick={() => chrome.tabs.create({ url: `${DEFAULT_WEB_URL}/extension/connect` })}
              >
                Next: connect your DictAI account
              </Button>
            </>
          ) : (
            <Button onClick={request}>Allow microphone</Button>
          )}
          {state === "denied" ? (
            <p className="text-sm text-destructive">
              Permission was blocked. Allow it from the site settings icon in the address bar, then
              try again. You can still record Meet audio without it.
            </p>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}

if (window.matchMedia("(prefers-color-scheme: dark)").matches) {
  document.documentElement.classList.add("dark");
}
const root = document.getElementById("root");
if (root) createRoot(root).render(<Permissions />);
