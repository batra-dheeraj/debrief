import { z } from "zod";
import { env } from "../env.js";
import { PermanentError } from "./errors.js";

/** Thin fetch client for the AssemblyAI REST APIs we use (async STT + LLM Gateway). */

/** Rejected by AssemblyAI. Rate limits and outages are plain errors instead, so jobs retry them. */
export class AssemblyAIError extends PermanentError {}

/** The key is wrong or its account has no credit, so the same request may work with another key. */
export class AssemblyAIAccountError extends AssemblyAIError {}

const REQUEST_TIMEOUT_MS = 180_000;
const UPLOAD_TIMEOUT_MS = 600_000;
const CHECK_TIMEOUT_MS = 15_000;

type Init = RequestInit & {
  json?: unknown;
  /** The user's own key. Debrief's is used when unset. */
  apiKey?: string;
};

async function aai<T>(url: string, init: Init = {}): Promise<T> {
  const { json, headers, apiKey, ...rest } = init;
  const res = await fetch(url, {
    // Without a limit, one silent connection would hold a job until the queue gives up on it.
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    ...rest,
    headers: {
      authorization: apiKey ?? env().ASSEMBLYAI_API_KEY,
      ...(json !== undefined ? { "content-type": "application/json" } : {}),
      ...headers,
    },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    const message = `AssemblyAI ${res.status}: ${body.slice(0, 500)}`;
    const temporary = res.status === 408 || res.status === 429 || res.status >= 500;
    if (temporary) throw new Error(message);
    // An empty balance is a 400, like any bad request, so only the text tells them apart.
    const account = [401, 402, 403].includes(res.status) || /account balance/i.test(body);
    throw account ? new AssemblyAIAccountError(message) : new AssemblyAIError(message);
  }
  return (await res.json()) as T;
}

/** Whether AssemblyAI accepts this key. Throws when it can't be asked. */
export async function isKeyAccepted(apiKey: string): Promise<boolean> {
  if (!/^[\w-]+$/.test(apiKey)) return false;
  try {
    await aai(`${env().ASSEMBLYAI_BASE_URL}/v2/transcript?limit=1`, {
      apiKey,
      signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
    });
    return true;
  } catch (err) {
    if (err instanceof AssemblyAIAccountError) return false;
    throw err;
  }
}

/** Uploads raw audio to AssemblyAI so it works even when our storage isn't publicly reachable. */
export async function uploadAudio(
  body: ReadableStream<Uint8Array> | Uint8Array,
  apiKey?: string,
): Promise<string> {
  const res = await aai<{ upload_url: string }>(`${env().ASSEMBLYAI_BASE_URL}/v2/upload`, {
    method: "POST",
    apiKey,
    signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
    headers: { "content-type": "application/octet-stream" },
    body: body as RequestInit["body"],
    // Required by Node's fetch when streaming a request body.
    ...({ duplex: "half" } as object),
  });
  return res.upload_url;
}

export type SubmitOptions = {
  audioUrl: string;
  webhookUrl?: string;
  webhookSecret?: string;
  /** Detected from the audio when unset. */
  language?: string;
  /** Stop transcribing here, even if the audio is longer. */
  endAtMs?: number;
  apiKey?: string;
};

export async function submitTranscript(opts: SubmitOptions): Promise<{ id: string }> {
  const e = env();
  return aai(`${e.ASSEMBLYAI_BASE_URL}/v2/transcript`, {
    method: "POST",
    apiKey: opts.apiKey,
    json: {
      audio_url: opts.audioUrl,
      speech_models: [e.ASSEMBLYAI_SPEECH_MODEL, "universal-2"],
      speaker_labels: true,
      ...(opts.language ? { language_code: opts.language } : { language_detection: true }),
      punctuate: true,
      format_text: true,
      ...(opts.endAtMs !== undefined ? { audio_end_at: opts.endAtMs } : {}),
      ...(opts.webhookUrl
        ? {
            webhook_url: opts.webhookUrl,
            webhook_auth_header_name: "X-Debrief-Webhook-Secret",
            webhook_auth_header_value: opts.webhookSecret,
          }
        : {}),
    },
  });
}

export const TranscriptResponse = z.object({
  id: z.string(),
  status: z.enum(["queued", "processing", "completed", "error"]),
  error: z.string().nullish(),
  text: z.string().nullish(),
  language_code: z.string().nullish(),
  confidence: z.number().nullish(),
  audio_duration: z.number().nullish(),
  speech_model_used: z.string().nullish(),
  utterances: z
    .array(
      z.object({
        speaker: z.string(),
        start: z.number(),
        end: z.number(),
        text: z.string(),
        confidence: z.number().nullish(),
      }),
    )
    .nullish(),
});
export type TranscriptResponse = z.infer<typeof TranscriptResponse>;

export async function getTranscript(id: string, apiKey?: string): Promise<TranscriptResponse> {
  const raw = await aai<unknown>(`${env().ASSEMBLYAI_BASE_URL}/v2/transcript/${id}`, { apiKey });
  return TranscriptResponse.parse(raw);
}

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

const ChatResponse = z.object({
  choices: z
    .array(
      z.object({
        message: z.object({ content: z.string().nullish() }),
        finish_reason: z.string().nullish(),
      }),
    )
    .min(1),
});

/** AssemblyAI LLM Gateway, OpenAI-style chat completions with JSON-schema structured output. */
export async function chatJson(opts: {
  messages: ChatMessage[];
  schemaName: string;
  jsonSchema: Record<string, unknown>;
  apiKey?: string;
}): Promise<{ content: string; model: string }> {
  const e = env();
  const raw = await aai<unknown>(`${e.ASSEMBLYAI_LLM_BASE_URL}/chat/completions`, {
    method: "POST",
    apiKey: opts.apiKey,
    json: {
      model: e.ASSEMBLYAI_LLM_MODEL,
      messages: opts.messages,
      max_tokens: 16_000,
      response_format: {
        type: "json_schema",
        json_schema: { name: opts.schemaName, schema: opts.jsonSchema, strict: true },
      },
      post_processing_steps: [{ type: "json-repair" }],
    },
  });
  const parsed = ChatResponse.parse(raw);
  const choice = parsed.choices[0];
  // The JSON is repaired after a cut-off, so without this check the lists at the end go missing.
  if (choice?.finish_reason === "length") {
    throw new PermanentError("This meeting is too long to write notes for in one go");
  }
  return {
    content: choice?.message.content ?? "",
    model: e.ASSEMBLYAI_LLM_MODEL,
  };
}
