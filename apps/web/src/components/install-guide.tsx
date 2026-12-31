import type { PublicConfig } from "@debrief/api-client";
import { Button } from "@debrief/ui/components/button";
import { LogoMark } from "@debrief/ui/components/logo";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileArchive,
  Folder,
} from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { clicks, track, trackOnce } from "@/lib/analytics";

const STEPS = {
  Add: "guide add",
  Download: "guide download",
  Extensions: "guide extensions",
  Load: "guide load",
  Agree: "guide agree",
  Connect: "guide connect",
  Record: "guide record",
} as const;
type Slide = { tab: keyof typeof STEPS; title: string; body: ReactNode; picture: ReactNode };

/** A screenshot in a browser frame. `spot` is where to click, in % of the picture. */
function Screen({
  src,
  alt,
  url,
  spot,
}: {
  src: string;
  alt: string;
  url: string;
  spot?: { x: number; y: number; w: number; h: number };
}) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 items-center gap-1.5 bg-night-raised px-3 py-2">
        {[1, 2, 3].map((d) => (
          <span key={d} className="size-2 rounded-full bg-white/25" />
        ))}
        <span className="mx-auto max-w-[70%] min-w-0 truncate rounded-full bg-white/10 px-4 py-0.5 text-xs text-white/80">
          {url}
        </span>
      </div>
      <div className="relative">
        <img src={src} alt={alt} className="w-full" loading="lazy" />
        {spot ? (
          <span
            aria-hidden="true"
            className="spot absolute rounded-full border-[3px] border-voice"
            style={{
              left: `${spot.x}%`,
              top: `${spot.y}%`,
              width: `${spot.w}%`,
              height: `${spot.h}%`,
            }}
          />
        ) : null}
      </div>
    </div>
  );
}

function CopyAddress() {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      {...clicks("guide copy address")}
      variant="outline"
      onClick={async () => {
        await navigator.clipboard.writeText("chrome://extensions");
        setCopied(true);
      }}
    >
      {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy address"}
    </Button>
  );
}

const SITE = "debrief-notes.up.railway.app";

function slidesFor(config: PublicConfig | undefined, part: "all" | "install"): Slide[] {
  const start: Slide[] = config?.chromeStoreUrl
    ? [
        {
          tab: "Add",
          title: "Add Debrief to Chrome",
          body: (
            <>
              <p>Choose Add to Chrome on the store page, then confirm.</p>
              <Button asChild size="lg">
                <a
                  {...clicks("guide add")}
                  href={config.chromeStoreUrl}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => void track("install clicked")}
                >
                  Add to Chrome
                </a>
              </Button>
            </>
          ),
          picture: (
            <div className="grid h-full place-items-center bg-voice">
              <LogoMark className="size-2/5" />
            </div>
          ),
        },
      ]
    : [
        {
          tab: "Download",
          title: "Download and unzip",
          body: (
            <>
              <p>
                Double-click the file to unzip it. Keep the folder somewhere safe, because Chrome
                runs Debrief from there.
              </p>
              {config?.extensionDownload ? (
                <Button asChild size="lg">
                  <a
                    {...clicks("guide download")}
                    href="/downloads/debrief-extension.zip"
                    download
                    onClick={() => void track("install clicked")}
                  >
                    <Download /> Download Debrief
                  </a>
                </Button>
              ) : null}
            </>
          ),
          picture: (
            <div className="flex h-full items-center justify-center gap-[6%] bg-brand text-white">
              <div className="flex flex-col items-center gap-3 text-xs sm:text-sm">
                <FileArchive className="size-16 stroke-1 sm:size-28" />
                debrief-extension.zip
              </div>
              <ChevronRight className="size-8 text-voice sm:size-12" />
              <div className="flex flex-col items-center gap-3 text-xs sm:text-sm">
                <Folder className="size-16 fill-voice stroke-voice stroke-1 sm:size-28" />
                debrief-extension
              </div>
            </div>
          ),
        },
        {
          tab: "Extensions",
          title: "Turn on Developer mode",
          body: (
            <>
              <p>
                Paste <strong>chrome://extensions</strong> into a new tab. The switch is at the top
                right.
              </p>
              <CopyAddress />
            </>
          ),
          picture: (
            <Screen
              src="/guide/developer-mode.png"
              alt="Chrome’s Extensions page with the Developer mode switch at the top right"
              url="chrome://extensions"
              spot={{ x: 81.8, y: 1.3, w: 17.8, h: 7 }}
            />
          ),
        },
        {
          tab: "Load",
          title: "Load the folder",
          body: (
            <p>
              Click <strong>Load unpacked</strong> and choose the debrief-extension folder. Debrief
              appears in your list.
            </p>
          ),
          picture: (
            <Screen
              src="/guide/load-unpacked.png"
              alt="Chrome’s Extensions page with the Load unpacked button and Debrief in the list"
              url="chrome://extensions"
              spot={{ x: 1.4, y: 10, w: 16, h: 9 }}
            />
          ),
        },
      ];
  const agree: Slide = {
    tab: "Agree",
    title: "Agree, and allow your microphone",
    body: (
      <p>
        A Debrief tab opens by itself. Read the notice, choose <strong>I agree</strong>, then allow
        the microphone so your own voice is in the notes.
      </p>
    ),
    picture: (
      <Screen
        src="/guide/agree.png"
        alt="Debrief’s notice about what it records, with an I agree button"
        url="Debrief: Meeting Recorder"
      />
    ),
  };
  if (part === "install") return [...start, agree];
  return [
    ...start,
    agree,
    {
      tab: "Connect",
      title: "Connect your account",
      body: (
        <p>
          Create your free account, then click <strong>Connect extension</strong>. Your recordings
          are saved there.
        </p>
      ),
      picture: (
        <Screen
          src="/guide/connect.png"
          alt="Debrief’s setup page with the Connect extension button"
          url={`${SITE}/extension/connect`}
        />
      ),
    },
    {
      tab: "Record",
      title: "Press Record",
      body: (
        <p>
          In a Google Meet call, tell everyone, then click the Debrief icon at the top right of
          Chrome. Can’t see it? Look under the puzzle piece.
        </p>
      ),
      picture: (
        <div className="relative h-full bg-night">
          <div className="absolute inset-x-[5%] top-[14%] bottom-[12%] flex gap-[3%]">
            {[
              { n: "Maya", c: "bg-speaker-1" },
              { n: "Leo", c: "bg-speaker-2" },
            ].map((x) => (
              <div key={x.n} className="grid flex-1 place-items-center rounded-2xl bg-night-raised">
                <span
                  className={`grid aspect-square w-1/3 place-items-center rounded-full text-xl font-semibold text-night sm:text-4xl ${x.c}`}
                >
                  {x.n[0]}
                </span>
              </div>
            ))}
          </div>
          <img
            src="/guide/popup.png"
            alt="The Debrief popup with the Record with Debrief button"
            loading="lazy"
            className="absolute top-[5%] right-[3%] w-[46%] rounded-xl shadow-2xl"
          />
        </div>
      ),
    },
  ];
}

