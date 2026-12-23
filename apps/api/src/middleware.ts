import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import { auth } from "./auth.js";
import type { AppEnv } from "./context.js";

/** Accepts either the dashboard's session cookie or the extension's bearer token. */
export const requireAuth = createMiddleware<AppEnv>(async (c, next) => {
  const session = await auth().api.getSession({ headers: c.req.raw.headers });
  if (!session) throw new HTTPException(401, { message: "Unauthorized" });
  c.set("userId", session.user.id);
  await next();
});
