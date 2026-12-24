import { getMeOptions, getPublicConfigOptions } from "@dictai/api-client";
import { Button } from "@dictai/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import { REPO_URL } from "@/lib/config";
import { detectDevice, shareSite } from "@/lib/device";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  return (
    <div className="min-h-svh">
      <Header />
      <main>
        <section className="mx-auto max-w-6xl px-5 pt-14 pb-16 sm:px-8 md:pt-24">
          <h1 className="max-w-4xl text-4xl font-semibold tracking-tight text-balance sm:text-5xl md:text-6xl">
            Be in the meeting. Debrief writes the notes.
          </h1>
          <p className="mt-5 max-w-2xl text-lg text-pretty text-muted-foreground">
            Record a Google Meet call from Chrome. When it ends, you get a summary, the decisions,
            and who’s doing what. No bot joins the call.
          </p>
          <div className="mt-8">
            <CallToAction />
          </div>
          <Example />
        </section>

        <section className="border-t bg-muted/40">
          <div className="mx-auto grid max-w-6xl gap-10 px-5 py-16 sm:px-8 md:py-20 lg:grid-cols-[1fr_1.7fr] lg:items-center">
            <div>
              <h2 className="text-3xl font-semibold tracking-tight">One button, then notes</h2>
              <ol className="mt-6 space-y-5">
                {HOW.map((s, i) => (
                  <li key={s.title} className="flex gap-4">
                    <span className="w-4 shrink-0 font-semibold text-indigo-600 tabular-nums dark:text-indigo-400">
                      {i + 1}
                    </span>
                    <div>
                      <h3 className="font-medium">{s.title}</h3>
                      <p className="mt-1 text-pretty text-muted-foreground">{s.body}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
            <video
              className="aspect-video w-full rounded-xl border bg-black shadow-sm"
              src="/debrief-explainer.mp4"
              poster="/explainer-poster.jpg"
              aria-label="Debrief in 39 seconds, with on-screen text"
              controls
              playsInline
              preload="none"
            >
              <track kind="captions" src="/debrief-explainer.vtt" srcLang="en" label="English" />
            </video>
          </div>
        </section>

        <Questions />

        <section className="border-t">
          <div className="mx-auto max-w-6xl px-5 py-16 sm:px-8 md:py-20">
            <h2 className="max-w-2xl text-3xl font-semibold tracking-tight text-balance">
              Try it on your next call
            </h2>
            <div className="mt-6">
              <CallToAction />
            </div>
          </div>
        </section>
      </main>
      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl flex-wrap gap-x-6 gap-y-2 px-5 py-8 text-sm text-muted-foreground sm:px-8">
          <span className="mr-auto">Debrief, by Dheeraj Batra. Not affiliated with Google.</span>
          <Link to="/privacy" className="hover:underline">
            Privacy
          </Link>
          <a href={REPO_URL} className="hover:underline">
            Source code
          </a>
        </div>
      </footer>
    </div>
  );
}

const HOW = [
  {
    title: "Press Record",
    body: "Join your call, let everyone know, and click the Debrief icon in Chrome.",
  },
  {
    title: "Have the conversation",
    body: "Debrief records the call and your microphone. Nobody has to type.",
  },
  {
    title: "Press Stop",
    body: "The transcript and notes appear in your account, usually in a minute or two.",
  },
];

function useSignedIn() {
  return useQuery({ ...getMeOptions(), retry: false }).isSuccess;
}

function Header() {
  const signedIn = useSignedIn();
  return (
    <header className="mx-auto flex max-w-6xl items-center gap-2 px-5 py-4 sm:px-8">
      <Link to="/" className="mr-auto flex items-center gap-2 text-lg font-semibold">
        <img src="/favicon.svg" alt="" className="size-7" />
        Debrief
      </Link>
      {signedIn ? (
        <Button asChild variant="outline">
          <Link to="/meetings">Open dashboard</Link>
        </Button>
      ) : (
        <Button asChild variant="ghost">
          <Link to="/login">Sign in</Link>
        </Button>
      )}
    </header>
  );
}

function CallToAction() {
  const signedIn = useSignedIn();
  const config = useQuery({ ...getPublicConfigOptions(), staleTime: Number.POSITIVE_INFINITY });
  const [copied, setCopied] = useState(false);
  const phone = detectDevice() === "phone";
  const minutes = config.data?.minutesPerUser;
  const primary = "h-11 bg-indigo-600 px-6 text-base text-white hover:bg-indigo-700";

  let button: ReactNode;
  if (signedIn) {
    button = (
      <Button asChild className={primary}>
        <Link to="/meetings">Open dashboard</Link>
      </Button>
    );
  } else if (phone) {
    button = (
      <>
        <Button className={primary} onClick={async () => setCopied(await shareSite())}>
          {copied ? "Link copied" : "Send to my computer"}
        </Button>
        <Button asChild variant="outline" className="h-11 px-6 text-base">
          <Link to="/signup">Create account</Link>
        </Button>
      </>
    );
  } else if (config.data?.chromeStoreUrl) {
    button = (
      <Button asChild className={primary}>
        <a href={config.data.chromeStoreUrl}>Add to Chrome</a>
      </Button>
    );
  } else {
    button = (
      <Button asChild className={primary}>
        <Link to="/signup">Get started free</Link>
      </Button>
    );
  }
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-3">{button}</div>
      <p className="text-sm text-muted-foreground">
        {minutes ? `${minutes} minutes of recording free. No card needed. ` : ""}
        Works in Chrome on a computer.
      </p>
    </div>
  );
}

const LINES = [
  { who: "Maya", text: "Are we ready to launch the website on Monday?" },
  { who: "Priya", text: "Yes. I’ll finish the final checks by Friday." },
  { who: "Leo", text: "Then I’ll write the launch email by Thursday." },
  { who: "Maya", text: "Great, Monday it is. Who’s answering questions that day?" },
];
const NOTES = [
  { label: "Decision", text: "Launch the website on Monday", from: 3 },
  { label: "Action", text: "Finish the final checks", meta: "Priya, by Friday", from: 1 },
  { label: "Action", text: "Write the launch email", meta: "Leo, by Thursday", from: 2 },
  { label: "Open question", text: "Who answers questions on launch day?", from: 3 },
];

/** A made-up meeting: pick a note to see the words it came from. */
function Example() {
  const [active, setActive] = useState(1);
  const source = NOTES[active]?.from;
  return (
    <figure className="mt-14">
      <div className="grid overflow-hidden rounded-xl border bg-card shadow-sm md:grid-cols-2">
        <div className="border-b p-5 sm:p-7 md:border-r md:border-b-0">
          <h2 className="text-sm font-medium text-muted-foreground">What was said</h2>
          <ul className="mt-4 space-y-4">
            {LINES.map((l, i) => (
              <li key={l.text}>
                <span className="text-sm font-medium">{l.who}</span>
                <p className="mt-0.5 leading-relaxed">
                  <span
                    className={`box-decoration-clone rounded px-1 py-0.5 -ml-1 transition-colors ${
                      i === source ? "bg-amber-200 text-neutral-900" : ""
                    }`}
                  >
                    {l.text}
                  </span>
                </p>
              </li>
            ))}
          </ul>
        </div>
        <div className="p-5 sm:p-7">
          <h2 className="text-sm font-medium text-muted-foreground">What you get</h2>
          <p className="mt-4 text-lg font-medium text-pretty">
            Launch is set for Monday, with a final check on Friday.
          </p>
          <ul className="mt-4 -mx-3 space-y-1">
            {NOTES.map((n, i) => (
              <li key={n.text}>
                <button
                  type="button"
                  aria-pressed={i === active}
                  onClick={() => setActive(i)}
                  onMouseEnter={() => setActive(i)}
                  onFocus={() => setActive(i)}
                  className={`w-full rounded-lg px-3 py-2 text-left transition-colors ${
                    i === active ? "bg-indigo-50 dark:bg-indigo-950" : ""
                  }`}
                >
                  <span className="block text-sm text-indigo-700 dark:text-indigo-300">
                    {n.label}
                  </span>
                  <span className="block">
                    {n.text}
                    {n.meta ? <span className="text-muted-foreground"> ({n.meta})</span> : null}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <figcaption className="mt-3 text-sm text-muted-foreground">
        An example meeting. Pick a note to see the words behind it.
      </figcaption>
    </figure>
  );
}

const QUESTIONS: { q: string; a: ReactNode }[] = [
  {
    q: "Will other people see a bot in the call?",
    a: "No. Debrief records from your own browser. That also means others can’t tell you’re recording, so always ask them first.",
  },
  {
    q: "When is it recording?",
    a: "Only after you press Record or use its shortcut, and until you press Stop or leave the call.",
  },
  {
    q: "Where does my recording go?",
    a: (
      <>
        Into your private Debrief account. AssemblyAI processes the audio to write the transcript
        and notes. You can delete a meeting from Debrief at any time.{" "}
        <Link to="/privacy" className="underline underline-offset-4">
          Read the privacy policy
        </Link>
      </>
    ),
  },
  {
    q: "How does it know who said what?",
    a: "It tells voices apart and labels each speaker. You can change the labels to real names.",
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
        <a href={REPO_URL} className="underline underline-offset-4">
          Read the code on GitHub
        </a>
      </>
    ),
  },
];

function Questions() {
  return (
    <section className="border-t">
      <div className="mx-auto max-w-6xl px-5 py-16 sm:px-8 md:py-20">
        <h2 className="text-3xl font-semibold tracking-tight">Before you record</h2>
        <dl className="mt-8 grid gap-x-12 gap-y-8 md:grid-cols-2">
          {QUESTIONS.map((x) => (
            <div key={x.q}>
              <dt className="font-medium">{x.q}</dt>
              <dd className="mt-1.5 text-pretty text-muted-foreground">{x.a}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
