import { getMeOptions, getPublicConfigOptions } from "@dictai/api-client";
import { Button } from "@dictai/ui/components/button";
import { Logo, LogoMark } from "@dictai/ui/components/logo";
import { Wave } from "@dictai/ui/components/wave";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Play, Plus } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Features } from "@/components/home/features";
import { Hero } from "@/components/home/hero";
import { InstallGuide } from "@/components/install-guide";
import { REPO_URL } from "@/lib/config";
import { detectDevice, shareSite } from "@/lib/device";

export const Route = createFileRoute("/")({ component: Home });

function useVisitor() {
  const signedIn = useQuery({ ...getMeOptions(), retry: false }).isSuccess;
  const config = useQuery({ ...getPublicConfigOptions(), staleTime: Number.POSITIVE_INFINITY });
  return { signedIn, config: config.data };
}

function Home() {
  const { config } = useVisitor();
  return (
    <div className="light bg-background text-foreground">
      <Nav />
      <main>
        <Hero actions={<Actions film />} />
        <Features />
        <Film />
        <section id="install" className="scroll-mt-12 bg-muted py-24 md:py-36">
          <h2 className="text-title mx-auto mb-5 max-w-4xl px-5 text-center text-balance">
            Set up once. It takes a few minutes.
          </h2>
          <p className="mx-auto mb-12 max-w-xl px-5 text-center text-lg text-pretty text-muted-foreground md:mb-16">
            {config?.chromeStoreUrl
              ? "You need Chrome on a computer."
              : "You need Chrome on a computer. Debrief isn’t in the Chrome Web Store yet, so follow the pictures."}
          </p>
          <InstallGuide config={config} />
        </section>
        <Trust />
        <section className="relative overflow-hidden bg-brand px-5 pt-24 text-center text-white md:pt-36">
          <LogoMark className="mx-auto size-28 md:size-36" />
          <h2 className="text-title mx-auto mt-6 max-w-3xl text-balance">
            Your next meeting could write itself up.
          </h2>
          <div className="mt-9">
            <Actions />
          </div>
          <Wave className="-mx-5 mt-10 h-56 w-[calc(100%+2.5rem)] max-w-none md:h-72" />
        </section>
      </main>
      <footer className="bg-night text-white/70">
        <div className="mx-auto flex max-w-page flex-wrap gap-x-7 gap-y-3 px-5 py-8 text-sm">
          <span className="mr-auto">Debrief by Dheeraj Batra. Not affiliated with Google.</span>
          <Link to="/design" className="hover:text-white">
            Design
          </Link>
          <Link to="/privacy" className="hover:text-white">
            Privacy
          </Link>
          <a href={REPO_URL} className="hover:text-white">
            Source code
          </a>
        </div>
      </footer>
    </div>
  );
}

