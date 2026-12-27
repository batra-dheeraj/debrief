import { client } from "./gen/client.gen";

export * from "./bridge";
export * from "./gen";
export * from "./gen/@tanstack/react-query.gen";
export * as schemas from "./gen/zod.gen";
export { client };

/** Errors thrown by the generated client are the API's `{ error }` body. */
export function isApiError(err: unknown): err is { error: string } {
  return !!err && typeof err === "object" && "error" in err && typeof err.error === "string";
}

export function errorMessage(err: unknown): string {
  if (isApiError(err)) return err.error;
  if (err instanceof Error) return err.message;
  return "Something went wrong";
}

/**
 * Configure the shared client.
 * - Dashboard: cookie session, so `credentials: "include"`.
 * - Extension: bearer token from storage, via `getToken`.
 */
export function configureApiClient(opts: {
  baseUrl: string;
  getToken?: () => Promise<string | null | undefined> | string | null | undefined;
}) {
  client.setConfig({
    baseUrl: opts.baseUrl,
    credentials: opts.getToken ? "omit" : "include",
    throwOnError: true,
  });
  if (opts.getToken) {
    const getToken = opts.getToken;
    client.interceptors.request.use(async (request) => {
      const token = await getToken();
      if (token) request.headers.set("Authorization", `Bearer ${token}`);
      return request;
    });
  }
}
