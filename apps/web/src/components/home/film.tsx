import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@debrief/ui/components/dialog";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { trackOnce } from "@/lib/analytics";

const SPEEDS = [0.75, 1, 1.25, 1.5, 2];

/** Opens over the page from any link to #film, so watching never loses the visitor's place. */
export function Film() {
  const open = useLocation({ select: (l) => l.hash === "film" });
  const navigate = useNavigate();
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) navigate({ to: "/", replace: true, resetScroll: false });
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="light max-w-stage gap-0 overflow-hidden rounded-panel border-0 bg-night p-0 text-on-brand sm:max-w-stage"
      >
        <DialogTitle className="sr-only">Debrief in 19 seconds</DialogTitle>
        <DialogDescription className="sr-only">
          A short video with captions and on-screen text.
        </DialogDescription>
        <Player />
      </DialogContent>
    </Dialog>
  );
}

function Player() {
  const video = useRef<HTMLVideoElement>(null);
  const [speed, setSpeed] = useState(1);
  useEffect(() => trackOnce("section seen", { name: "demo" }), []);

  function changeSpeed(next: number) {
    setSpeed(next);
    const v = video.current;
    if (!v) return;
    // The default rate also survives the video being replayed.
    v.defaultPlaybackRate = next;
    v.playbackRate = next;
  }

  return (
    <>
      <video
        ref={video}
        className="aspect-video w-full"
        src="/debrief-explainer.mp4"
        poster="/explainer-poster.jpg"
        aria-label="Debrief demo with on-screen text"
        autoPlay
        onEnded={() => trackOnce("demo finished")}
        controls
        playsInline
        onRateChange={(e) => setSpeed(e.currentTarget.playbackRate)}
      >
        <track kind="captions" src="/debrief-explainer.vtt" srcLang="en" label="English" />
      </video>
      <div className="flex items-center justify-between gap-2 p-2 md:p-3">
        <fieldset className="flex rounded-full bg-on-brand/10 p-1">
          <legend className="sr-only">Playback speed</legend>
          {SPEEDS.map((x) => (
            <button
              key={x}
              type="button"
              aria-pressed={x === speed}
              aria-label={`${x} times speed`}
              onClick={() => changeSpeed(x)}
              className={`h-10 min-w-10 rounded-full px-2 text-sm font-medium tabular-nums transition-colors md:min-w-14 ${
                x === speed ? "bg-voice text-night" : "hover:bg-on-brand/10"
              }`}
            >
              {x}×
            </button>
          ))}
        </fieldset>
        <DialogClose
          aria-label="Close the demo"
          className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-on-brand/10"
        >
          <X className="size-5" />
        </DialogClose>
      </div>
    </>
  );
}
