import { test } from "node:test";
import assert from "node:assert/strict";
import { runAgent, systemPrompt, toMessages } from "../src/lib/agent.ts";
import type { CreateMessageParams, LLMClient, MessageResponse } from "../src/lib/anthropic.ts";
import { createMemoryRepo } from "../src/lib/memory-repo.ts";
import { checkRoutine, suggestedOrder } from "../src/lib/routine.ts";
import { executeTool } from "../src/lib/tools.ts";
import { emptyProfile } from "../src/lib/types.ts";
import type { RoutineStep } from "../src/lib/types.ts";

/** Fake Claude: replays scripted responses and records what it received. */
function scripted(responses: MessageResponse[]): LLMClient & { calls: CreateMessageParams[] } {
  const calls: CreateMessageParams[] = [];
  return {
    calls,
    async createMessage(params) {
      calls.push(structuredClone(params));
      const r = responses.shift();
      if (!r) throw new Error("no more scripted responses");
      return r;
    },
  };
}

test("agent executes tools, feeds results back, and persists the profile", async () => {
  const repo = createMemoryRepo();
  const client = scripted([
    {
      stop_reason: "tool_use",
      content: [
        { type: "text", text: "Je note ton profil." },
        { type: "tool_use", id: "t1", name: "update_profile", input: { skin_type: "sensitive", allergies: ["linalool"] } },
        { type: "tool_use", id: "t2", name: "analyze_ingredients", input: { product_name: "Crème X", inci: "Aqua, Glycerin, Parfum, Linalool" } },
      ],
    },
    { stop_reason: "end_turn", content: [{ type: "text", text: "Évite cette crème : elle contient du linalool." }] },
  ]);

  const res = await runAgent({
    client, repo, userId: "alice",
    history: [{ role: "user", text: "J'ai la peau sensible et je suis allergique au linalool. Cette crème me va ?" }],
  });

  assert.equal(res.reply, "Évite cette crème : elle contient du linalool.");
  assert.deepEqual(res.toolCalls.map((c) => c.name), ["update_profile", "analyze_ingredients"]);
  assert.equal(res.turns, 2);

  // Tool results were sent back in a single user message, matching tool_use ids
  const second = client.calls[1].messages;
  const results = second[second.length - 1].content as Array<{ type: string; tool_use_id: string; content: string }>;
  assert.deepEqual(results.map((r) => r.tool_use_id), ["t1", "t2"]);
  // update_profile ran before analyze_ingredients, so the allergy is already applied
  assert.match(results[1].content, /allergies/);

  const profile = await repo.getProfile("alice");
  assert.equal(profile.skinType, "sensitive");
  assert.equal((await repo.listHistory("alice"))[0].product, "Crème X");
});

test("agent stops after maxTurns when the model keeps calling tools", async () => {
  const loop: MessageResponse = { stop_reason: "tool_use", content: [{ type: "tool_use", id: "x", name: "get_profile", input: {} }] };
  const client = scripted([loop, loop, loop]);
  const res = await runAgent({ client, repo: createMemoryRepo(), userId: "u", history: [{ role: "user", text: "hi" }], maxTurns: 3 });
  assert.equal(res.turns, 3);
  assert.match(res.reply, /pas pu terminer/);
});

test("unknown tools and invalid inputs return errors instead of crashing", async () => {
  const ctx = { repo: createMemoryRepo(), userId: "u" };
  assert.deepEqual(await executeTool("nope", {}, ctx), { error: "Outil inconnu : nope" });
  assert.ok("error" in ((await executeTool("add_routine_step", { period: "noon", product: "x", category: "y" }, ctx)) as object));
  assert.ok("error" in ((await executeTool("remove_routine_step", { id: 42 }, ctx)) as object));
});

test("image is attached to the last user message before the text", () => {
  const msgs = toMessages([{ role: "user", text: "Et celui-ci ?" }], { mediaType: "image/jpeg", data: "AAAA" });
  const blocks = msgs[0].content as Array<{ type: string }>;
  assert.deepEqual(blocks.map((b) => b.type), ["image", "text"]);
});

test("system prompt embeds the persistent profile", () => {
  const p = systemPrompt({ ...emptyProfile("u"), skinType: "oily", allergies: ["parfum"] });
  assert.match(p, /type de peau : oily/);
  assert.match(p, /allergies : parfum/);
});

test("add_routine_step infers actives from INCI and returns routine alerts", async () => {
  const ctx = { repo: createMemoryRepo(), userId: "u" };
  await executeTool("add_routine_step", { period: "pm", product: "Sérum rétinol", category: "sérum", inci: "Aqua, Retinol" }, ctx);
  const res = (await executeTool("add_routine_step", { period: "pm", product: "Lotion AHA", category: "lotion", actives: ["aha"] }, ctx)) as {
    added: RoutineStep; alerts: { message: string }[];
  };
  assert.deepEqual(res.added.actives, ["aha"]);
  assert.ok(res.alerts.some((a) => a.message.includes("rétinoïde")));
});

test("routine checks: missing SPF in the morning and suggested order", () => {
  const steps: RoutineStep[] = [
    { id: 1, period: "am", position: 1, product: "Crème", category: "crème", ingredients: null, actives: ["hydrator"] },
    { id: 2, period: "am", position: 2, product: "Gel nettoyant", category: "nettoyant", ingredients: null, actives: [] },
    { id: 3, period: "am", position: 3, product: "Sérum C", category: "sérum", ingredients: null, actives: ["vitamin_c"] },
  ];
  assert.ok(checkRoutine(steps).some((f) => f.message.includes("protection solaire")));
  assert.deepEqual(suggestedOrder(steps).map((s) => s.id), [2, 3, 1]);
  const withSpf = [...steps, { id: 4, period: "am" as const, position: 4, product: "Fluide SPF50", category: "SPF", ingredients: null, actives: ["spf" as const] }];
  assert.equal(checkRoutine(withSpf).length, 0);
});
