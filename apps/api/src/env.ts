import { z } from "zod";

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().default(8787),
  /** Public base URL of this API (used for auth callbacks and AssemblyAI webhooks). */
  PUBLIC_API_URL: z.url().default("http://localhost:8787"),
  /** Dashboard origin, allowed for CORS + auth redirects. */
  WEB_URL: z.url().default("http://localhost:5173"),
  /** Folder with the built dashboard. When set, the API serves it too. */
  WEB_DIST: z.string().optional(),
  /** Chrome Web Store listing. Until it is set, the site offers the extension as a download. */
  CHROME_STORE_URL: z.url().optional(),
  /** Chrome extension ID, allowed as a trusted origin. Optional in dev. */
  EXTENSION_ID: z.string().optional(),
  /** Sentry project addresses, for error alerts. Unset means off. */
  SENTRY_DSN: z.url().optional(),
  SENTRY_WEB_DSN: z.url().optional(),
  /**
   * PostHog, for product analytics. Unset means off. The project key sends events; the personal key
   * (scopes: person:write, query:read) and project number delete them with the account, and read
   * totals for the admin page.
   */
  POSTHOG_KEY: z.string().optional(),
  POSTHOG_PERSONAL_API_KEY: z.string().optional(),
  POSTHOG_PROJECT_ID: z.string().optional(),
  POSTHOG_REGION: z.enum(["eu", "us"]).default("eu"),
  /** Ids of the only accounts that can sign in at /admin/login, separated by commas. */
  ADMIN_USER_IDS: z
    .string()
    .default("")
    .transform((ids) => ids.split(",").flatMap((id) => id.trim() || [])),
  /** Set by Railway. Marks which release an error came from. */
  RAILWAY_DEPLOYMENT_ID: z.string().optional(),
  DATABASE_URL: z.string().min(1),
  BETTER_AUTH_SECRET: z.string().min(32),
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  S3_ENDPOINT: z.url().optional(),
  S3_REGION: z.string().default("us-east-1"),
  S3_BUCKET: z.string().min(1),
  S3_ACCESS_KEY_ID: z.string().min(1),
  S3_SECRET_ACCESS_KEY: z.string().min(1),
  S3_FORCE_PATH_STYLE: z
    .enum(["true", "false"])
    .default("true")
    .transform((v) => v === "true"),
  /** Total recording minutes each user may transcribe. Leave unset for no limit. */
  MAX_MINUTES_PER_USER: z.coerce.number().positive().optional(),
  ASSEMBLYAI_API_KEY: z.string().min(1),
  ASSEMBLYAI_BASE_URL: z.url().default("https://api.assemblyai.com"),
  ASSEMBLYAI_LLM_BASE_URL: z.url().default("https://llm-gateway.assemblyai.com/v1"),
  ASSEMBLYAI_SPEECH_MODEL: z.string().default("assemblyai-stt-3-7"),
  ASSEMBLYAI_LLM_MODEL: z.string().default("gemma-4-31b"),
  /** Which LLM writes the structured notes. */
  NOTES_LLM_PROVIDER: z.enum(["anthropic", "claude-code", "assemblyai"]).default("assemblyai"),
  /** Required when NOTES_LLM_PROVIDER=anthropic. */
  ANTHROPIC_API_KEY: z.string().optional(),
  ANTHROPIC_MODEL: z.string().default("claude-opus-5-5"),
  /** Shared secret AssemblyAI echoes back on webhook calls. */
  WEBHOOK_SECRET: z.string().min(16),
  /** Set to "false" to rely on the poller only (e.g. local dev without a public URL). */
  WEBHOOKS_ENABLED: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
});

export type Env = z.infer<typeof EnvSchema>;

const CheckedEnvSchema = EnvSchema.refine(
  (e) => e.NOTES_LLM_PROVIDER !== "anthropic" || Boolean(e.ANTHROPIC_API_KEY),
  { path: ["ANTHROPIC_API_KEY"], message: "Required when NOTES_LLM_PROVIDER=anthropic" },
)
  .refine((e) => e.NOTES_LLM_PROVIDER !== "claude-code" || e.NODE_ENV !== "production", {
    path: ["NOTES_LLM_PROVIDER"],
    message: "claude-code uses a personal Claude login and is for local use only",
  })
  .refine((e) => !e.POSTHOG_KEY || (e.POSTHOG_PERSONAL_API_KEY && e.POSTHOG_PROJECT_ID), {
    path: ["POSTHOG_KEY"],
    message:
      "Needs POSTHOG_PERSONAL_API_KEY and POSTHOG_PROJECT_ID too, to delete people's data with their account",
  });

let cached: Env | undefined;

/** Parsed lazily so that tooling (e.g. OpenAPI export) can import routes without real secrets. */
export function env(): Env {
  if (!cached) {
    const parsed = CheckedEnvSchema.safeParse(process.env);
    if (!parsed.success) {
      console.error("Invalid environment:\n", z.prettifyError(parsed.error));
      throw new Error("Invalid environment configuration");
    }
    cached = parsed.data;
  }
  return cached;
}
