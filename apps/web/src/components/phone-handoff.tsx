import { Button } from "@debrief/ui/components/button";
import { Check, Copy, Mail, Share2 } from "lucide-react";
import { useState } from "react";
import { clicks } from "@/lib/analytics";
import { copyLink, shareLink } from "@/lib/device";

/** Phones can't run Chrome extensions, so this carries people over to their computer. */
export function PhoneHandoff({ path = "", signedIn }: { path?: string; signedIn?: boolean }) {
  const [sent, setSent] = useState<"shared" | "copied" | null>(null);
  const url = window.location.origin + path;
  const mail = `mailto:?subject=${encodeURIComponent("Set up Debrief on my computer")}&body=${encodeURIComponent(`Open this in Chrome on your computer:\n${url}`)}`;
  const steps = [
    "Open the link in Chrome on your computer.",
    signedIn ? "Sign in with the same account." : "Click Add to Chrome, then create your account.",
    "Follow the steps there, then record your first Google Meet call.",
  ];
  return (
    <div className="rounded-panel bg-card p-6 text-left text-card-foreground">
      <h3 className="text-2xl leading-tight font-semibold tracking-tight text-balance">
        Finish on your computer
      </h3>
      <p className="mt-2 text-pretty text-muted-foreground">
        Phones and tablets can’t run Chrome extensions. Send yourself the link and pick up there.
      </p>
      <div className="mt-5 grid grid-cols-2 gap-2">
        {"share" in navigator ? (
          <Button
            {...clicks("phone share link")}
            size="lg"
            className="col-span-2"
            onClick={async () => {
              if (await shareLink(url)) setSent("shared");
            }}
          >
            <Share2 /> Send me the link
          </Button>
        ) : null}
        <Button asChild size="lg" variant="outline">
          <a {...clicks("phone email link")} href={mail}>
            <Mail /> Email it
          </a>
        </Button>
        <Button
          {...clicks("phone copy link")}
          size="lg"
          variant="outline"
          onClick={async () => {
            if (await copyLink(url)) setSent("copied");
          }}
        >
          {sent === "copied" ? <Check /> : <Copy />} {sent === "copied" ? "Copied" : "Copy link"}
        </Button>
      </div>
      <p className="mt-3 text-sm text-muted-foreground">
        Or type this on your computer:
        <strong className="block font-medium wrap-anywhere text-foreground select-all">
          {url.replace(/^https?:\/\//, "")}
        </strong>
      </p>
      <div className="mt-6 border-t pt-5">
        <p className="font-medium" aria-live="polite">
          {sent === "shared"
            ? "Link sent. Next:"
            : sent === "copied"
              ? "Copied. Paste it in a message to yourself, then:"
              : "What happens next"}
        </p>
        <ol className="mt-3 space-y-3">
          {steps.map((s, i) => (
            <li key={s} className="flex gap-3">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-voice text-sm font-medium text-night">
                {i + 1}
              </span>
              <span className="pt-0.5 text-pretty">{s}</span>
            </li>
          ))}
        </ol>
        <p className="mt-5 text-sm text-pretty text-muted-foreground">
          Once a meeting is recorded, you can read its notes on this phone too.
        </p>
      </div>
    </div>
  );
}
