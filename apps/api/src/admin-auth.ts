import { hkdfSync } from "node:crypto";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { db } from "./db/client.js";
import * as schema from "./db/schema.js";
import { env } from "./env.js";

/** Accounts are named by id, because anyone could sign up with an unclaimed email address. */
export const isAdmin = (userId: string) => env().ADMIN_USER_IDS.includes(userId);

/**
 * The sign-in for /admin. It checks the same accounts as the product, but shares no session with it:
 * it has its own cookie, signed with its own secret, so being signed in to Debrief opens nothing
 * here. Nobody can sign up, and only an approved account ever gets a session.
 */
function create() {
  const e = env();
  return betterAuth({
    baseURL: e.PUBLIC_API_URL,
    basePath: "/api/admin-auth",
    secret: Buffer.from(
      hkdfSync("sha256", e.BETTER_AUTH_SECRET, "", "debrief-admin-session", 32),
    ).toString("hex"),
    database: drizzleAdapter(db(), {
      provider: "pg",
      schema: {
        user: schema.user,
        session: schema.session,
        account: schema.account,
        verification: schema.verification,
      },
    }),
    emailAndPassword: { enabled: true, disableSignUp: true },
    socialProviders:
      e.GOOGLE_CLIENT_ID && e.GOOGLE_CLIENT_SECRET
        ? {
            google: {
              clientId: e.GOOGLE_CLIENT_ID,
              clientSecret: e.GOOGLE_CLIENT_SECRET,
              disableSignUp: true,
              prompt: "select_account",
            },
          }
        : {},
    trustedOrigins: [e.WEB_URL],
    databaseHooks: {
      session: {
        create: {
          before: async ({ userId }) => {
            if (!isAdmin(userId)) return false;
          },
        },
      },
    },
    session: { expiresIn: 60 * 60 * 24 * 7 },
    advanced: {
      cookiePrefix: "debrief-admin",
      ipAddress: { ipAddressHeaders: ["x-real-ip"] },
    },
  });
}

let instance: ReturnType<typeof create> | undefined;
export function adminAuth() {
  instance ??= create();
  return instance;
}
