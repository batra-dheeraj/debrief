import { type SendEventData, sendEvent } from "@debrief/api-client";
import { apiClientFor } from "./api";
import { type Auth, authItem, consentItem, type Step, stepsItem } from "./state";

type Reason = SendEventData["body"]["reason"];
const MAX_KEPT = 50;
const MAX_AGE_MS = 29 * 86_400_000;

/**
 * Counts a step, using fixed words only. Nothing is kept before the user agrees to the notice, and
 * nothing is sent before they connect their account. Never throws, so it can't get in the way.
 */
export async function count(event: Step["event"], reason?: Reason, name?: Step["name"]) {
  try {
    if ((navigator as { globalPrivacyControl?: boolean }).globalPrivacyControl) return;
    // Read together, right away: disconnecting clears the account a moment later.
    const [consented, auth] = await Promise.all([consentItem.getValue(), authItem.getValue()]);
    if (!consented) return;
    const step: Step = { event, reason, name, at: Date.now() };
    if (auth) return await sendSteps(auth, [step]);
    await stepsItem.setValue([...(await stepsItem.getValue()), step].slice(-MAX_KEPT));
  } catch {
    // A lost count is fine.
  }
}

/** Sends what happened before the account was connected. */
export async function countKeptSteps() {
  try {
    const auth = await authItem.getValue();
    if (!auth) return;
    const steps = await stepsItem.getValue();
    await stepsItem.setValue([]);
    await sendSteps(auth, steps);
  } catch {
    // A lost count is fine.
  }
}

async function sendSteps(auth: NonNullable<Auth>, steps: Step[]) {
  apiClientFor(auth.apiUrl, auth.token);
  const recent = steps.filter(({ at }) => Date.now() - at < MAX_AGE_MS);
  await Promise.all(
    recent.map(({ event, reason, name, at }) =>
      sendEvent({
        body: {
          ...{ event, reason, name, visitorId: crypto.randomUUID(), device: "chrome" as const },
          secondsAgo: Math.max(0, Math.round((Date.now() - at) / 1000)),
        },
        // The popup often closes right after a click.
        keepalive: true,
      }),
    ),
  );
}
