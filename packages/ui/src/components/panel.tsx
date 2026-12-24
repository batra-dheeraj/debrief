import { cn } from "@debrief/ui/lib/utils";
import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";

const panel = cva("overflow-hidden rounded-panel", {
  variants: {
    tone: {
      mist: "bg-muted",
      plain: "bg-card",
      voice: "bg-voice text-night",
      night: "bg-night text-on-brand",
      brand: "bg-brand text-on-brand",
    },
  },
  defaultVariants: { tone: "mist" },
});

/** A large flat surface for one idea. No border and no shadow. */
export function Panel({
  tone,
  className,
  ...props
}: ComponentProps<"div"> & VariantProps<typeof panel>) {
  return <div className={cn(panel({ tone }), className)} {...props} />;
}
