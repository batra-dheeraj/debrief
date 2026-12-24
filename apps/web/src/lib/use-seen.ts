import { type RefObject, useEffect, useState } from "react";

/** Runs once, when the element is comfortably in view. */
export function useSeen(ref: RefObject<HTMLElement | null>) {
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
