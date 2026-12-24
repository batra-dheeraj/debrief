import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** Design values belong in packages/ui, so changing them there changes every screen. */
const RULES: [string, RegExp][] = [
  ["a raw colour", /#[0-9a-f]{3,8}\b(?![\w-])|\b(rgba?|hsla?|oklch)\(/i],
  [
    "a Tailwind palette colour",
    /-(red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|pink|rose|slate|gray|zinc|neutral|stone)-\d{2,3}\b/,
  ],
  ["a one-off radius, shadow or type size", /\b(rounded|shadow|text)-\[/],
  ["a one-off font", /fontFamily|font-\[/],
];
const root = join(import.meta.dirname, "../../..");
const files = ["apps/web/src", "apps/extension/entrypoints", "apps/extension/lib"].flatMap((dir) =>
  readdirSync(join(root, dir), { recursive: true, encoding: "utf8" })
    .filter((f) => /\.(tsx?|css)$/.test(f) && !/\.(test|gen)\.ts$/.test(f))
    .map((f) => join(dir, f)),
);

describe("design system", () => {
  it.each(files)("%s takes its design values from packages/ui", (file) => {
    const found = readFileSync(join(root, file), "utf8")
      .split("\n")
      .flatMap((line, i) =>
        RULES.filter(([, rule]) => rule.test(line) && !/href=|to="/.test(line)).map(
          ([name]) => `${file}:${i + 1} uses ${name}: ${line.trim()}`,
        ),
      );
    expect(found).toEqual([]);
  });
});
