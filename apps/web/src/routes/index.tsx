import { getMeOptions, getPublicConfigOptions } from "@debrief/api-client";
import { Button } from "@debrief/ui/components/button";
import { Logo } from "@debrief/ui/components/logo";
import { Wave } from "@debrief/ui/components/wave";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { type ComponentProps, type ReactNode, useEffect, useState } from "react";
import { Features } from "@/components/home/features";
import { Film } from "@/components/home/film";
import { Hero } from "@/components/home/hero";
import { InstallGuide } from "@/components/install-guide";
import { PhoneHandoff } from "@/components/phone-handoff";
import { REPO_URL } from "@/lib/config";
import { detectDevice } from "@/lib/device";

export const Route = createFileRoute("/")({ component: Home });

function useVisitor() {
  const signedIn = useQuery({ ...getMeOptions(), retry: false }).isSuccess;
  const config = useQuery({ ...getPublicConfigOptions(), staleTime: Number.POSITIVE_INFINITY });
  return { signedIn, config: config.data };
}

function Home() {
  const { config } = useVisitor();
  const phone = detectDevice() === "phone";
  return (
    <div className="light bg-background text-foreground">
      <Nav />
      <main>
        <Hero actions={<Actions />} />
        <Features />
        <Trust minutes={config?.minutesPerUser} />
        <section
          id="install"
          className="scroll-mt-12 overflow-hidden bg-brand pt-20 text-on-brand md:pt-28"
        >
          <h2 className="text-title mx-auto max-w-3xl px-5 text-center text-balance">
            Your next meeting could write itself up.
          </h2>
          <p className="mx-auto mt-5 mb-10 max-w-xl px-5 text-center text-lg text-balance text-on-brand/85 md:mb-14">
            {phone
              ? "Setup happens on a computer, and only once."
              : config?.chromeStoreUrl
                ? "Four steps, a few minutes, only once. You need Chrome on a computer."
                : "You need Chrome on a computer. Debrief isn’t in the Chrome Web Store yet, so follow the pictures."}
          </p>
          {phone ? (
            <div className="px-4">
              <PhoneHandoff />
            </div>
          ) : (
            <InstallGuide config={config} />
          )}
          <Wave className="mt-10 h-40 w-full max-w-none md:h-56" />
        </section>
      </main>
      <Film />
      <footer className="bg-night text-white/70">
        <div className="mx-auto flex max-w-page flex-wrap gap-x-7 gap-y-3 px-5 py-8 text-sm">
          <span className="mr-auto">Debrief by Dheeraj Batra. Not affiliated with Google.</span>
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

/** Opens the store beside this page, so the steps stay within reach. */
function AddLink({ url, ...props }: { url?: string | null } & ComponentProps<"a">) {
  return (
    <a
      {...props}
      {...(url ? { href: url, target: "_blank", rel: "noreferrer" } : { href: "#install" })}
    >
      Add to Chrome
    </a>
  );
}

function Nav() {
  const { signedIn, config } = useVisitor();
  const phone = detectDevice() === "phone";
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
        <a href="#notes" className="hidden hover:underline md:inline">
          How it works
        </a>
        <a href="#film" className="hidden hover:underline md:inline">
          Demo
        </a>
        <a href="#questions" className="hidden hover:underline md:inline">
          Questions
        </a>
        {signedIn ? (
          <Button asChild size="sm" variant={onIndigo ? "brand" : "default"}>
            <Link to="/meetings">Dashboard</Link>
          </Button>
        ) : (
          <>
            <Link to="/login" className="hover:underline">
              Sign in
            </Link>
            {phone ? null : (
              <Button asChild size="sm" variant={onIndigo ? "brand" : "default"}>
                <AddLink url={config?.chromeStoreUrl} />
              </Button>
            )}
          </>
        )}
      </nav>
    </header>
  );
}

/** Phones can't run the extension, so they get a way to continue later. */
function Actions() {
  const { signedIn, config } = useVisitor();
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
      <Button asChild size="xl" variant="brand">
        <a href="#install">Set up on my computer</a>
      </Button>
    );
  } else {
    main = (
      <Button asChild size="xl" variant="brand">
        <AddLink url={config?.chromeStoreUrl} />
      </Button>
    );
  }
  return (
    <>
      <div className="flex flex-wrap justify-center gap-3">
        {main}
        <Button asChild size="xl" variant="brand-outline">
          <a href="#film">Watch the 19-second demo</a>
        </Button>
      </div>
      <p className="mt-4 text-sm text-white/85">
        {phone ? "Works in Chrome on a computer. " : "No bot joins your call. "}
        {config?.minutesPerUser
          ? `${config.minutesPerUser} minutes of recording free, no card needed.`
          : null}
      </p>
    </>
  );
}

const questions = (minutes?: number | null): { q: string; a: ReactNode }[] => [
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
    q: "What does it cost?",
    a: minutes
      ? `Nothing. Every account gets ${minutes} minutes of recording in total, and we never ask for a card. When they run out, you can add your own AssemblyAI key to keep recording. Your notes stay yours to read and export either way.`
      : "Nothing. We never ask for a card.",
  },
  {
    q: "How soon do I get my notes?",
    a: "Usually a few minutes after you press Stop. They appear in your dashboard, where you can search them or export them as a Markdown file.",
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

function Trust({ minutes }: { minutes?: number | null }) {
  return (
    <section
      id="questions"
      className="mx-auto grid max-w-page scroll-mt-8 gap-10 px-5 pb-20 md:pb-32 lg:grid-cols-2 lg:gap-20"
    >
      <div>
        <h2 className="text-title text-balance">It only records when you say so.</h2>
        <p className="mt-6 max-w-md text-lg text-pretty text-muted-foreground">
          Recording starts when you press Record or use its shortcut. It ends when you press Stop or
          leave the call. Nothing runs in between.
        </p>
      </div>
      <div className="divide-y">
        {questions(minutes).map((x, i) => (
          <details key={x.q} open={i === 0} className="group py-5 first:pt-0">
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
