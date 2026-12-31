import { serveStatic } from "@hono/node-server/serve-static";
import { OpenAPIHono } from "@hono/zod-openapi";
import { Scalar } from "@scalar/hono-api-reference";
import type { Context } from "hono";
import { cors } from "hono/cors";
import { HTTPException } from "hono/http-exception";
import { logger } from "hono/logger";
import { adminAuth } from "./admin-auth.js";
import { auth } from "./auth.js";
import type { AppEnv } from "./context.js";
import { env } from "./env.js";
import { reportError } from "./lib/error-reports.js";
import { requireAdmin, requireAuth } from "./middleware.js";
import { accountRoutes } from "./routes/account.js";
import { adminRoutes } from "./routes/admin.js";
import { contentRoutes } from "./routes/content.js";
import { meetingRoutes } from "./routes/meetings.js";
import { publicRoutes } from "./routes/public.js";
import { recordingRoutes } from "./routes/recording.js";
import { webhookRoutes } from "./routes/webhooks.js";

export const OPENAPI_DOC = {
  openapi: "3.1.0",
  info: {
    title: "Debrief API",
    version: "1.0.0",
    description:
      "Record Google Meet calls, transcribe them with AssemblyAI and get structured notes.",
  },
  servers: [{ url: "http://localhost:8787", description: "Local" }],
  tags: [
    { name: "Meetings" },
    { name: "Recording" },
    { name: "Transcript" },
    { name: "Notes" },
    { name: "Account" },
    { name: "Admin" },
  ],
};

/** Versioned, documented API. Built without touching env so the spec can be exported offline. */
export function createApiRoutes() {
  const v1 = new OpenAPIHono<AppEnv>({
    defaultHook: (result, c) => {
      if (!result.success) {
        return c.json(
          { error: result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") },
          400,
        );
      }
    },
  });
  v1.openAPIRegistry.registerComponent("securitySchemes", "bearerAuth", {
    type: "http",
    scheme: "bearer",
    description: "Session token issued to the Chrome extension",
  });
  v1.openAPIRegistry.registerComponent("securitySchemes", "cookieAuth", {
    type: "apiKey",
    in: "cookie",
    name: "better-auth.session_token",
  });
  v1.openAPIRegistry.registerComponent("securitySchemes", "adminCookie", {
    type: "apiKey",
    in: "cookie",
    name: "debrief-admin.session_token",
  });
  // Public routes are registered before the auth middleware so they answer without a session.
  v1.route("/", publicRoutes);
  // So are the admin routes, which have a sign-in of their own.
  v1.use("/admin/*", requireAdmin);
  v1.route("/", adminRoutes);
  v1.use("*", requireAuth);
  v1.route("/", meetingRoutes);
  v1.route("/", recordingRoutes);
  v1.route("/", contentRoutes);
  v1.route("/", accountRoutes);
  return v1;
}

export function getOpenApiDocument(url?: string) {
  const root = new OpenAPIHono();
  root.route("/v1", createApiRoutes());
  return root.getOpenAPI31Document(url ? { ...OPENAPI_DOC, servers: [{ url }] } : OPENAPI_DOC);
}

export function createApp() {
  const e = env();
  const app = new OpenAPIHono();
  app.use("*", logger());
  app.use(
    "*",
    cors({
      origin: (origin) => {
        if (origin === e.WEB_URL) return origin;
        if (origin.startsWith("chrome-extension://")) {
          return !e.EXTENSION_ID || origin === `chrome-extension://${e.EXTENSION_ID}`
            ? origin
            : null;
        }
        return null;
      },
      credentials: true,
      allowHeaders: ["Content-Type", "Authorization"],
      allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      exposeHeaders: ["set-auth-token", "Content-Disposition"],
    }),
  );

  app.get("/health", (c) => c.json({ ok: true }));
  app.on(["GET", "POST"], "/api/auth/*", (c) => auth().handler(c.req.raw));
  app.on(["GET", "POST"], "/api/admin-auth/*", (c) => adminAuth().handler(c.req.raw));
  app.route("/webhooks", webhookRoutes);
  app.route("/v1", createApiRoutes());
  app.get("/openapi.json", (c) => c.json(getOpenApiDocument(e.PUBLIC_API_URL)));
  app.get("/docs", Scalar({ url: "/openapi.json", pageTitle: "Debrief API" }));

  if (e.WEB_DIST) {
    const root = e.WEB_DIST;
    // Pages are checked for a new release each time they open. Built assets get a new name instead.
    const onFound = (path: string, c: Context) =>
      c.header(
        "Cache-Control",
        /[\\/]assets[\\/]/.test(path) ? "public, max-age=31536000, immutable" : "no-cache",
      );
    app.use("*", serveStatic({ root, onFound }));
    // Client-side routes such as /login get the app shell; unknown API paths and assets stay 404.
    const shell = serveStatic({ root, path: "index.html", onFound });
    app.get("*", (c, next) =>
      /^\/(v1|api|webhooks|assets|downloads)(\/|$)/.test(c.req.path) ? next() : shell(c, next),
    );
  }

  app.onError((err, c) => {
    if (err instanceof HTTPException) return c.json({ error: err.message }, err.status);
    reportError("api", err);
    return c.json({ error: "Internal server error" }, 500);
  });
  app.notFound((c) => c.json({ error: "Not found" }, 404));
  return app;
}
