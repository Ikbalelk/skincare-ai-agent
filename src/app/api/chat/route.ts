import { NextResponse } from "next/server";
import { runAgent } from "@/lib/agent.ts";
import type { ChatTurn, ImageInput } from "@/lib/agent.ts";
import { createAnthropicClient } from "@/lib/anthropic.ts";
import { getRepo } from "@/lib/db.ts";
import { getUserId } from "@/lib/session.ts";

export const runtime = "nodejs";
export const maxDuration = 60;

const MEDIA_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX_IMAGE_BYTES = 3_500_000; // base64 payload, below Vercel's 4.5 MB body limit
const MAX_TURNS_IN_HISTORY = 20;

interface Body {
  messages?: ChatTurn[];
  image?: ImageInput;
}

export async function POST(req: Request) {
  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return NextResponse.json({ error: "JSON invalide" }, { status: 400 });
  }

  const history = (body.messages ?? [])
    .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.text === "string")
    .slice(-MAX_TURNS_IN_HISTORY);
  // The conversation must start with a user turn for the Messages API
  while (history.length && history[0].role !== "user") history.shift();
  if (!history.length || history[history.length - 1].role !== "user") {
    return NextResponse.json({ error: "Le dernier message doit venir de l'utilisateur" }, { status: 400 });
  }

  const image = body.image;
  if (image && (!MEDIA_TYPES.includes(image.mediaType) || typeof image.data !== "string" || image.data.length > MAX_IMAGE_BYTES)) {
    return NextResponse.json({ error: "Image invalide ou trop lourde" }, { status: 400 });
  }

  try {
    const userId = await getUserId();
    const repo = getRepo();
    const result = await runAgent({ client: createAnthropicClient(), repo, userId, history, image });
    const [profile, routine] = await Promise.all([repo.getProfile(userId), repo.listRoutine(userId)]);
    return NextResponse.json({ ...result, profile, routine });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "L'assistant est indisponible pour le moment." }, { status: 502 });
  }
}
