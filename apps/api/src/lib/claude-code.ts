import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { z } from "zod";

/**
 * Runs the locally installed, logged-in Claude Code CLI, so notes use the developer's own Claude
 * subscription. Personal local use only: an app serving other users must use an API key.
 */

/** The CLI ran but reported a failure (login, usage limit, bad model). Not worth retrying. */
export class ClaudeCodeError extends Error {}

const TIMEOUT_MS = 5 * 60_000;

/** Only what the CLI needs. ANTHROPIC_API_KEY is left out so it can't replace the login. */
const PASS_ENV = [
  "HOME",
  "PATH",
  "USER",
  "LOGNAME",
  "SHELL",
  "LANG",
  "TMPDIR",
  "CLAUDE_CONFIG_DIR",
  "CLAUDE_CODE_OAUTH_TOKEN",
];

export function claudeCodeEnv(source: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  return Object.fromEntries(PASS_ENV.filter((k) => source[k]).map((k) => [k, source[k]]));
}

const CliResult = z.object({
  is_error: z.boolean(),
  result: z.string().nullish(),
  structured_output: z.unknown().optional(),
});

export function parseClaudeCodeOutput(stdout: string): unknown {
  let json: unknown;
  try {
    json = JSON.parse(stdout);
  } catch {
    throw new ClaudeCodeError(`Claude Code returned unreadable output: ${stdout.slice(0, 300)}`);
  }
  const parsed = CliResult.safeParse(json);
  if (!parsed.success) throw new ClaudeCodeError("Claude Code returned an unexpected result");
  if (parsed.data.is_error) {
    throw new ClaudeCodeError(`Claude Code: ${parsed.data.result || "request failed"}`);
  }
  if (parsed.data.structured_output == null) {
    throw new Error("Claude Code returned no structured output");
  }
  return parsed.data.structured_output;
}

export async function claudeCodeJson(opts: {
  model: string;
  system: string;
  user: string;
  jsonSchema: unknown;
}): Promise<unknown> {
  const args = [
    "-p",
    "--model",
    opts.model,
    "--system-prompt",
    opts.system,
    "--output-format",
    "json",
    "--json-schema",
    JSON.stringify(opts.jsonSchema),
    // Transcripts are untrusted text: no tools, MCP servers, hooks or project context.
    "--tools",
    "",
    "--strict-mcp-config",
    "--safe-mode",
    "--no-session-persistence",
  ];
  const { stdout, stderr, code } = await new Promise<{
    stdout: string;
    stderr: string;
    code: number | null;
  }>((resolve, reject) => {
    const child = spawn("claude", args, {
      cwd: tmpdir(),
      env: claudeCodeEnv(process.env),
      timeout: TIMEOUT_MS,
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8").on("data", (d) => {
      stdout += d;
    });
    child.stderr.setEncoding("utf8").on("data", (d) => {
      stderr += d;
    });
    child.on("error", (err) =>
      reject(new ClaudeCodeError(`Could not start Claude Code: ${err.message}`)),
    );
    child.on("close", (code) => resolve({ stdout, stderr, code }));
    // The exit code reports the failure if the CLI quits before reading all input.
    child.stdin.on("error", () => {});
    child.stdin.end(opts.user);
  });
  if (!stdout.trim()) {
    throw new ClaudeCodeError(`Claude Code exited with ${code}: ${stderr.slice(0, 300)}`);
  }
  return parseClaudeCodeOutput(stdout);
}
