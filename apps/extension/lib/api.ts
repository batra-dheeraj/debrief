import { client, configureApiClient } from "@debrief/api-client";

let configuredFor: string | null = null;

/** Points the generated API client at the user's Debrief backend with their bearer token. */
export function apiClientFor(apiUrl: string, token: string) {
  const key = `${apiUrl}|${token}`;
  if (configuredFor === key) return client;
  // Interceptors are additive; reset by recreating config each time the token changes.
  client.interceptors.request.clear();
  configureApiClient({ baseUrl: apiUrl, getToken: () => token });
  configuredFor = key;
  return client;
}
