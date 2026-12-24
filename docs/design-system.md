# Debrief design system

See the idea at `/design`. Run `pnpm storybook` to browse and try every component at
http://localhost:6006.

**One source.** Every design value is in `packages/ui/src/styles/tokens.css`, and every shared
component is in `packages/ui/src/components`. The website, dashboard and extension only use those.

- To change a colour, the typeface, corners or headline sizes, edit `tokens.css`. Other shades are
  mixed from the brand colours, so they follow.
- To change how a button, panel or the logo looks, edit its component.
- After changing brand colours or the logo's shape (`lib/mark.ts`), run `pnpm design:assets` to
  redraw the site and extension icons.
- `apps/web/src/design-system.test.ts` fails if a screen brings its own colours, corners or type.
- Pictures don't update by themselves: the share image, setup screenshots, film and Chrome Web Store
  images have to be made again.

**The idea:** sound becomes notes. The logo is a voice inside a D, and everything borrows from it.

- **Colour:** Brand indigo is the field and the main action. Voice yellow marks sound
  and the words that matter, never decoration. Night is text and dark scenes. Mist
  is a quiet surface. Use the tokens (`bg-primary`, `bg-brand`, `bg-voice`, `bg-night`, `bg-muted`).
- **Type:** Onest only. `text-display` and `text-title` are for the website's big statements. The
  app uses 14 to 24px.
- **Shape:** Buttons are fully round, like the wave's bars. Panels have large corners, a flat fill
  and no shadow. Only things that float above the page get a shadow.
- **Logo:** Use `Logo` or `LogoMark` from `@debrief/ui/components/logo`. On indigo the tile
  disappears into the background, which is intended.
- **Motion:** The wave is the only ambient motion. Everything respects reduced motion.
- **Words:** Short and plain. Say what a button does. Always remind people to ask for consent.
