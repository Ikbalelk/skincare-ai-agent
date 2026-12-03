/** Tools exposed to Claude (tool calling) and their server-side execution. */
import { analyzeIngredients } from "./inci.ts";
import { checkRoutine, suggestedOrder } from "./routine.ts";
import type { Active, HairType, HistoryEntry, Period, Repo, SkinType } from "./types.ts";

export interface ToolDefinition {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
}

const ACTIVES: Active[] = [
  "retinoid", "aha", "bha", "pha", "vitamin_c", "niacinamide", "benzoyl_peroxide",
  "azelaic_acid", "spf", "hydrator", "barrier",
];

export const TOOLS: ToolDefinition[] = [
  {
    name: "get_profile",
    description: "Lit le profil persistant de l'utilisateur (type de peau, type de cheveux, préoccupations, allergies, objectifs, grossesse).",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "update_profile",
    description: "Met à jour le profil quand l'utilisateur donne une information durable sur sa peau, ses cheveux, ses allergies ou ses objectifs. N'envoyer que les champs qui changent. concerns et allergies remplacent la liste existante : renvoyer la liste complète.",
    input_schema: {
      type: "object",
      properties: {
        skin_type: { type: "string", enum: ["dry", "oily", "combination", "normal", "sensitive"] },
        hair_type: { type: "string", enum: ["straight", "wavy", "curly", "coily"] },
        concerns: { type: "array", items: { type: "string" }, description: "ex. acné, rougeurs, taches, déshydratation, frisottis" },
        allergies: { type: "array", items: { type: "string" }, description: "noms d'ingrédients INCI ou familles (ex. linalool, parfum)" },
        goals: { type: "string" },
        pregnant: { type: "boolean" },
      },
    },
  },
  {
    name: "analyze_ingredients",
    description: "Analyse une liste INCI (lue sur une étiquette ou collée par l'utilisateur) selon le profil : actifs, ingrédients comédogènes, allergènes, parfums, sulfates, silicones, précautions. Toujours utiliser cet outil avant de donner un avis sur une composition.",
    input_schema: {
      type: "object",
      properties: {
        product_name: { type: "string" },
        inci: { type: "string", description: "La liste INCI complète, ingrédients séparés par des virgules, dans l'ordre de l'étiquette." },
        save_to_history: { type: "boolean", description: "Enregistrer l'analyse dans l'historique produits (par défaut true)." },
      },
      required: ["inci"],
    },
  },
  {
    name: "get_routine",
    description: "Lit la routine actuelle (matin, soir, hebdomadaire), avec l'ordre d'application conseillé et les alertes de compatibilité entre actifs.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "add_routine_step",
    description: "Ajoute un produit à la routine, uniquement quand l'utilisateur le demande ou l'accepte explicitement.",
    input_schema: {
      type: "object",
      properties: {
        period: { type: "string", enum: ["am", "pm", "weekly"] },
        product: { type: "string" },
        category: { type: "string", description: "nettoyant, lotion, sérum, traitement, crème, huile, SPF, shampooing, après-shampooing, masque, soin sans rinçage..." },
        inci: { type: "string", description: "Liste INCI si connue : les actifs en sont déduits automatiquement." },
        actives: { type: "array", items: { type: "string", enum: ACTIVES }, description: "Actifs principaux si l'INCI est inconnue." },
      },
      required: ["period", "product", "category"],
    },
  },
  {
    name: "remove_routine_step",
    description: "Retire une étape de la routine par son identifiant (voir get_routine).",
    input_schema: { type: "object", properties: { id: { type: "integer" } }, required: ["id"] },
  },
  {
    name: "log_product_feedback",
    description: "Enregistre le ressenti de l'utilisateur sur un produit (aimé, neutre, pas aimé, réaction) pour personnaliser les conseils futurs.",
    input_schema: {
      type: "object",
      properties: {
        product: { type: "string" },
        verdict: { type: "string", enum: ["liked", "neutral", "disliked", "reaction"] },
        reaction: { type: "string", description: "Description de la réaction (rougeurs, boutons, démangeaisons...)" },
        notes: { type: "string" },
      },
      required: ["product", "verdict"],
    },
  },
  {
    name: "get_history",
    description: "Lit l'historique des produits analysés et des retours de l'utilisateur.",
    input_schema: { type: "object", properties: { limit: { type: "integer", minimum: 1, maximum: 50 } } },
  },
];

