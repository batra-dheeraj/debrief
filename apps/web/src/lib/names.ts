/** Meet marks its icons like names, so icon words such as "mic_off" can slip in. */
const NOT_A_NAME = /_|^(you|devices|keep|mic|videocam|person|pan tool|more options)$/i;

/** Names to offer for a voice: people Meet showed in the call, then the account owner. */
export function suggestedNames(participants: { name: string }[], me: string): string[] {
  const seen = new Set<string>();
  return [...participants.map((p) => p.name), me]
    .map((n) => n.replace(/\s*\((you|presentation)\)$/i, "").trim())
    .filter((n) => {
      const key = n.toLowerCase();
      if (!n || NOT_A_NAME.test(n) || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}
