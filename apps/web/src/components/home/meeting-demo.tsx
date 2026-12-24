import { Button } from "@dictai/ui/components/button";
import { reducedMotion } from "@dictai/ui/lib/wave";
import { Check, Pause, Play, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Face, type Person } from "./face";

type Kind = "decision" | "todo" | "question";
type Line = {
  who: Person;
  /** What is said. `key` is the part that becomes a note. */
  lead?: string;
  key?: string;
  note?: { kind: Kind; text: string; who?: Person; due?: string };
};
const LINES: Line[] = [
  { who: "Maya", lead: "Are we ready to launch the website on Monday?" },
  {
    who: "Priya",
    lead: "Yes.",
    key: "I’ll finish the final checks by Friday.",
    note: { kind: "todo", text: "Finish the final checks", who: "Priya", due: "Friday" },
  },
  {
    who: "Leo",
    lead: "Then",
    key: "I’ll write the launch email by Thursday.",
    note: { kind: "todo", text: "Write the launch email", who: "Leo", due: "Thursday" },
  },
  {
    who: "Maya",
    lead: "Great,",
    key: "Monday it is.",
    note: { kind: "decision", text: "Launch the website on Monday" },
  },
  {
    who: "Priya",
    key: "Who’s answering questions that day?",
    note: { kind: "question", text: "Who answers questions on launch day?" },
  },
];
const SECTIONS: { kind: Kind; title: string }[] = [
  { kind: "decision", title: "Decisions" },
  { kind: "todo", title: "To do" },
  { kind: "question", title: "Open questions" },
];

const WORD = 185;
const FLIGHT = 750;
let clock = 500;
/** When each line starts, when its phrase takes off, and when it has landed (ms). */
const SCRIPT = LINES.map((line) => {
  const lead = line.lead?.split(" ") ?? [];
  const key = line.key?.split(" ") ?? [];
  const start = clock;
  const spoken = start + (lead.length + key.length) * WORD;
  const takeoff = line.note ? spoken + 350 : Number.POSITIVE_INFINITY;
  clock = spoken + (line.note ? 850 : 450);
  return { ...line, lead, key, start, spoken, takeoff, landed: takeoff + FLIGHT };
});
const TALK_ENDS = SCRIPT.at(-1)?.spoken ?? 0;
const END = clock + 900;