export interface ToolContext {
  repo: Repo;
  userId: string;
}

type Input = Record<string, unknown>;

const str = (v: unknown): string | undefined => (typeof v === "string" && v.trim() ? v.trim() : undefined);
const strArray = (v: unknown): string[] | undefined =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").map((x) => x.trim()).filter(Boolean) : undefined;

export async function executeTool(name: string, input: Input, ctx: ToolContext): Promise<unknown> {
  const { repo, userId } = ctx;
  switch (name) {
    case "get_profile":
      return repo.getProfile(userId);

    case "update_profile": {
      const patch: Record<string, unknown> = {};
      if (str(input.skin_type)) patch.skinType = input.skin_type as SkinType;
      if (str(input.hair_type)) patch.hairType = input.hair_type as HairType;
      if (strArray(input.concerns)) patch.concerns = strArray(input.concerns);
      if (strArray(input.allergies)) patch.allergies = strArray(input.allergies);
      if (str(input.goals)) patch.goals = str(input.goals);
      if (typeof input.pregnant === "boolean") patch.pregnant = input.pregnant;
      return repo.updateProfile(userId, patch);
    }

    case "analyze_ingredients": {
      const inci = str(input.inci);
      if (!inci) return { error: "Liste INCI vide." };
      const profile = await repo.getProfile(userId);
      const analysis = analyzeIngredients(inci, profile);
      const history = await repo.listHistory(userId, 50);
      const pastReactions = history.filter((h) => h.verdict === "reaction" || h.verdict === "disliked");
      if (input.save_to_history !== false) {
        await repo.addHistory(userId, {
          product: str(input.product_name) ?? "Produit sans nom", verdict: "analyzed",
          reaction: null, notes: analysis.flags.filter((f) => f.level !== "info").map((f) => f.message).join(" | ") || null,
        });
      }
      return { ...analysis, past_reactions: pastReactions.map((h) => ({ product: h.product, reaction: h.reaction })) };
    }

    case "get_routine": {
      const steps = await repo.listRoutine(userId);
      const byPeriod = (p: Period) => suggestedOrder(steps.filter((s) => s.period === p));
      return { am: byPeriod("am"), pm: byPeriod("pm"), weekly: byPeriod("weekly"), alerts: checkRoutine(steps) };
    }

    case "add_routine_step": {
      const period = input.period as Period;
      if (!["am", "pm", "weekly"].includes(period)) return { error: "period doit valoir am, pm ou weekly." };
      const product = str(input.product);
      if (!product) return { error: "Nom de produit manquant." };
      const inci = str(input.inci) ?? null;
      const declared = (strArray(input.actives) ?? []).filter((a): a is Active => ACTIVES.includes(a as Active));
      const fromInci = inci ? analyzeIngredients(inci).actives : [];
      const step = await repo.addRoutineStep(userId, {
        period, product, category: str(input.category) ?? "soin", ingredients: inci,
        actives: [...new Set([...fromInci, ...declared])],
      });
      const alerts = checkRoutine(await repo.listRoutine(userId));
      return { added: step, alerts };
    }

    case "remove_routine_step": {
      const ok = await repo.removeRoutineStep(userId, Number(input.id));
      return ok ? { removed: Number(input.id) } : { error: `Aucune étape avec l'id ${input.id}.` };
    }

    case "log_product_feedback": {
      const product = str(input.product);
      if (!product) return { error: "Nom de produit manquant." };
      const verdict = input.verdict as HistoryEntry["verdict"];
      if (!["liked", "neutral", "disliked", "reaction"].includes(verdict)) return { error: "verdict invalide." };
      return repo.addHistory(userId, { product, verdict, reaction: str(input.reaction) ?? null, notes: str(input.notes) ?? null });
    }

    case "get_history":
      return repo.listHistory(userId, typeof input.limit === "number" ? input.limit : 20);

    default:
      return { error: `Outil inconnu : ${name}` };
  }
}