/** Step-by-step pictures. Swipe, use the arrows, or jump to a step by name. */
export function InstallGuide({
  config,
  part = "all",
}: {
  config: PublicConfig | undefined;
  part?: "all" | "install";
}) {
  const track = useRef<HTMLUListElement>(null);
  const [active, setActive] = useState(0);
  const slides = slidesFor(config, part);
  const wide = part === "all";

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const onScroll = () => {
      const items = [...el.children] as HTMLElement[];
      const middle = el.scrollLeft + el.clientWidth / 2;
      const gap = (x: HTMLElement) => Math.abs(x.offsetLeft + x.offsetWidth / 2 - middle);
      setActive(items.reduce((best, x, i) => (gap(x) < gap(items[best] ?? x) ? i : best), 0));
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  // The first step shows by itself, so only the later ones say that someone is reading on.
  const reached = active > 0 ? slides[active]?.tab : undefined;
  useEffect(() => {
    if (reached) trackOnce("guide step seen", { name: STEPS[reached] });
  }, [reached]);

  function go(i: number) {
    const el = track.current;
    const item = el?.children[i] as HTMLElement | undefined;
    if (!el || !item) return;
    el.scrollTo({
      left: item.offsetLeft - (el.clientWidth - item.offsetWidth) / 2,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  }

  return (
    <section aria-label="How to install Debrief">
      <ul
        ref={track}
        className={`no-scrollbar relative flex snap-x snap-mandatory gap-4 overflow-x-auto md:gap-6 ${
          wide ? "px-[max(1.25rem,calc((100vw-var(--stage))/2))]" : ""
        }`}
      >
        {slides.map((s, i) => (
          <li
            key={s.title}
            aria-label={`Step ${i + 1} of ${slides.length}`}
            // Off-screen steps can't be tabbed into, so focus never lands somewhere unseen.
            inert={i !== active}
            className={`shrink-0 snap-center overflow-hidden rounded-panel transition-opacity duration-500 ${
              wide
                ? "w-full max-w-stage bg-white text-foreground md:grid md:grid-cols-[1.75fr_1fr]"
                : "w-full bg-muted"
            } ${i === active ? "" : "opacity-40"}`}
          >
            <div className="aspect-[16/10.6] overflow-hidden bg-night">{s.picture}</div>
            <div
              className={`flex flex-col items-start gap-4 ${wide ? "p-6 md:justify-center md:p-9" : "p-5 text-sm"}`}
            >
              <h3
                className={
                  wide
                    ? "text-2xl leading-tight font-semibold tracking-tight text-balance md:text-3xl"
                    : "text-base font-semibold"
                }
              >
                {i + 1}. {s.title}
              </h3>
              <div className="flex flex-col items-start gap-4 text-pretty text-muted-foreground [&_strong]:font-medium [&_strong]:text-foreground">
                {s.body}
              </div>
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-5 flex items-center justify-center gap-2 px-4">
        <Button
          variant="outline"
          className="text-foreground"
          size="icon"
          aria-label="Previous step"
          disabled={active === 0}
          onClick={() => go(active - 1)}
        >
          <ChevronLeft />
        </Button>
        <ol className="flex rounded-full bg-secondary p-1 text-foreground">
          {slides.map((s, i) => (
            <li key={s.tab}>
              <button
                type="button"
                aria-label={`Step ${i + 1}: ${s.title}`}
                aria-current={i === active ? "step" : undefined}
                onClick={() => go(i)}
                className={`h-8 min-w-8 rounded-full px-2 text-sm font-medium transition-colors ${wide ? "md:px-4" : ""} ${
                  i === active ? "bg-primary text-primary-foreground" : "hover:bg-white/60"
                }`}
              >
                {wide ? (
                  <>
                    <span className="md:hidden">{i + 1}</span>
                    <span className="hidden md:inline">{s.tab}</span>
                  </>
                ) : (
                  i + 1
                )}
              </button>
            </li>
          ))}
        </ol>
        <Button
          variant="outline"
          className="text-foreground"
          size="icon"
          aria-label="Next step"
          disabled={active === slides.length - 1}
          onClick={() => go(active + 1)}
        >
          <ChevronRight />
        </Button>
      </div>
    </section>
  );
}
