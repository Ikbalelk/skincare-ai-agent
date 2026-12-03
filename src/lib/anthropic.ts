/** Minimal Claude Messages API client (fetch only, no SDK), injectable for tests. */
import type { ToolDefinition } from "./tools.ts";

export type ImageMediaType = "image/jpeg" | "image/png" | "image/webp" | "image/gif";

export type ContentBlock =
  | { type: "text"; text: string }
  | { type: "image"; source: { type: "base64"; media_type: ImageMediaType; data: string } }
  | { type: "tool_use"; id: string; name: string; input: Record<string, unknown> }
  | { type: "tool_result"; tool_use_id: string; content: string; is_error?: boolean };

export interface Message {
  role: "user" | "assistant";
  content: string | ContentBlock[];
}

export interface CreateMessageParams {
  system: string;
  messages: Message[];
  tools: ToolDefinition[];
  max_tokens?: number;
}

export interface MessageResponse {
  content: ContentBlock[];
  stop_reason: "end_turn" | "tool_use" | "max_tokens" | "stop_sequence" | string;
  usage?: { input_tokens: number; output_tokens: number };
}

export interface LLMClient {
  createMessage(params: CreateMessageParams): Promise<MessageResponse>;
}

export function createAnthropicClient(
  apiKey = process.env.ANTHROPIC_API_KEY,
  model = process.env.ANTHROPIC_MODEL ?? "claude-sonnet-5-5",
): LLMClient {
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not set");
  return {
    async createMessage({ system, messages, tools, max_tokens = 1500 }) {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({ model, system, messages, tools, max_tokens }),
      });
      if (!res.ok) {
        throw new Error(`Anthropic API ${res.status}: ${await res.text()}`);
      }
      return (await res.json()) as MessageResponse;
    },
  };
}
