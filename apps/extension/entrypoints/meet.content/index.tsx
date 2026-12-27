import "@debrief/ui/tokens.css";
import { useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createShadowRootUi } from "wxt/utils/content-script-ui/shadow-root";
import { defineContentScript } from "wxt/utils/define-content-script";
import { type MeetingInfo, meetCodeFromUrl } from "@/lib/meet";
import type { BackgroundMessage, ContentMessage } from "@/lib/messages";
import { authItem, recordingItem } from "@/lib/state";
import { send, useElapsed, useStorageItem } from "@/lib/use-storage";

/** Best-effort scrape of the Meet UI; Google changes this DOM often, so every field is optional. */
function readMeetingInfo(): MeetingInfo {
  const meetCode = meetCodeFromUrl(location.href);
  let title: string | null = null;
  const t = document.querySelector("[data-meeting-title]")?.getAttribute("data-meeting-title");
  if (t?.trim()) title = t.trim();
  else {
    const docTitle = document.title.replace(/^Meet\s*[-–]\s*/, "").trim();
    if (docTitle && docTitle !== meetCode && docTitle !== "Google Meet") title = docTitle;
  }
  const names = new Set<string>();
  for (const el of document.querySelectorAll<HTMLElement>("[data-participant-id]")) {
    const name = el
      .querySelector<HTMLElement>("[data-self-name], .zWGUib, .notranslate")
      ?.textContent?.trim();
    if (name && name.length < 80) names.add(name);
  }
  return { meetCode, title, participants: [...names].map((name) => ({ name })) };
}

/**
 * Leaving a call keeps its address, so the only sign is the screen Meet shows instead. Matched on
 * its English heading: guessing from missing buttons could cut off a call that is still going.
 */
function hasLeftCall() {
  if (document.querySelector("[data-participant-id]")) return false;
  return [...document.querySelectorAll("h1")].some((h) =>
    /^you(['’]ve| have| were)? (been )?(left|removed from) the (meeting|call)/i.test(
      h.textContent?.trim() ?? "",
    ),
  );
}

const pill: React.CSSProperties = {
  position: "fixed",
  bottom: 96,
  left: 16,
  zIndex: 2147483647,
  display: "flex",
  alignItems: "center",
  gap: 8,
  padding: "8px 12px",
  borderRadius: 999,
  background: "var(--night)",
  color: "var(--on-brand)",
  font: "500 13px/1.2 system-ui, sans-serif",
  boxShadow: "var(--shadow-float)",
};

function Overlay() {
  const auth = useStorageItem(authItem);
  const rec = useStorageItem(recordingItem);
  const code = meetCodeFromUrl(location.href);
  const [dismissed, setDismissed] = useState(false);
  const elapsed = useElapsed(rec?.phase === "recording" ? rec.startedAt : undefined);
  if (!auth || !code) return null;
  const mine = rec && rec.meetCode === code;

  if (mine && rec.phase === "recording") {
    return (
      <div style={pill} role="status">
        <span style={{ width: 10, height: 10, borderRadius: 99, background: "var(--danger)" }} />
        Debrief recording · {elapsed}
        <button
          type="button"
          onClick={() => send({ type: "stop-recording" } satisfies BackgroundMessage)}
          style={{
            marginLeft: 4,
            padding: "4px 10px",
            borderRadius: 999,
            border: 0,
            background: "var(--danger)",
            color: "var(--on-brand)",
            cursor: "pointer",
            font: "inherit",
          }}
        >
          Stop
        </button>
      </div>
    );
  }
  if (mine && rec.phase === "uploading") {
    return <div style={pill}>Debrief: uploading recording…</div>;
  }
  if (rec || dismissed) return null;
  return (
    <div style={pill}>
      <span style={{ width: 10, height: 10, borderRadius: 99, background: "var(--voice)" }} />
      Click the Debrief icon (or Alt+Shift+R) to record
      <button
        type="button"
        aria-label="Dismiss"
        onClick={() => setDismissed(true)}
        style={{
          border: 0,
          background: "transparent",
          color: "var(--voice)",
          cursor: "pointer",
          font: "inherit",
        }}
      >
        ✕
      </button>
    </div>
  );
}

export default defineContentScript({
  matches: ["https://meet.google.com/*"],
  cssInjectionMode: "ui",
  async main(ctx) {
    chrome.runtime.onMessage.addListener((msg: ContentMessage, _sender, sendResponse) => {
      if (msg.type === "get-meeting-info") sendResponse(readMeetingInfo());
      return false;
    });

    ctx.setInterval(async () => {
      if (!hasLeftCall()) return;
      if ((await recordingItem.getValue())?.phase === "recording")
        await send({ type: "call-left" });
    }, 2000);

    const ui = await createShadowRootUi<Root>(ctx, {
      name: "debrief-overlay",
      position: "inline",
      anchor: "body",
      onMount(container) {
        const root = createRoot(container);
        root.render(<Overlay />);
        return root;
      },
      onRemove(root) {
        root?.unmount();
      },
    });
    ui.mount();
  },
});
