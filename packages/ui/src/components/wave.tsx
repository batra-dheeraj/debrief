import { cn } from "@debrief/ui/lib/utils";
import { animate, prepare, voice } from "@debrief/ui/lib/wave";
import { useEffect, useRef } from "react";

/** The logo's sound wave across the width of its box. Takes its colour from the text colour. */
export function Wave({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    return animate(canvas, (t) => {
      const { clientWidth: w, clientHeight: h } = canvas;
      const ctx = prepare(canvas, w, h);
      if (!ctx) return;
      const n = Math.max(24, Math.round(w / 20));
      const bar = (w / n) * 0.5;
      ctx.fillStyle = getComputedStyle(canvas).color;
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const height = Math.max(bar, voice(i, n, t) * h * 0.85);
        ctx.roundRect((i + 0.5) * (w / n) - bar / 2, (h - height) / 2, bar, height, bar / 2);
      }
      ctx.fill();
    });
  }, []);
  return (
    <div aria-hidden="true" className={cn("text-voice", className)}>
      <canvas ref={ref} className="block size-full" />
    </div>
  );
}
