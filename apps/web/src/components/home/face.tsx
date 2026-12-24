const TONE = { Maya: "bg-speaker-1", Leo: "bg-speaker-2", Priya: "bg-speaker-3" };
export type Person = keyof typeof TONE;

/** Someone in the example meeting. */
export function Face({ who, large }: { who: Person; large?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center rounded-full font-semibold text-night ${TONE[who]} ${
        large ? "size-12 text-xl md:size-20 md:text-3xl" : "size-9 text-sm"
      }`}
    >
      {who[0]}
    </span>
  );
}
