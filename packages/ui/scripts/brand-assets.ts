/** Redraws the site and extension icons from the design tokens. Run with `pnpm design:assets`. */
import { readFileSync, writeFileSync } from "node:fs";
import { Resvg } from "@resvg/resvg-js";
import { MARK } from "../src/lib/mark.ts";

const root = new URL("../../../", import.meta.url);
const css = readFileSync(new URL("packages/ui/src/styles/tokens.css", root), "utf8");
function token(name: string) {
  const value = css.match(new RegExp(`--${name}: ([^;]+);`))?.[1];
  if (!value) throw new Error(`Token --${name} not found`);
  return value;
}
const bars = MARK.bars
  .map(
    (b) =>
      `<rect x="${b.x}" y="${b.y}" width="${MARK.barWidth}" height="${b.h}" rx="${MARK.barWidth / 2}"/>`,
  )
  .join("");
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><title>Debrief</title><rect width="96" height="96" rx="${MARK.corner}" fill="${token("brand")}"/><path d="${MARK.letter}" fill="none" stroke="${token("on-brand")}" stroke-width="${MARK.stroke}" stroke-linejoin="round"/><g fill="${token("voice")}">${bars}</g></svg>\n`;

writeFileSync(new URL("apps/web/public/favicon.svg", root), svg);
for (const size of [16, 32, 48, 128]) {
  const png = new Resvg(svg, { fitTo: { mode: "width", value: size } }).render().asPng();
  writeFileSync(new URL(`apps/extension/public/icon/${size}.png`, root), png);
}
console.log("Icons redrawn from the design tokens");
