/** The voice in the logo, moving. Returns bar i's height from 0 to 1 at time t (seconds). */
export function voice(i: number, n: number, t: number): number {
  const x = i / n;
  const phrase = 0.5 + 0.5 * Math.sin(x * 9 - t * 0.9) * Math.sin(x * 4.3 + t * 0.35);
  const syllable = 0.5 + 0.5 * Math.sin(i * 1.9 + t * 2.6) * Math.cos(i * 0.73 - t * 1.4);
  return 0.08 + 0.92 * phrase * (0.25 + 0.75 * syllable);
}

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** Eased progress of v between a and b. */
export function ramp(v: number, a: number, b: number) {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
}

export const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Sizes a canvas for the screen's pixel density and returns its context, scaled to CSS pixels. */
export function prepare(canvas: HTMLCanvasElement, w: number, h: number) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const ctx = canvas.getContext("2d");
  ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx?.clearRect(0, 0, w, h);
  return ctx;
}

/** Calls draw every frame while el is on screen, or once per resize when motion is reduced. */
export function animate(el: Element, draw: (seconds: number) => void) {
  let frame = 0;
  const still = reducedMotion();
  const loop = (ms: number) => {
    draw(ms / 1000);
    frame = requestAnimationFrame(loop);
  };
  const seen = new IntersectionObserver(([e]) => {
    cancelAnimationFrame(frame);
    if (e?.isIntersecting && !still) frame = requestAnimationFrame(loop);
  });
  const resized = new ResizeObserver(() => draw(still ? 2 : performance.now() / 1000));
  seen.observe(el);
  resized.observe(el);
  return () => {
    cancelAnimationFrame(frame);
    seen.disconnect();
    resized.disconnect();
  };
}
