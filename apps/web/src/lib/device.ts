/** The extension needs Chrome on a computer, but shared links are mostly opened on phones. */
export type Device = "phone" | "other-browser" | "chrome";

export function detectDevice(
  ua = navigator.userAgent,
  touchPoints = navigator.maxTouchPoints,
): Device {
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return "phone";
  // iPads introduce themselves as Macs, but no Mac has a touch screen.
  if (/Macintosh/.test(ua) && touchPoints > 1) return "phone";
  return /Chrome\//.test(ua) ? "chrome" : "other-browser";
}

/** Opens the share sheet. False when it was closed or isn't allowed. */
export function shareLink(url: string): Promise<boolean> {
  return navigator.share({ title: "Debrief", url }).then(
    () => true,
    () => false,
  );
}

export async function copyLink(url: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(url);
    return true;
  } catch {
    return false;
  }
}
