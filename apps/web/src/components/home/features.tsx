import { Checkbox } from "@dictai/ui/components/checkbox";
import { Panel } from "@dictai/ui/components/panel";
import { reducedMotion } from "@dictai/ui/lib/wave";
import { Search } from "lucide-react";
import { type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import { Face } from "./face";
import { MeetingDemo } from "./meeting-demo";

const TASKS = [
  { id: "checks", text: "Finish the final checks", who: "Priya", due: "Friday" },
  { id: "email", text: "Write the launch email", who: "Leo", due: "Thursday" },
] as const;
const EXAMPLE = "Monday";
const MEETINGS = [
  {
    title: "Weekly design review",
    when: "Yesterday",
    who: "Leo",
    said: "The simpler sign-up screen wins.",
  },
  {
    title: "Customer feedback call",
    when: "Last week",
    who: "Priya",
    said: "Everyone asks for search and export.",
  },
  {
    title: "Website launch planning",
    when: "Three weeks ago",
    who: "Maya",
    said: "Great, Monday it is.",
  },
] as const;

/** Runs once, when the element is comfortably in view. */
function useSeen(ref: RefObject<HTMLElement | null>) {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const watch = new IntersectionObserver(
      ([e]) => {
        if (!e?.isIntersecting) return;
        setSeen(true);
        watch.disconnect();
      },
      { threshold: 0.6 },
    );
    watch.observe(el);
    return () => watch.disconnect();
  }, [ref]);
  return seen;
}

/** One meeting followed through time: during, just after, and weeks later. */
export function Features() {
  return (
    <section id="notes" className="mx-auto max-w-page scroll-mt-16 px-4 py-24 md:py-36">
      <h2 className="text-title mx-auto max-w-4xl text-center text-balance">
        One meeting. Nothing to remember.
      </h2>
      <div className="mt-20 md:mt-28">
        <Chapter time="10:00" title="You’re in the conversation.">
          Eyes up. Nobody is typing, and nobody is asking “sorry, can you say that again?”
        </Chapter>
        <div className="mt-10 md:mt-14">
          <MeetingDemo />
        </div>
      </div>
      <After />
      <Later />
      <p className="mt-6 text-center text-sm text-muted-foreground">
        The people and meetings here are made up.
      </p>
    </section>
  );
}

function Chapter({ time, title, children }: { time: string; title: string; children: ReactNode }) {
  return (
    <div className="max-w-2xl">
      <p className="text-lg font-medium tabular-nums opacity-70">{time}</p>
      <h3 className="mt-2 text-4xl leading-none font-semibold tracking-tight text-balance md:text-5xl">
        {title}
      </h3>
      <p className="mt-4 max-w-md text-lg text-pretty opacity-80">{children}</p>
    </div>
  );
}

function After() {
  const list = useRef<HTMLUListElement>(null);
  const seen = useSeen(list);
  const [done, setDone] = useState<string[]>([]);
  const finished = done.length === TASKS.length;
  return (
    <Panel
      tone="voice"
      className="mt-24 grid gap-10 p-6 md:mt-36 md:grid-cols-2 md:items-center md:gap-16 md:p-14"
    >
      <Chapter time="10:26" title="The call is over. So is the follow-up.">
        Before you’ve made a coffee, everyone’s promises have a name and a date.
      </Chapter>
      <div>
        <ul ref={list} className="space-y-3">
          {TASKS.map((t, i) => {
            const checked = done.includes(t.id);
            return (
              <li
                key={t.id}
                className={`transition-[opacity,translate] duration-700 ease-out motion-reduce:transition-none ${
                  seen ? "" : "translate-y-10 opacity-0"
                }`}
                style={{ transitionDelay: `${i * 160}ms` }}
              >
                <label
                  htmlFor={`task-${t.id}`}
                  className="flex cursor-pointer items-center gap-4 rounded-2xl bg-card px-5 py-5"
                >
                  <Checkbox
                    id={`task-${t.id}`}
                    checked={checked}
                    onCheckedChange={() =>
                      setDone(checked ? done.filter((d) => d !== t.id) : [...done, t.id])
                    }
                  />
                  <span className="min-w-0 flex-1">
                    <span
                      className={`block text-lg leading-tight font-medium ${checked ? "text-muted-foreground line-through" : ""}`}
                    >
                      {t.text}
                    </span>
                    <span className="mt-0.5 block text-muted-foreground">
                      {t.who}, by {t.due}
                    </span>
                  </span>
                  <Face who={t.who} />
                </label>
              </li>
            );
          })}
        </ul>
        <div aria-hidden="true" className="mt-6 h-3 overflow-hidden rounded-full bg-night/10">
          <div
            className="h-full rounded-full bg-night transition-[width] duration-500"
            style={{ width: `${(done.length / TASKS.length) * 100}%` }}
          />
        </div>
        <p className="mt-3 font-medium" aria-live="polite">
          {finished
            ? "All done, and nobody had to chase anybody."
            : done.length
              ? "One down, one to go."
              : "Go on, tick them off."}
        </p>
      </div>
    </Panel>
  );
}

