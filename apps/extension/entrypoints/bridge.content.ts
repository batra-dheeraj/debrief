import { defineContentScript } from "wxt/utils/define-content-script";
import type { BackgroundMessage } from "@/lib/messages";

/**
 * Runs on the Debrief dashboard. Relays the token from /extension/connect to the background
 * worker via window.postMessage, so the dashboard needs no extension ID.
 */
export default defineContentScript({
  matches: [import.meta.env.WXT_WEB_MATCH ?? "http://localhost/*"],
  main() {
    window.addEventListener("message", async (e: MessageEvent) => {
      if (e.source !== window || e.origin !== location.origin) return;
      const data = e.data as { type?: string; token?: string; apiUrl?: string; webUrl?: string };
      if (data?.type === "DICTAI_PING") {
        window.postMessage(
          { type: "DICTAI_EXTENSION_READY", version: chrome.runtime.getManifest().version },
          location.origin,
        );
      }
      if (data?.type === "DICTAI_EXTENSION_TOKEN" && data.token && data.apiUrl && data.webUrl) {
        const msg: BackgroundMessage = {
          type: "connect",
          token: data.token,
          apiUrl: data.apiUrl,
          webUrl: data.webUrl,
        };
        const res = await chrome.runtime.sendMessage(msg);
        if (res?.ok) window.postMessage({ type: "DICTAI_EXTENSION_CONNECTED" }, location.origin);
      }
    });
  },
});
