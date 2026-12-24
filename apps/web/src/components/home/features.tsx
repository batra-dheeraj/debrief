import { Checkbox } from "@dictai/ui/components/checkbox";
import { Panel } from "@dictai/ui/components/panel";
import { Search } from "lucide-react";
import { useState } from "react";

const PEOPLE: Record<string, string> = {
  Maya: "bg-speaker-1",
  Leo: "bg-speaker-2",
  Priya: "bg-speaker-3",
};
const LINES = [
  { who: "Maya", text: "Are we ready to launch the website on Monday?" },
  { who: "Priya", text: "Yes. I’ll finish the final checks by Friday." },
  { who: "Leo", text: "Then I’ll write the launch email by Thursday." },
  { who: "Maya", text: "Great, Monday it is. Who’s answering questions that day?" },
];
const NOTES = [
  { label: "Decision", text: "Launch the website on Monday", from: 3 },
  { label: "To do, Priya", text: "Finish the final checks by Friday", from: 1 },
  { label: "To do, Leo", text: "Write the launch email by Thursday", from: 2 },
  { label: "Open question", text: "Who answers questions on launch day?", from: 3 },
];
const TASKS = [
  { id: "checks", text: "Finish the final checks", who: "Priya", due: "Friday" },
  { id: "email", text: "Write the launch email", who: "Leo", due: "Thursday" },
  { id: "links", text: "Share the new page links", who: "Maya", due: "Today" },
];
const MEETINGS = [
  { title: "Website launch planning", said: "Monday it is." },
  { title: "Weekly design review", said: "The simpler sign-up screen wins." },
  { title: "Customer feedback call", said: "Everyone asks for search and export." },
  { title: "Budget check-in", said: "Spending is on track this quarter." },
];

function Face({ who }: { who: string }) {
  return (
    <span
      aria-hidden="true"
      className={`grid size-9 shrink-0 place-items-center rounded-full text-sm font-semibold text-night ${PEOPLE[who]}`}
    >
      {who[0]}
    </span>
  );
}

/** What you get, shown with a made-up meeting you can try out. */
export function Features() {
  const [active, setActive] = useState(1);
  const [done, setDone] = useState<string[]>(["links"]);
  const [query, setQuery] = useState("");
  const source = NOTES[active]?.from;
  const q = query.trim().toLowerCase();
  const found = MEETINGS.filter((m) => `${m.title} ${m.said}`.toLowerCase().includes(q));

  return (
    <section id="notes" className="mx-auto max-w-page scroll-mt-16 px-4 py-24 md:py-36">
      <h2 className="text-title mx-auto max-w-4xl text-center text-balance">
        You talk. It listens for what matters.
      </h2>
      <div className="mt-14 grid gap-4 md:mt-20 md:grid-cols-2 md:gap-6">
        <Panel className="p-6 md:col-span-2 md:p-12">
          <h3 className="text-3xl font-semibold tracking-tight md:text-4xl">Who said what</h3>
          <p className="mt-3 max-w-lg text-lg text-pretty text-muted-foreground">
            Debrief tells voices apart. Choose a note to see the words behind it.
          </p>
          <div className="mt-8 grid gap-8 md:mt-12 md:grid-cols-[1.25fr_1fr] md:gap-14">
            <ul className="space-y-5 md:space-y-6">
              {LINES.map((l, i) => (
                <li
                  key={l.text}
                  className={`flex gap-3 transition-opacity duration-300 ${i === source ? "" : "opacity-45"}`}
                >
                  <Face who={l.who} />
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{l.who}</p>
                    <p className="mt-0.5 text-lg leading-relaxed md:text-xl">
                      <span
                        className={`box-decoration-clone rounded-md px-1 py-0.5 -ml-1 transition-colors duration-300 ${
                          i === source ? "bg-voice" : ""
                        }`}
                      >
                        {l.text}
                      </span>
                    </p>
                  </div>
                </li>
              ))}
            </ul>
            <ul className="space-y-2 self-center">
              {NOTES.map((n, i) => (
                <li key={n.text}>
                  <button
                    type="button"
                    aria-pressed={i === active}
                    onClick={() => setActive(i)}
                    onMouseEnter={() => setActive(i)}
                    onFocus={() => setActive(i)}
                    className={`w-full rounded-2xl px-5 py-3.5 text-left transition-colors duration-300 ${
                      i === active ? "bg-white" : ""
                    }`}
                  >
                    <span className="block text-sm font-medium text-primary">{n.label}</span>
                    <span className="mt-0.5 block font-medium">{n.text}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </Panel>

        <Panel tone="voice" className="flex flex-col p-6 md:p-10">
          <h3 className="text-3xl font-semibold tracking-tight md:text-4xl">Who’s doing it</h3>
          <p className="mt-3 text-lg text-pretty">Every task has a name and a date. Tick it off.</p>
          <ul className="mt-auto space-y-2 pt-10">
            {TASKS.map((t) => {
              const checked = done.includes(t.id);
              return (
                <li key={t.id}>
                  <label
                    htmlFor={`task-${t.id}`}
                    className="flex cursor-pointer items-center gap-3 rounded-2xl bg-white px-4 py-3"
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
                        className={`block font-medium ${checked ? "text-muted-foreground line-through" : ""}`}
                      >
                        {t.text}
                      </span>
                      <span className="text-sm text-muted-foreground">
                        {t.who}, {t.due}
                      </span>
                    </span>
                    <Face who={t.who} />
                  </label>
                </li>
              );
            })}
          </ul>
        </Panel>

        <Panel tone="night" className="flex flex-col p-6 md:p-10">
          <h3 className="text-3xl font-semibold tracking-tight md:text-4xl">
            When was that again?
          </h3>
          <p className="mt-3 text-lg text-pretty text-white/75">
            Search every meeting, down to the words people used.
          </p>
          <div className="mt-auto pt-10">
            <label className="flex h-12 items-center gap-3 rounded-full bg-white/10 px-5 focus-within:ring-2 focus-within:ring-voice">
              <Search className="size-4 shrink-0" aria-hidden="true" />
              <span className="sr-only">Search the example meetings</span>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Try “sign-up”"
                className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-white/60"
              />
            </label>
            <ul className="mt-3 h-[15rem] overflow-hidden" aria-live="polite">
              {found.map((m) => (
                <li key={m.title} className="px-5 py-2">
                  <p className="font-medium">{m.title}</p>
                  <p className="text-sm text-white/65">“{m.said}”</p>
                </li>
              ))}
              {found.length === 0 ? (
                <li className="px-5 py-2 text-white/65">No example meeting mentions that.</li>
              ) : null}
            </ul>
          </div>
        </Panel>
      </div>
      <p className="mt-5 text-center text-sm text-muted-foreground">
        The people and meetings here are made up.
      </p>
    </section>
  );
}
