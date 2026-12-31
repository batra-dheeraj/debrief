import { createAuthClient } from "better-auth/react";
import { API_URL } from "./config";

/** Better Auth's own endpoints (/api/auth/*) are outside the OpenAPI spec by design. */
export const authClient = createAuthClient({ baseURL: API_URL });

/** The separate sign-in for /admin. It shares no session with the dashboard. */
export const adminAuthClient = createAuthClient({ baseURL: API_URL, basePath: "/api/admin-auth" });
