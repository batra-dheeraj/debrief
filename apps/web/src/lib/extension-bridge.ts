/**
 * The Debrief extension injects a content script into /extension/connect.
 * We talk to it with window.postMessage, so the dashboard needs no extension ID.
 */
export const BRIDGE = {
  ping: "DICTAI_PING",
  ready: "DICTAI_EXTENSION_READY",
  token: "DICTAI_EXTENSION_TOKEN",
  ack: "DICTAI_EXTENSION_CONNECTED",
} as const;

export function waitForMessage(type: string, timeoutMs: number): Promise<MessageEvent | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      window.removeEventListener("message", onMessage);
      resolve(null);
    }, timeoutMs);
    function onMessage(e: MessageEvent) {
      if (e.source !== window || e.data?.type !== type) return;
      clearTimeout(timer);
      window.removeEventListener("message", onMessage);
      resolve(e);
    }
    window.addEventListener("message", onMessage);
  });
}

export async function detectExtension(): Promise<{ version?: string } | null> {
  const wait = waitForMessage(BRIDGE.ready, 1500);
  window.postMessage({ type: BRIDGE.ping }, window.location.origin);
  const e = await wait;
  return e ? { version: e.data.version } : null;
}

export async function sendTokenToExtension(token: string, apiUrl: string): Promise<boolean> {
  const wait = waitForMessage(BRIDGE.ack, 3000);
  window.postMessage(
    { type: BRIDGE.token, token, apiUrl, webUrl: window.location.origin },
    window.location.origin,
  );
  return !!(await wait);
}
