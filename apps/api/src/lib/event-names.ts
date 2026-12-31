/**
 * What the website and the extension may report. Everything is a fixed word from these lists, so
 * nobody's content can be sent by mistake. Add a word here, run `pnpm gen`, then use it.
 */

/** Pages by kind. The page of one meeting is "/meetings/one", never its real address. */
export const PAGES = [
  ...["/", "/signup", "/login", "/help", "/privacy"],
  ...["/meetings", "/meetings/one", "/settings", "/extension/connect"],
] as const;

/** Sent before signing in, too. */
export const VISITOR_EVENTS = [
  "page viewed",
  "section seen",
  "guide step seen",
  "clicked",
  "demo finished",
  "install clicked",
  "sign-up started",
  "sign-up failed",
  "sign-in failed",
] as const;

export const USER_EVENTS = [
  // Setting up
  "signed in",
  "setup opened",
  "setup step seen",
  "setup step slow",
  "extension found",
  "extension not found",
  "connection worked",
  "connection failed",
  // In the extension
  "extension agreed",
  "microphone allowed",
  "microphone blocked",
  "popup opened",
  "popup clicked",
  "recording refused",
  "recording stopped",
  "upload failed",
  "upload retried",
  "upload dismissed",
  // Using the dashboard
  "notes opened",
  "searched",
  "audio played",
  "meeting renamed",
  "speaker named",
  "meeting deleted",
  // Adding an AssemblyAI key
  "key offer seen",
  "key offer clicked",
  "key steps seen",
  "AssemblyAI opened",
] as const;

/** Which button or link was clicked, or which part of a page was seen. */
export const NAMES = [
  // Website
  "top bar how it works",
  "top bar demo",
  "top bar questions",
  "top bar sign in",
  "top bar dashboard",
  "top bar add to chrome",
  "hero add to chrome",
  "hero dashboard",
  "hero phone setup",
  "hero watch demo",
  "features",
  "questions",
  "question",
  "install",
  "demo",
  "guide add",
  "guide download",
  "guide extensions",
  "guide load",
  "guide agree",
  "guide connect",
  "guide record",
  "guide copy address",
  "phone share link",
  "phone email link",
  "phone copy link",
  "footer help",
  "footer privacy",
  "footer source code",
  "footer github",
  "footer linkedin",
  // Signing in
  "google",
  "switch to sign up",
  "switch to sign in",
  // Setting up
  "step install",
  "step connect",
  "step record",
  "step use a computer",
  "step use chrome",
  "popup connect",
  "popup record",
  "popup allow microphone",
  "installed it",
  "connect extension",
  "reconnect extension",
  "start test call",
  "see meetings",
  "copy setup link",
  // Dashboard
  "sidebar meetings",
  "sidebar extension",
  "sidebar settings",
  "sidebar help",
  "menu settings",
  "theme",
  "log out",
  "open meeting",
  "older meetings",
  "all to-dos",
  "to-do meeting",
  "settings connect extension",
  "delete account",
  // One meeting
  "meeting menu",
  "copy notes",
  "export notes",
  "write notes again",
  "delete meeting",
  "rename meeting",
  "retry meeting",
  "failed meeting key",
  "notes tab",
  "transcript tab",
  "topic",
  "transcript line",
] as const;

/** Why something failed, or how it ended. */
export const REASONS = [
  "already has an account",
  "wrong email or password",
  "no answer from debrief",
  "no answer from extension",
  "not connected",
  "already recording",
  "not in a call",
  "meeting not created",
  "no audio",
  "button",
  "shortcut",
  "left the call",
  "disconnected",
  "other",
] as const;
