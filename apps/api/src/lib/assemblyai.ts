import { z } from "zod";
import { env } from "../env.js";

/** Thin fetch client for the AssemblyAI REST APIs we use (async STT + LLM Gateway). */

export class AssemblyAIError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function aai<T>(url: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, headers, ...rest } = init;
  const res = await fetch(url, {
    ...rest,
    headers: {
      authorization: env().ASSEMBLYAI_API_KEY,
      ...(json !== undefined ? { "content-type": "application/json" } : {}),
      ...headers,
    },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new AssemblyAIError(`AssemblyAI ${res.status}: ${body.slice(0, 500)}`, res.status);
  }
  return (await res.json()) as T;
}

/** Uploads raw audio to AssemblyAI so it works even when our storage isn't publicly reachable. */
export async function uploadAudio(body: ReadableStream<Uint8Array> | Uint8Array): Promise<string> {
  const res = await aai<{ upload_url: string }>(`${env().ASSEMBLYAI_BASE_URL}/v2/upload`, {
    method: "POST",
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
  /** Stop transcribing here, even if the audio is longer. */
  endAtMs?: number;
};

export async function submitTranscript(opts: SubmitOptions): Promise<{ id: string }> {
  const e = env();
  return aai(`${e.ASSEMBLYAI_BASE_URL}/v2/transcript`, {
    method: "POST",
    json: {
      audio_url: opts.audioUrl,
      speech_models: [e.ASSEMBLYAI_SPEECH_MODEL, "universal-2"],
      speaker_labels: true,
      language_detection: true,
      punctuate: true,
      format_text: true,
      ...(opts.endAtMs !== undefined ? { audio_end_at: opts.endAtMs } : {}),
      ...(opts.webhookUrl
        ? {
            webhook_url: opts.webhookUrl,
            webhook_auth_header_name: "X-DictAI-Webhook-Secret",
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

export async function getTranscript(id: string): Promise<TranscriptResponse> {
  const raw = await aai<unknown>(`${env().ASSEMBLYAI_BASE_URL}/v2/transcript/${id}`);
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
  maxTokens?: number;
}): Promise<{ content: string; finishReason: string | null | undefined; model: string }> {
  const e = env();
  const raw = await aai<unknown>(`${e.ASSEMBLYAI_LLM_BASE_URL}/chat/completions`, {
    method: "POST",
    json: {
      model: e.ASSEMBLYAI_LLM_MODEL,
      messages: opts.messages,
      max_tokens: opts.maxTokens ?? 8000,
      response_format: {
        type: "json_schema",
        json_schema: { name: opts.schemaName, schema: opts.jsonSchema, strict: true },
      },
      post_processing_steps: [{ type: "json-repair" }],
    },
  });
  const parsed = ChatResponse.parse(raw);
  const choice = parsed.choices[0];
  return {
    content: choice?.message.content ?? "",
    finishReason: choice?.finish_reason,
    model: e.ASSEMBLYAI_LLM_MODEL,
  };
}
