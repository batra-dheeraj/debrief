import { createTransport, flush } from "@sentry/node";
import { expect, it, vi } from "vitest";

vi.mock("../env.js", () => ({
  env: () => ({ SENTRY_DSN: "https://key@sentry.test/1", NODE_ENV: "test" }),
}));
const { reportError, startErrorReports, withoutContent } = await import("./error-reports.js");

/** Built here, because reports include nearby lines of our own code, such as this test. */
const SAID = ["Priya", "resigns"].join(" ");

it("sends the error and meeting id, but nothing people said", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const sent: string[] = [];
  startErrorReports({
    transport: (options) =>
      createTransport(options, async ({ body }) => {
        sent.push(typeof body === "string" ? body : new TextDecoder().decode(body));
        return { statusCode: 200 };
      }),
  });
  let parseError: unknown;
  try {
    JSON.parse(`{"tldr": ${SAID}}`);
  } catch (err) {
    parseError = err;
  }
  const query = new Error(`Failed query: insert into "notes"\nparams: ${SAID}`, {
    cause: new Error(`bad value "${SAID}"`),
  });
  reportError("notes", parseError, { meetingId: "m1" });
  reportError("notes", query);
  await flush();
  const all = sent.join("\n");
  expect(all).toContain("SyntaxError");
  expect(all).toContain("Failed query");
  expect(all).toContain("m1");
  for (const word of SAID.split(" ")) expect(all).not.toContain(word);
});

it.each([
  ["AssemblyAI 503: busy", "AssemblyAI 503: busy"],
  ['Unexpected token P, "{"a": Priya" is not valid JSON', /^Unexpected token P, [^P]*$/],
  ['AssemblyAI 400: {"error":"Priya said"}', /^AssemblyAI 400: [^P]*$/],
])("keeps what is useful in %s", (message, expected) => {
  expect(withoutContent(message)).toMatch(expected);
});
