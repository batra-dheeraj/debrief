import { expect, it } from "vitest";
import { detectDevice } from "./device";

const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15";

it.each([
  [
    "Chrome on an iPhone",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) CriOS/140.0 Mobile Safari/604.1",
    5,
    "phone",
  ],
  ["an iPhone", "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148", 5, "phone"],
  [
    "Chrome on Android",
    "Mozilla/5.0 (Linux; Android 15) Chrome/140.0 Mobile Safari/537.36",
    5,
    "phone",
  ],
  ["an iPad", `${MAC} Version/18.0 Safari/605.1.15`, 5, "phone"],
  ["Safari on a Mac", `${MAC} Version/18.0 Safari/605.1.15`, 0, "other-browser"],
  ["Chrome on a Mac", `${MAC} Chrome/140.0 Safari/537.36`, 0, "chrome"],
  [
    "a Windows touch laptop",
    "Mozilla/5.0 (Windows NT 10.0) Chrome/140.0 Safari/537.36",
    10,
    "chrome",
  ],
])("recognises %s", (_, ua, touch, device) => {
  expect(detectDevice(ua, touch)).toBe(device);
});
