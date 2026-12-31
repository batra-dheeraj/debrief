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
import { clicks, seenRef, track } from "@/lib/analytics";
import { LINKEDIN_URL, REPO_URL } from "@/lib/config";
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
        <Trust />
        <section
          id="install"
          ref={seenRef("install")}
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
        <div className="mx-auto flex max-w-page flex-wrap items-center gap-x-7 gap-y-3 px-5 py-8 text-sm">
          <span className="mr-auto">© 2026 Debrief. Made by Dheeraj Batra.</span>
          <div className="flex items-center gap-x-7">
            <Link {...clicks("footer help")} to="/help" className="hover:text-white">
              Help
            </Link>
            <Link {...clicks("footer privacy")} to="/privacy" className="hover:text-white">
              Privacy
            </Link>
            <a {...clicks("footer source code")} href={REPO_URL} className="hover:text-white">
              Source code
            </a>
            <a
              {...clicks("footer github")}
              href="https://github.com/batra-dheeraj"
              target="_blank"
              rel="noreferrer"
              aria-label="Dheeraj Batra on GitHub"
              className="hover:text-white"
            >
              <GitHubMark />
            </a>
            <a
              {...clicks("footer linkedin")}
              href={LINKEDIN_URL}
              target="_blank"
              rel="noreferrer"
              aria-label="Dheeraj Batra on LinkedIn"
              className="hover:text-white"
            >
              <LinkedInMark />
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

function LinkedInMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-5 fill-current" aria-hidden="true">
      <path d="M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46zM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13M7.12 20.45H3.56V9h3.56zM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0" />
    </svg>
  );
}

function GitHubMark() {
  return (
    <svg viewBox="0 0 16 16" className="size-5 fill-current" aria-hidden="true">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8" />
    </svg>
  );
}

/** Opens the store beside this page, so the steps stay within reach. */
function AddLink({ url, ...props }: { url?: string | null } & ComponentProps<"a">) {
  return (
    <a
      {...props}
      {...(url
        ? {
            href: url,
            target: "_blank",
            rel: "noreferrer",
            onClick: () => void track("install clicked"),
          }
        : { href: "#install" })}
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
        <a
          {...clicks("top bar how it works")}
          href="#notes"
          className="hidden hover:underline md:inline"
        >
          How it works
        </a>
        <a {...clicks("top bar demo")} href="#film" className="hidden hover:underline md:inline">
          Demo
        </a>
        <a
          {...clicks("top bar questions")}
          href="#questions"
          className="hidden hover:underline md:inline"
        >
          Questions
        </a>
        {signedIn ? (
          <Button asChild size="sm" variant={onIndigo ? "brand" : "default"}>
            <Link {...clicks("top bar dashboard")} to="/meetings">
              Dashboard
            </Link>
          </Button>
        ) : (
          <>
            <Link {...clicks("top bar sign in")} to="/login" className="hover:underline">
              Sign in
            </Link>
            {phone ? null : (
              <Button asChild size="sm" variant={onIndigo ? "brand" : "default"}>
                <AddLink {...clicks("top bar add to chrome")} url={config?.chromeStoreUrl} />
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
        <Link {...clicks("hero dashboard")} to="/meetings">
          Open dashboard
        </Link>
      </Button>
    );
  } else if (phone) {
    main = (
      <Button asChild size="xl" variant="brand">
        <a {...clicks("hero phone setup")} href="#install">
          Set up on my computer
        </a>
      </Button>
    );
  } else {
    main = (
      <Button asChild size="xl" variant="brand">
        <AddLink {...clicks("hero add to chrome")} url={config?.chromeStoreUrl} />
      </Button>
    );
  }
  return (
    <div className="flex flex-wrap justify-center gap-3">
      {main}
      <Button asChild size="xl" variant="brand-outline">
        <a {...clicks("hero watch demo")} href="#film">
          Watch demo
        </a>
      </Button>
    </div>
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
    q: "What does it cost?",
    a: "Nothing. Debrief is free. If you record a lot, you can keep going with your own AssemblyAI key.",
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

function Trust() {
  return (
    <section
      id="questions"
      ref={seenRef("questions")}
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
        {QUESTIONS.map((x, i) => (
          <details key={x.q} open={i === 0} className="group py-5 first:pt-0">
            <summary
              {...clicks("question")}
              className="flex cursor-pointer list-none items-center gap-4 text-lg font-medium [&::-webkit-details-marker]:hidden"
            >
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
