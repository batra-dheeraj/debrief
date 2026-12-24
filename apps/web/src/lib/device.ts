/** The extension needs Chrome on a computer, but shared links are mostly opened on phones. */
export type Device = "phone" | "other-browser" | "chrome";

export function detectDevice(ua = navigator.userAgent): Device {
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return "phone";
  return /Chrome\//.test(ua) ? "chrome" : "other-browser";
}

/** Opens the share sheet, or copies the link. Resolves to true when the link was copied. */
export async function shareSite(): Promise<boolean> {
  const url = window.location.origin;
  if (navigator.share) {
    await navigator.share({ title: "Debrief", url }).catch(() => {});
    return false;
  }
  await navigator.clipboard.writeText(url);
  return true;
}
