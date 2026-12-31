<p align="center"><img src="apps/extension/public/icon/128.png" width="72" alt="Debrief logo" /></p>

<h1 align="center">Debrief</h1>

<p align="center">
  <b>Stop taking meeting notes. Debrief does it for you.</b><br />
  Record a Google Meet call and get the summary, the decisions and who’s doing what.
</p>

<p align="center">
  <a href="https://chromewebstore.google.com/detail/debrief-meeting-recorder/fidnoddeiijikgjfdehopbakalpbdenh"><b>Add to Chrome</b></a>
  &nbsp;·&nbsp; <a href="https://debrief-notes.up.railway.app">Website</a>
  &nbsp;·&nbsp; <a href="https://debrief-notes.up.railway.app/debrief-explainer.mp4">Watch with sound (19 seconds)</a>
</p>

<p align="center">
  <a href="https://debrief-notes.up.railway.app/debrief-explainer.mp4"><img src="docs/media/demo.gif" width="800" alt="Add Debrief to Chrome, press Record in a Google Meet call, press Stop, and read the finished notes" /></a>
</p>

## What you get

**Notes for every call:** a summary, topics, decisions, open questions, and a to-do list with names
and dates.

<img src="docs/media/notes.png" width="800" alt="A meeting page with a summary, topics, action items, decisions and open questions" />

**All your meetings in one place**, with search across titles and transcripts.

<img src="docs/media/dashboard.png" width="800" alt="The dashboard with meeting totals, search and a list of recorded meetings" />

- **No bot joins your call.** The extension records from your own browser.
- **Nothing records until you agree and press Record.** Always tell everyone in the call first.
- **Transcripts show who said what**, and you can name each speaker in one tap.

The screenshots show example meetings.

## What’s inside

```
apps/api           Hono + TypeScript API (OpenAPI 3.1 via @hono/zod-openapi), Drizzle/Postgres, Better Auth, pg-boss
apps/web           React dashboard: Vite, TanStack Router + Query, shadcn/ui (sidebar-07, dashboard-01, login-03 blocks)
apps/extension     Chrome MV3 extension (WXT + React): tab + mic capture, crash-safe chunked recording, upload
packages/openapi   openapi.json, generated from the API and committed
packages/api-client  Hey API generated SDK + TanStack Query options (used by the web app and the extension)
packages/ui        shared shadcn/ui components and theme
```

## How it works

1. In a Meet call, click the Debrief toolbar icon and press **Record** (or press `Alt+Shift+R`).
   Chrome only allows tab capture after you click the extension itself, so recording starts
   from the toolbar icon. The in-call overlay shows the timer and a **Stop** button.
2. An offscreen document mixes the Meet tab audio with your microphone. It records webm/opus
   and saves 10-second chunks in IndexedDB, so a crash doesn't lose the recording.
3. When you stop, it uploads the recording through a presigned URL to S3/MinIO and calls
   `POST /v1/meetings/{id}/recording/complete`.
4. A pg-boss job streams the audio to AssemblyAI (`/v2/upload`, then `/v2/transcript` with the
   `assemblyai-stt-3-7` model and speaker labels).
   - A webhook brings the result back. A poller that runs every minute also catches finished
     transcripts, so local dev works without a public URL.
5. The speaker-labelled transcript goes to the **AssemblyAI LLM Gateway**
   (`/v1/chat/completions`) with a strict JSON schema. The output is checked with Zod and stored.
6. The dashboard polls while a meeting is processing.
   - The meeting page has notes, an action-item checklist, and a transcript you can click to
     jump the audio. You can rename speakers and export to Markdown.

Status flow: `recording → uploading → queued → transcribing → structuring → ready | failed`
(failed meetings can be retried).

## Local setup

Requirements: Node 22+, pnpm, Docker.

```bash
git clone https://github.com/batra-dheeraj/debrief.git && cd debrief
pnpm install
docker compose up -d                 # Postgres :5432, SeaweedFS S3 on :9000 (the API creates the bucket)
cp apps/api/.env.example apps/api/.env
#   fill in ASSEMBLYAI_API_KEY, BETTER_AUTH_SECRET (openssl rand -base64 32), WEBHOOK_SECRET (openssl rand -hex 24)
pnpm db:migrate
pnpm dev                             # API on http://localhost:8787 (docs at /docs), web on http://localhost:5173
pnpm --filter @debrief/extension build
```

