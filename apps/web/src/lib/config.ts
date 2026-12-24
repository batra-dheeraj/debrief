/** In production the API serves this app, so both share one origin unless VITE_API_URL is set. */
export const API_URL =
  import.meta.env.VITE_API_URL ??
  (import.meta.env.PROD ? window.location.origin : "http://localhost:8787");
export const REPO_URL = "https://github.com/batra-dheeraj/debrief";
/** Chrome extension ID, used to hand the extension its token. */
export const EXTENSION_ID = import.meta.env.VITE_EXTENSION_ID ?? "";
