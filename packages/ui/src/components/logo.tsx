import { MARK } from "@debrief/ui/lib/mark";
import { cn } from "@debrief/ui/lib/utils";

/** The D with a voice inside it. On the brand colour its tile disappears, by design. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 96 96" aria-hidden="true" className={cn("size-7 shrink-0", className)}>
      <rect width="96" height="96" rx={MARK.corner} className="fill-brand" />
      <path
        d={MARK.letter}
        className="fill-none stroke-on-brand"
        strokeWidth={MARK.stroke}
        strokeLinejoin="round"
      />
      {MARK.bars.map((b) => (
        <rect
          key={b.x}
          x={b.x}
          y={b.y}
          width={MARK.barWidth}
          height={b.h}
          rx={MARK.barWidth / 2}
          className="fill-voice"
        />
      ))}
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "flex items-center gap-2 text-lg leading-none font-semibold tracking-[-0.04em]",
        className,
      )}
    >
      <LogoMark />
      Debrief
    </span>
  );
}
