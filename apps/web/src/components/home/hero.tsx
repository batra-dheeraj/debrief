import { animate, prepare, ramp, reducedMotion, voice } from "@debrief/ui/lib/wave";
import { Fragment, type ReactNode, useEffect, useRef } from "react";

/** Wraps every word so a bar of the wave can land on it. */
function Words({ children }: { children: string }) {
  return children.split(" ").map((w, i) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: fixed copy, never reordered
    <Fragment key={i}>
      {i ? " " : null}
      <span data-word="">{w}</span>
    </Fragment>
  ));
}

/**
 * The logo at full size. While you scroll, each bar of the sound wave flies to a word of the notes.
 * With reduced motion the same content is laid out as two still sections.
 */
export function Hero({ actions }: { actions: ReactNode }) {
  const section = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const copy = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = section.current;
    const cv = canvas.current;
    const cp = copy.current;
    const cd = card.current;
    const tx = text.current;
    if (!root || !cv || !cp || !cd || !tx) return;
    const still = reducedMotion();
    const words = [...tx.querySelectorAll<HTMLElement>("[data-word]")];

    return animate(cv, (time) => {
      const box = cv.getBoundingClientRect();
      const { width: W, height: H } = box;
      const ctx = prepare(cv, W, H);
      if (!ctx) return;
      const travel = root.offsetHeight - H;
      const p = still || travel <= 0 ? 0 : -root.getBoundingClientRect().top / travel;

      if (!still) {
        const gone = ramp(p, 0.04, 0.2);
        cp.style.opacity = String(1 - gone);
        cp.style.visibility = gone === 1 ? "hidden" : "visible";
        cp.style.translate = `0 ${-60 * gone}px`;
        cd.style.opacity = String(ramp(p, 0.16, 0.38));
        cd.style.visibility = p < 0.16 ? "hidden" : "visible";
        tx.style.opacity = String(ramp(p, 0.62, 0.76));
      }
      const pills = 1 - ramp(p, 0.66, 0.78);
      if (pills === 0) return;

      const { color: sound, outlineColor: written } = getComputedStyle(cv);
      ctx.globalAlpha = pills;
      const n = words.length;
      const pitch = W / n;
      const bar = Math.max(3, pitch * 0.5);
      // The wave fills whatever room the headline and buttons leave.
      const top = cp.offsetTop + cp.offsetHeight + 16;
      const room = Math.max(90, H - top - 16);
      const mid = H - 16 - room / 2;
      for (let i = 0; i < n; i++) {
        const target = words[i]?.getBoundingClientRect();
        if (!target) continue;
        const start = 0.12 + (i / n) * 0.2;
        const t = ramp(p, start, start + 0.32);
        const mix = (a: number, b: number) => a + (b - a) * t;
        const tall = Math.max(bar, voice(i, n, time) * Math.min(room, H * 0.36));
        const lineHeight = target.height * 0.56;
        const w = mix(bar, target.width);
        const h = mix(tall, lineHeight);
        const cx = mix((i + 0.5) * pitch, target.left - box.left + target.width / 2);
        const cy =
          mix(mid, target.top - box.top + target.height / 2) - Math.sin(Math.PI * t) * H * 0.06;
        ctx.fillStyle = `color-mix(in oklab, ${sound} ${100 - ramp(t, 0.7, 1) * 100}%, ${written})`;
        ctx.beginPath();
        ctx.roundRect(cx - w / 2, cy - h / 2, w, h, Math.min(w, h) / 2);
        ctx.fill();
      }
    });
  }, []);

  return (
    <section ref={section} id="top" className="relative bg-brand text-white motion-safe:h-[210vh]">
      <div className="motion-safe:sticky motion-safe:top-0 motion-safe:h-svh motion-safe:overflow-hidden">
        <div
          ref={copy}
          className="relative z-10 flex flex-col items-center px-5 pt-[max(6rem,15svh)] text-center motion-reduce:pb-[45svh]"
        >
          <h1 className="text-display">
            Meetings in.
            <br />
            Notes out.
          </h1>
          <p className="mt-7 max-w-xl text-lg leading-snug text-pretty text-white/85 md:text-xl">
            Debrief records your Google Meet call and hands you the summary, the decisions, and
            who’s doing what.
          </p>
          <div className="mt-8">{actions}</div>
        </div>
        <div
          ref={card}
          className="flex flex-col items-center justify-center px-4 motion-safe:invisible motion-safe:absolute motion-safe:inset-0 motion-safe:pt-12 motion-reduce:pb-24"
        >
          <h2 className="text-title mb-6 text-center md:mb-9">Every word, put to work.</h2>
          <div className="w-full max-w-3xl rounded-panel bg-white p-6 text-night shadow-float sm:p-10">
            <div ref={text} className="space-y-5 sm:space-y-6">
              <div>
                <p className="text-xl font-semibold tracking-tight sm:text-3xl">
                  <Words>Website launch planning</Words>
                </p>
                <p className="mt-2 leading-relaxed text-pretty sm:text-lg">
                  <Words>
                    The team agreed to launch on Monday. Priya finishes the last checks, and Leo
                    prepares the announcement.
                  </Words>
                </p>
              </div>
              <div className="grid gap-5 sm:grid-cols-2 sm:gap-8">
                <div>
                  <p className="font-semibold text-primary">
                    <Words>Decided</Words>
                  </p>
                  <p className="mt-1">
                    <Words>Launch the new website on Monday.</Words>
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-primary">
                    <Words>To do</Words>
                  </p>
                  <p className="mt-1">
                    <Words>Priya: final checks by Friday</Words>
                    <br />
                    <Words>Leo: launch email by Thursday</Words>
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-svh text-voice"
        >
          {/* The outline is never drawn. It hands the words' resting colour to the canvas. */}
          <canvas ref={canvas} className="size-full outline-brand/25" />
        </div>
      </div>
    </section>
  );
}
