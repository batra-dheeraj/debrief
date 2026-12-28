# Debrief: guide for AI agents and new contributors

Chrome extension records a Google Meet call → API stores it → AssemblyAI transcribes → an LLM writes
notes → dashboard shows them. The old name, `dictai`, survives only
where renaming would break installed extensions or local databases. Leave those.

## Where things are

| Path                                | What                                                                                    |
| ----------------------------------- | --------------------------------------------------------------------------------------- |
| `apps/api`                          | Hono API, Postgres (Drizzle), jobs (pg-boss). Routes stay thin, logic is in `services/` |
| `apps/api/src/services/pipeline.ts` | Recording → transcript → notes. Start here for "notes are missing"                      |
| `apps/web`                          | Website and dashboard (React, TanStack Router and Query)                                |
| `apps/extension`                    | WXT extension: `background` decides, `offscreen` records, `popup` is the UI             |
| `packages/ui`                       | Design system: tokens, components, Storybook. See `docs/design-system.md`               |
| `packages/api-client`               | Generated from the API's OpenAPI spec, plus helpers web and extension share             |
| `apps/e2e`                          | Browser tests with a pretend API                                                        |

## Rules

- **Generated files:** never edit `packages/api-client/src/gen`, `packages/openapi` or
  `routeTree.gen.ts`. After changing an API route run `pnpm gen`; after `db/schema.ts`, `pnpm db:generate`.
- **Design:** colours, corners and type only from `packages/ui` tokens. A test fails otherwise. Reuse a
  component before writing one, and give new shared components a story.
- **Server data:** use the generated Query options. A page with several queries gets a hook, like
  `use-meeting.ts`. Failed mutations show a toast by themselves (`main.tsx`).
- **Every query a page depends on needs a loading, an error and an empty state.**
- **Jobs** run more than once, so they must be safe to repeat. Throw `PermanentError` when retrying
  can't help; anything else is retried.
- **Extension and API ship separately.** Published extensions stay in use for weeks, so never break
  `bridge.ts` messages or the API routes they call.
- **Errors:** report with `reportError`, using ids only. Meeting content and names never go to Sentry.
- **Analytics:** count with `track`, using ids, numbers and fixed words only. A new kind of data needs the
  privacy page updated first.
- **Consent:** nothing records before the user agrees, and Stop must always work.
- Before adding a library, check that the platform or an installed one can't do it.
- Write for users in short, plain words.

## Checks

```
pnpm check && pnpm typecheck && pnpm test && pnpm unused   # quick, no services needed
pnpm e2e          # builds, then website + dashboard + extension in Chromium
pnpm eval:notes   # real model, small cost: run after changing the prompt, model or notes format
```
A bug fix starts with a test that fails. CI runs everything except `eval:notes`.