Afterwards, `pnpm local` starts all of it in one go (`corepack pnpm local` if pnpm isn't installed). This is where testing belongs: accounts and
recordings stay on your computer, away from the live site, and nothing is counted. The extension is
called **Debrief TEST** here.

Load the extension: go to `chrome://extensions`, turn on Developer mode, click **Load unpacked**,
and pick `apps/extension/.output/chrome-mv3`. Allow the microphone when asked. Then sign up in
the dashboard and open **Chrome extension → Connect extension**.

Smoke-test AssemblyAI without the database or storage:

```bash
pnpm --filter @debrief/api script:transcribe ./sample.mp3
```

## API & codegen

- Every `/v1` route is declared with `createRoute` + Zod, so the OpenAPI spec is the contract.
  The live spec is at `GET /openapi.json` and the docs UI at `GET /docs` (Scalar).
- `pnpm gen` exports `packages/openapi/openapi.json` and regenerates the Hey API client.
  CI runs `pnpm gen:check` and fails if either one is stale.
- Better Auth's own routes (`/api/auth/*`) are not part of the spec. The dashboard uses a
  cookie session. The extension uses a bearer token from `POST /v1/extension/token`, handed
  over with `window.postMessage` on `/extension/connect`.

## Scripts

| Command                                | What it does                                            |
| -------------------------------------- | ------------------------------------------------------- |
| `pnpm dev`                             | API + web in watch mode                                 |
| `pnpm dev:extension`                   | WXT dev mode (opens Chrome with the extension loaded)   |
| `pnpm gen`                             | Export the OpenAPI spec and regenerate the client       |
| `pnpm check` / `pnpm format`           | Biome lint and format                                   |
| `pnpm typecheck` / `pnpm test`         | All packages                                            |
| `pnpm e2e`                             | Browser tests for the site, dashboard and extension     |
| `pnpm unused`                          | Finds code and libraries nothing uses                   |
| `pnpm eval:notes`                      | Checks the notes writer on the real model (uses credit) |
| `pnpm db:generate` / `pnpm db:migrate` | Drizzle migrations                                      |

## Production notes

- The root `Dockerfile` builds one service: the API, which also serves the dashboard. Set
  `PUBLIC_API_URL` and `WEB_URL` to the same public URL. Migrations run on startup.
- Set `PUBLIC_API_URL` to a public HTTPS URL and `WEBHOOKS_ENABLED=true`, so AssemblyAI calls
  back instead of waiting on the poller.
- Build the extension with `WXT_API_URL`, `WXT_WEB_URL` and `WXT_UPLOAD_ORIGIN` pointing at
  production, and set `EXTENSION_ID` on the API.
- If you use headphones, your microphone won't pick up the other speakers a second time.
  Without headphones, echo cancellation reduces the doubled audio but may not remove it.
- Set `MAX_MINUTES_PER_USER` to cap how much recording time each user can spend on your
  AssemblyAI account. A meeting started before the time runs out is still transcribed in full, up to
  4 hours. After that, users can add their own AssemblyAI key in Settings. Keys are encrypted
  with `BETTER_AUTH_SECRET`, so changing it means users have to add their keys again.
- Set `SENTRY_DSN` (server) and `SENTRY_WEB_DSN` (website) to get error alerts. Reports leave out meeting
  content and personal details.
- Set `POSTHOG_KEY`, `POSTHOG_PERSONAL_API_KEY` (scopes `person:write` and
  `query:read`) and `POSTHOG_PROJECT_ID` to count
  visits, sign-ups, recordings and failures in PostHog. All three are needed, because deleting an account
  also deletes its analytics. `POSTHOG_REGION` is `eu` unless you set `us`. The events are listed in
  `apps/api/src/lib/analytics.ts`.
- Set `ADMIN_USER_IDS` to your own account id to see how the whole product is doing at `/admin`. It shows
  totals only, never people or meetings. It has its own sign-in at `/admin/login`, which only those
  accounts can use. For Google sign-in there, add
  `<PUBLIC_API_URL>/api/admin-auth/callback/google` to the redirect addresses of your Google client.
- Recording laws vary by place. Tell participants before you record.
- The extension's `zip:store` script points at the maintainer's hosted site. Change its three URLs
  to your own before you build a release, and the preview links in `apps/web/index.html`.
- Set `CHROME_STORE_URL` once your extension is listed. Until then, set `WXT_UPLOAD_ORIGIN` when
  building the Docker image and the site offers the extension as a download.

## Fix a bug

Follow the [QA guide](docs/qa-guide.md), written for people working with Claude Code. Every change comes in
as a pull request.

## License

[MIT](LICENSE).
