/** Agent loop: Claude reasons, calls tools, reads results, and answers. */
import type { ContentBlock, ImageMediaType, LLMClient, Message } from "./anthropic.ts";
import { TOOLS, executeTool } from "./tools.ts";
import type { Profile, Repo } from "./types.ts";

export interface ChatTurn {
  role: "user" | "assistant";
  text: string;
}

export interface ImageInput {
  mediaType: ImageMediaType;
  data: string; // base64, without the data: prefix
}

export interface ToolCallTrace {
  name: string;
  input: Record<string, unknown>;
  ok: boolean;
}

export interface AgentResult {
  reply: string;
  toolCalls: ToolCallTrace[];
  turns: number;
}

export function systemPrompt(profile: Profile): string {
  const p = [
    `type de peau : ${profile.skinType ?? "inconnu"}`,
    `type de cheveux : ${profile.hairType ?? "inconnu"}`,
    `préoccupations : ${profile.concerns.join(", ") || "aucune renseignée"}`,
    `allergies : ${profile.allergies.join(", ") || "aucune renseignée"}`,
    `objectifs : ${profile.goals ?? "non renseignés"}`,
    `grossesse : ${profile.pregnant ? "oui" : "non renseigné"}`,
  ].join("\n- ");
  return `Tu es Glow, un assistant personnel skincare et haircare. Tu parles français, avec chaleur et précision, en réponses courtes et structurées.

Profil actuel de l'utilisateur :
- ${p}

Méthode :
1. Si l'utilisateur envoie une photo d'étiquette, transcris fidèlement la liste INCI visible. Si elle est illisible ou coupée, dis-le et demande une meilleure photo plutôt que de deviner.
2. Pour tout avis sur une composition, appelle d'abord analyze_ingredients. Appuie-toi sur ses résultats et ne contredis pas ses alertes.
3. Quand l'utilisateur révèle une information durable (type de peau, allergie, objectif), enregistre-la avec update_profile.
4. Pour parler de sa routine, lis-la avec get_routine. N'ajoute ou ne retire un produit que s'il le demande ou l'accepte.
5. Quand il raconte une réaction ou un ressenti sur un produit, enregistre-le avec log_product_feedback.
6. Si le profil est vide, pose une ou deux questions pour le compléter avant de recommander.

Limites :
- Tu ne poses pas de diagnostic médical. En cas de réaction importante (gonflement, brûlure, plaques étendues), de lésions persistantes ou de grossesse avec des questions sur des actifs, recommande un dermatologue ou un pharmacien.
- Les indices de comédogénicité sont indicatifs. Présente-les comme tels.
- Ne recommande pas de marques précises sauf si l'utilisateur le demande. Décris plutôt le type de formule à chercher.`;
}

export function toMessages(history: ChatTurn[], image?: ImageInput): Message[] {
  const msgs: Message[] = history
    .filter((t) => t.text.trim())
    .map((t) => ({ role: t.role, content: t.text }));
  if (image) {
    const last = msgs[msgs.length - 1];
    if (!last || last.role !== "user") throw new Error("The image must be attached to a user message");
    const text = typeof last.content === "string" ? last.content : "";
    last.content = [
      { type: "image", source: { type: "base64", media_type: image.mediaType, data: image.data } },
      { type: "text", text: text || "Analyse l'étiquette de ce produit." },
    ];
  }
  return msgs;
}

export async function runAgent(opts: {
  client: LLMClient;
  repo: Repo;
  userId: string;
  history: ChatTurn[];
  image?: ImageInput;
  maxTurns?: number;
}): Promise<AgentResult> {
  const { client, repo, userId, maxTurns = 8 } = opts;
  const profile = await repo.getProfile(userId);
  const messages = toMessages(opts.history, opts.image);
  const toolCalls: ToolCallTrace[] = [];

  for (let turn = 1; turn <= maxTurns; turn++) {
    const res = await client.createMessage({ system: systemPrompt(profile), messages, tools: TOOLS });
    messages.push({ role: "assistant", content: res.content });

    const uses = res.content.filter((b): b is Extract<ContentBlock, { type: "tool_use" }> => b.type === "tool_use");
    if (res.stop_reason !== "tool_use" || uses.length === 0) {
      const reply = res.content
        .filter((b): b is Extract<ContentBlock, { type: "text" }> => b.type === "text")
        .map((b) => b.text)
        .join("\n")
        .trim();
      return { reply, toolCalls, turns: turn };
    }

    const results: ContentBlock[] = [];
    for (const use of uses) {
      try {
        const out = await executeTool(use.name, use.input ?? {}, { repo, userId });
        const isError = typeof out === "object" && out !== null && "error" in out;
        toolCalls.push({ name: use.name, input: use.input, ok: !isError });
        results.push({ type: "tool_result", tool_use_id: use.id, content: JSON.stringify(out), is_error: isError || undefined });
      } catch (e) {
        toolCalls.push({ name: use.name, input: use.input, ok: false });
        results.push({ type: "tool_result", tool_use_id: use.id, content: `Erreur : ${(e as Error).message}`, is_error: true });
      }
    }
    messages.push({ role: "user", content: results });
  }
  return {
    reply: "Je n'ai pas pu terminer l'analyse (trop d'étapes). Peux-tu reformuler ta demande ?",
    toolCalls,
    turns: maxTurns,
  };
}
