/** In production the API serves this app, so both share one origin unless VITE_API_URL is set. */
export const API_URL =
  import.meta.env.VITE_API_URL ??
  (import.meta.env.PROD ? window.location.origin : "http://localhost:8787");
export const REPO_URL = "https://github.com/batra-dheeraj/debrief";
export const LINKEDIN_URL = "https://www.linkedin.com/in/batradheeraj20/";
