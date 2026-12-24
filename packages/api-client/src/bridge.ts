/**
 * How the dashboard hands its session to the extension, through window.postMessage.
 * Published extensions already listen for these exact strings, so never change them.
 */
export const BRIDGE = {
  ping: "DICTAI_PING",
  ready: "DICTAI_EXTENSION_READY",
  token: "DICTAI_EXTENSION_TOKEN",
  ack: "DICTAI_EXTENSION_CONNECTED",
} as const;

export type BridgeToken = { token: string; apiUrl: string; webUrl: string };