/** The meeting and its notes, side by side. Plays once when it scrolls into view. */
export function MeetingDemo() {
  const root = useRef<HTMLDivElement>(null);
  const [time, setTime] = useState(() => (reducedMotion() ? END : 0));
  const [playing, setPlaying] = useState(false);
  const flown = useRef(0);
  const done = time >= END;

  useEffect(() => {
    const el = root.current;
    if (!el || reducedMotion()) return;
    const seen = new IntersectionObserver(
      ([e]) => {
        if (!e?.isIntersecting) return;
        setPlaying(true);
        seen.disconnect();
      },
      { threshold: 0.6 },
    );
    seen.observe(el);
    return () => seen.disconnect();
  }, []);

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let last = performance.now();
    const loop = (now: number) => {
      // Capped, so switching tabs doesn't skip the story.
      const step = Math.min(now - last, 60);
      last = now;
      setTime((t) => Math.min(END, t + step));
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  useEffect(() => {
    if (done) setPlaying(false);
  }, [done]);

  const takenOff = SCRIPT.filter((l) => time >= l.takeoff).length;
  useEffect(() => {
    if (takenOff > flown.current && !reducedMotion()) {
      const index = SCRIPT.findIndex((l) => l.note && time >= l.takeoff && time < l.landed);
      if (index >= 0) fly(root.current, index);
    }
    flown.current = takenOff;
  }, [takenOff, time]);

  const talking = SCRIPT.find((l) => time >= l.start && time < l.spoken)?.who;
  const seconds = Math.floor(Math.min(time, TALK_ENDS) / 1000);

  return (
    <div ref={root} className="relative">
      <div className="grid md:grid-cols-[1.2fr_1fr] md:items-center">
        <div className="rounded-panel bg-night p-4 pb-12 text-on-brand md:p-9 md:pr-24 md:pb-9">
          <div className="flex items-center gap-2.5 text-sm">
            <span
              className={`size-2.5 rounded-full ${done ? "bg-on-brand/40" : "animate-pulse bg-destructive"}`}
            />
            {done ? "Recording stopped" : "Recording"}
            <span className="tabular-nums text-on-brand/70">
              0:{String(seconds).padStart(2, "0")}
            </span>
          </div>
          <div className="mt-3 grid grid-cols-3 md:mt-5 gap-2.5 md:gap-4">
            {(["Maya", "Priya", "Leo"] as const).map((who) => {
              const on = who === talking;
              return (
                <div
                  key={who}
                  className={`flex flex-col items-center gap-1 rounded-2xl bg-night-raised pt-3 pb-1.5 md:gap-2 md:pb-3 outline-3 transition-[outline-color] duration-200 md:pt-7 ${
                    on ? "outline-voice" : "outline-transparent"
                  }`}
                >
                  <Face who={who} large />
                  <span className="text-sm">{who}</span>
                  <span aria-hidden="true" className="flex h-5 items-center gap-1">
                    {[0, 1, 2, 3, 4].map((b) => (
                      <span
                        key={b}
                        className={`w-1 rounded-full ${on ? "bg-voice" : "bg-on-brand/25"}`}
                        style={{
                          height: on
                            ? `${25 + 75 * Math.abs(Math.sin(time / 110 + b * 1.7))}%`
                            : "20%",
                        }}
                      />
                    ))}
                  </span>
                </div>
              );
            })}
          </div>
          <ol className="mt-2 flex h-32 flex-col justify-end overflow-hidden md:mt-5 md:h-66 md:justify-start">
            {SCRIPT.map((l, i) => {
              const words = Math.floor((time - l.start) / WORD) + 1;
              const lit = time >= l.spoken + 100 && l.note;
              return (
                <li
                  key={l.start}
                  className={`grid shrink-0 transition-[grid-template-rows,opacity] duration-500 ${
                    time >= l.start - 200 ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
                  }`}
                >
                  <div className="flex gap-3 overflow-hidden">
                    <div className="flex gap-3 pt-3.5">
                      <Face who={l.who} />
                      <p className="pt-1 leading-relaxed md:text-lg">
                        <span
                          className={`transition-colors duration-500 ${time > l.spoken ? "text-on-brand/65" : ""}`}
                        >
                          <Spoken words={l.lead} shown={words} />
                        </span>{" "}
                        <span
                          data-phrase={i}
                          className={`box-decoration-clone rounded-md px-1.5 py-0.5 transition-colors duration-300 ${
                            lit ? "bg-voice text-night" : ""
                          }`}
                        >
                          <Spoken words={l.key} shown={words - l.lead.length} />
                        </span>
                      </p>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>

        <div className="relative z-10 mx-3 -mt-9 rounded-panel bg-card p-4 shadow-float md:mx-0 md:-ml-14 md:mt-0 md:p-9">
          <div className="flex items-start justify-between gap-3">
            <p className="text-lg font-semibold tracking-tight md:text-2xl">
              Website launch planning
            </p>
            <span
              className={`flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-sm font-medium transition-colors duration-500 ${
                done ? "bg-voice text-night" : "bg-secondary"
              }`}
            >
              {done ? <Check className="size-3.5" /> : null}
              {done ? "Ready" : "Writing"}
            </span>
          </div>
          <p
            className={`mt-1 min-h-10 text-sm text-pretty md:mt-2 md:min-h-12 md:text-base text-muted-foreground transition-opacity duration-700 ${
              done ? "" : "opacity-0"
            }`}
          >
            You’re launching on Monday, once two things are finished.
          </p>
          <div className="mt-2 space-y-2.5 md:mt-3 md:space-y-4">
            {SECTIONS.map((s) => (
              <div key={s.kind}>
                <p className="text-sm font-medium text-primary">{s.title}</p>
                <ul className="mt-1 space-y-1.5 md:mt-2 md:space-y-2">
                  {SCRIPT.map((l, i) =>
                    l.note?.kind === s.kind ? (
                      <li key={l.start} data-slot-for={i} className="relative h-12 md:h-14">
                        <span
                          aria-hidden="true"
                          className={`absolute inset-0 rounded-2xl border-2 border-dashed border-input transition-opacity duration-300 ${
                            time >= l.landed ? "opacity-0" : ""
                          }`}
                        />
                        <span
                          className={`absolute inset-0 flex items-center gap-3 rounded-2xl px-4 transition-[opacity,background-color] ${
                            time >= l.landed - 80 ? "duration-200" : "opacity-0 duration-0"
                          } ${time < l.landed + 500 ? "bg-voice text-night" : "bg-muted duration-700"}`}
                        >
                          <span className="min-w-0 flex-1 leading-tight font-medium">
                            {l.note.text}
                            {l.note.due ? (
                              <span className="block text-sm font-normal opacity-75">
                                {l.note.who}, by {l.note.due}
                              </span>
                            ) : null}
                          </span>
                          {l.note.who ? <Face who={l.note.who} /> : null}
                        </span>
                      </li>
                    ) : null,
                  )}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            if (done) setTime(0);
            setPlaying(done || !playing);
          }}
        >
          {done ? <RotateCcw /> : playing ? <Pause /> : <Play />}
          {done ? "Play again" : playing ? "Pause" : "Play"}
        </Button>
        <p className="text-sm text-muted-foreground">
          An example, sped up. Your real notes arrive a few minutes after you press Stop.
        </p>
      </div>
    </div>
  );
}

function Spoken({ words, shown }: { words: string[]; shown: number }) {
  return words.map((w, i) => (
    <span
      // biome-ignore lint/suspicious/noArrayIndexKey: fixed copy, never reordered
      key={i}
      className={`transition-opacity duration-150 ${i < shown ? "" : "opacity-0"}`}
    >
      {i ? " " : ""}
      {w}
    </span>
  ));
}

/** Lifts a copy of the phrase off the meeting and lands it on its line in the notes. */
function fly(root: HTMLElement | null, index: number) {
  const from = root?.querySelector(`[data-phrase="${index}"]`)?.getBoundingClientRect();
  const slot = root?.querySelector(`[data-slot-for="${index}"]`)?.getBoundingClientRect();
  const text = SCRIPT[index]?.key.join(" ");
  if (!root || !from || !slot || !text) return;
  const base = root.getBoundingClientRect();
  const chip = document.createElement("div");
  chip.textContent = text;
  chip.setAttribute("aria-hidden", "true");
  chip.className =
    "pointer-events-none absolute z-20 flex items-center overflow-hidden rounded-2xl bg-voice px-4 leading-tight font-medium text-night shadow-float";
  root.append(chip);
  const box = (r: DOMRect) => ({
    left: `${r.left - base.left}px`,
    top: `${r.top - base.top}px`,
    width: `${r.width}px`,
    height: `${r.height}px`,
  });
  const middle = new DOMRect(
    (from.left + slot.left) / 2,
    Math.min(from.top, slot.top) - 26,
    (from.width + slot.width) / 2,
    slot.height,
  );
  chip
    .animate([box(from), { ...box(middle), rotate: "-3deg" }, box(slot)], {
      duration: FLIGHT,
      easing: "cubic-bezier(0.45, 0, 0.2, 1)",
      fill: "forwards",
    })
    .finished.finally(() => chip.remove());
}