function Nav() {
  const { signedIn } = useVisitor();
  const [onIndigo, setOnIndigo] = useState(true);
  useEffect(() => {
    const onScroll = () => {
      const hero = document.getElementById("top");
      setOnIndigo(!hero || hero.getBoundingClientRect().bottom > 56);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return (
    <header
      className={`fixed inset-x-0 top-0 z-30 transition-colors duration-300 ${
        onIndigo ? "text-white" : "bg-white/80 backdrop-blur-xl"
      }`}
    >
      <nav className="mx-auto flex h-14 max-w-page items-center gap-6 px-5 text-sm">
        <a href="#top" aria-label="Debrief home" className="mr-auto">
          <Logo />
        </a>
        <a href="#notes" className="hidden hover:underline sm:inline">
          Notes
        </a>
        <a href="#film" className="hidden hover:underline sm:inline">
          Film
        </a>
        <a href="#install" className="hidden hover:underline sm:inline">
          Install
        </a>
        <Button asChild size="sm" variant={onIndigo ? "brand" : "default"}>
          {signedIn ? <Link to="/meetings">Dashboard</Link> : <Link to="/login">Sign in</Link>}
        </Button>
      </nav>
    </header>
  );
}

/** Always sits on indigo. Phones can't run the extension, so they get a way to continue later. */
function Actions({ film }: { film?: boolean }) {
  const { signedIn, config } = useVisitor();
  const [copied, setCopied] = useState(false);
  const phone = detectDevice() === "phone";
  let main: ReactNode;
  if (signedIn) {
    main = (
      <Button asChild size="xl" variant="brand">
        <Link to="/meetings">Open dashboard</Link>
      </Button>
    );
  } else if (phone) {
    main = (
      <Button size="xl" variant="brand" onClick={async () => setCopied(await shareSite())}>
        {copied ? "Link copied" : "Send to my computer"}
      </Button>
    );
  } else {
    main = (
      <Button asChild size="xl" variant="brand">
        <a href={config?.chromeStoreUrl ?? "#install"}>Add to Chrome</a>
      </Button>
    );
  }
  return (
    <>
      <div className="flex flex-wrap justify-center gap-3">
        {main}
        {film ? (
          <Button asChild size="xl" variant="brand-outline">
            <a href="#film">Watch the film</a>
          </Button>
        ) : null}
      </div>
      <p className="mt-4 text-sm text-white/85">
        {config?.minutesPerUser
          ? `${config.minutesPerUser} minutes of recording free. No card needed.`
          : "For Chrome on a computer."}
      </p>
    </>
  );
}

const SPEEDS = [0.75, 1, 1.25, 1.5, 2];

function Film() {
  const video = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);
  const [speed, setSpeed] = useState(1);

  function changeSpeed(next: number) {
    setSpeed(next);
    const v = video.current;
    if (!v) return;
    // The default rate also survives the video loading or being replayed.
    v.defaultPlaybackRate = next;
    v.playbackRate = next;
  }
  return (
    <section id="film" className="scroll-mt-12 bg-night px-4 py-24 text-white md:py-36">
      <h2 className="text-title mx-auto max-w-4xl text-center text-balance">
        See how it works in 19 seconds.
      </h2>
      <div className="relative mx-auto mt-12 max-w-stage overflow-hidden rounded-panel md:mt-16">
        <video
          ref={video}
          className="aspect-video w-full bg-night"
          src="/debrief-explainer.mp4"
          poster="/explainer-poster.jpg"
          aria-label="Debrief film with on-screen text"
          controls={started}
          onPlay={() => setStarted(true)}
          onRateChange={(e) => setSpeed(e.currentTarget.playbackRate)}
          playsInline
          preload="none"
        >
          <track kind="captions" src="/debrief-explainer.vtt" srcLang="en" label="English" />
        </video>
        {started ? null : (
          <button
            type="button"
            aria-label="Play the film"
            onClick={() => video.current?.play()}
            className="group absolute inset-0 grid place-items-center"
          >
            <span className="grid size-20 place-items-center rounded-full bg-voice text-night transition-transform duration-300 group-hover:scale-110 md:size-28">
              <Play className="size-8 translate-x-0.5 fill-current md:size-11" />
            </span>
          </button>
        )}
      </div>
      <fieldset className="mt-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
        <legend className="sr-only">Playback speed</legend>
        <span aria-hidden="true" className="text-sm text-on-brand/75">
          Speed
        </span>
        <div className="flex rounded-full bg-on-brand/10 p-1">
          {SPEEDS.map((x) => (
            <button
              key={x}
              type="button"
              aria-pressed={x === speed}
              aria-label={`${x} times speed`}
              onClick={() => changeSpeed(x)}
              className={`h-10 min-w-12 rounded-full px-3 text-sm font-medium tabular-nums transition-colors ${
                x === speed ? "bg-voice text-night" : "hover:bg-on-brand/10"
              }`}
            >
              {x}×
            </button>
          ))}
        </div>
      </fieldset>
    </section>
  );
}

const QUESTIONS: { q: string; a: ReactNode }[] = [
  {
    q: "Will people see a bot in the call?",
    a: "No. Debrief records from your own browser. That also means others can’t tell you’re recording, so always ask them first.",
  },
  {
    q: "Where does my recording go?",
    a: (
      <>
        Into your private Debrief account. AssemblyAI processes the audio to write the transcript
        and notes. You can delete a meeting from Debrief at any time.{" "}
        <Link to="/privacy" className="text-primary underline underline-offset-4">
          Read the privacy policy
        </Link>
      </>
    ),
  },
  {
    q: "How does it know people’s names?",
    a: "It tells voices apart and labels each one. You can change a label to the person’s real name.",
  },
  {
    q: "Does it work with Zoom or Teams?",
    a: "Not today. Debrief works with Google Meet in Chrome on a computer.",
  },
  {
    q: "Can I see how it’s built?",
    a: (
      <>
        Yes, it’s open source under the MIT licence.{" "}
        <a href={REPO_URL} className="text-primary underline underline-offset-4">
          Read the code on GitHub
        </a>
      </>
    ),
  },
];

function Trust() {
  return (
    <section className="mx-auto grid max-w-page gap-14 px-5 py-24 md:py-36 lg:grid-cols-2 lg:gap-20">
      <div>
        <h2 className="text-title text-balance">It only records when you say so.</h2>
        <p className="mt-6 max-w-md text-lg text-pretty text-muted-foreground">
          Recording starts when you press Record or use its shortcut. It ends when you press Stop or
          leave the call. Nothing runs in between.
        </p>
      </div>
      <div className="divide-y">
        {QUESTIONS.map((x) => (
          <details key={x.q} className="group py-5 first:pt-0">
            <summary className="flex cursor-pointer list-none items-center gap-4 text-lg font-medium [&::-webkit-details-marker]:hidden">
              <span className="flex-1">{x.q}</span>
              <Plus className="size-5 shrink-0 text-primary transition-transform duration-300 group-open:rotate-45" />
            </summary>
            <p className="mt-3 pr-9 text-pretty text-muted-foreground">{x.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
