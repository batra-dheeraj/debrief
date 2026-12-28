import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { bearer } from "better-auth/plugins";
import { db } from "./db/client.js";
import * as schema from "./db/schema.js";
import { env } from "./env.js";
import { track } from "./lib/analytics.js";

function create() {
  const e = env();
  return betterAuth({
    baseURL: e.PUBLIC_API_URL,
    secret: e.BETTER_AUTH_SECRET,
    database: drizzleAdapter(db(), {
      provider: "pg",
      schema: {
        user: schema.user,
        session: schema.session,
        account: schema.account,
        verification: schema.verification,
      },
    }),
    emailAndPassword: { enabled: true },
    socialProviders:
      e.GOOGLE_CLIENT_ID && e.GOOGLE_CLIENT_SECRET
        ? { google: { clientId: e.GOOGLE_CLIENT_ID, clientSecret: e.GOOGLE_CLIENT_SECRET } }
        : {},
    trustedOrigins: [
      e.WEB_URL,
      ...(e.EXTENSION_ID ? [`chrome-extension://${e.EXTENSION_ID}`] : []),
    ],
    databaseHooks: {
      user: {
        create: {
          after: async (user, ctx) =>
            track(user.id, "account created", {
              method: ctx?.path === "/sign-up/email" ? "email" : "google",
            }),
        },
      },
    },
    session: { expiresIn: 60 * 60 * 24 * 30 },
    // Railway's proxy sets X-Real-IP. Without it, all visitors share one login rate limit.
    advanced: { ipAddress: { ipAddressHeaders: ["x-real-ip"] } },
    plugins: [bearer()],
  });
}

let instance: ReturnType<typeof create> | undefined;
export function auth() {
  instance ??= create();
  return instance;
}