function Later() {
  const box = useRef<HTMLDivElement>(null);
  const seen = useSeen(box);
  const [query, setQuery] = useState("");
  const [touched, setTouched] = useState(false);

  // Types the search itself, unless the visitor gets there first.
  useEffect(() => {
    if (!seen || touched) return;
    if (reducedMotion()) {
      setQuery(EXAMPLE);
      return;
    }
    let n = 0;
    const timer = window.setInterval(() => {
      n += 1;
      setQuery(EXAMPLE.slice(0, n));
      if (n >= EXAMPLE.length) window.clearInterval(timer);
    }, 190);
    return () => window.clearInterval(timer);
  }, [seen, touched]);

  const q = query.trim().toLowerCase();
  const found = MEETINGS.filter((m) => `${m.title} ${m.said}`.toLowerCase().includes(q));
  return (
    <Panel
      tone="night"
      className="mt-4 grid gap-10 p-6 md:mt-6 md:grid-cols-2 md:items-center md:gap-16 md:p-14"
    >
      <Chapter time="Three weeks later" title="“When did we decide that?”">
        You don’t have to remember. Search every meeting, down to the exact words.
      </Chapter>
      <div ref={box}>
        <label className="flex h-14 items-center gap-3 rounded-full bg-on-brand/10 px-6 focus-within:ring-2 focus-within:ring-voice">
          <Search className="size-5 shrink-0" aria-hidden="true" />
          <span className="sr-only">Search the example meetings</span>
          <input
            value={query}
            onFocus={() => setTouched(true)}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search your meetings"
            className="min-w-0 flex-1 bg-transparent text-lg outline-none placeholder:text-on-brand/60"
          />
        </label>
        <ul className="mt-4 h-72 space-y-2 overflow-hidden" aria-live="polite">
          {found.map((m) => (
            <li
              key={m.title}
              className={`flex gap-4 rounded-2xl px-5 py-4 transition-colors duration-500 ${q ? "bg-night-raised" : ""}`}
            >
              <Face who={m.who} />
              <div className="min-w-0">
                <p className="text-lg leading-snug">
                  “<Marked text={m.said} query={q} />”
                </p>
                <p className="mt-1 text-sm text-on-brand/70">
                  {m.who}, {m.title}. {m.when}
                </p>
              </div>
            </li>
          ))}
          {found.length === 0 ? (
            <li className="px-5 py-4 text-on-brand/70">No example meeting mentions that.</li>
          ) : null}
        </ul>
      </div>
    </Panel>
  );
}

function Marked({ text, query }: { text: string; query: string }) {
  const i = query ? text.toLowerCase().indexOf(query) : -1;
  if (i < 0) return text;
  return (
    <>
      {text.slice(0, i)}
      <mark className="rounded bg-voice px-0.5 text-night">{text.slice(i, i + query.length)}</mark>
      {text.slice(i + query.length)}
    </>
  );
}
