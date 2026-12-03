/**
 * INCI knowledge base and ingredient-list analysis.
 *
 * The analysis is deterministic: the model reads the label (vision), then calls the
 * `analyze_ingredients` tool, so that flags come from this curated table rather than
 * from the model's memory. Comedogenic ratings are the commonly cited 0–5 indicative
 * scale; they are rough guides, not guarantees.
 */
import type { Active, Profile } from "./types.ts";

export interface IngredientInfo {
  inci: string;
  aliases?: string[];
  role: string;
  actives?: Active[];
  comedogenic?: number;
  flags?: Array<
    | "fragrance"
    | "fragrance_allergen"
    | "drying_alcohol"
    | "sulfate"
    | "silicone"
    | "essential_oil"
    | "pregnancy_caution"
    | "potential_irritant"
    | "protein"
  >;
}

const KB: IngredientInfo[] = [
  // Bases & hydrators
  { inci: "aqua", aliases: ["water", "eau"], role: "solvant" },
  { inci: "glycerin", role: "humectant", actives: ["hydrator"], comedogenic: 0 },
  { inci: "sodium hyaluronate", aliases: ["hyaluronic acid"], role: "humectant", actives: ["hydrator"], comedogenic: 0 },
  { inci: "panthenol", role: "apaisant, hydratant", actives: ["hydrator"], comedogenic: 0 },
  { inci: "urea", role: "humectant, kératolytique doux", actives: ["hydrator"] },
  { inci: "squalane", role: "émollient", actives: ["barrier"], comedogenic: 1 },
  { inci: "butylene glycol", role: "humectant / solvant", comedogenic: 1 },
  { inci: "propanediol", role: "humectant / solvant", comedogenic: 0 },
  { inci: "allantoin", role: "apaisant", comedogenic: 0 },
  { inci: "centella asiatica extract", aliases: ["madecassoside"], role: "apaisant" },
  // Barrier
  { inci: "ceramide np", aliases: ["ceramide 3"], role: "céramide", actives: ["barrier"] },
  { inci: "ceramide ap", role: "céramide", actives: ["barrier"] },
  { inci: "ceramide eop", role: "céramide", actives: ["barrier"] },
  { inci: "cholesterol", role: "lipide de la barrière", actives: ["barrier"] },
  { inci: "phytosphingosine", role: "lipide de la barrière", actives: ["barrier"] },
  // Actives
  { inci: "retinol", role: "rétinoïde", actives: ["retinoid"], flags: ["pregnancy_caution", "potential_irritant"] },
  { inci: "retinal", aliases: ["retinaldehyde"], role: "rétinoïde", actives: ["retinoid"], flags: ["pregnancy_caution", "potential_irritant"] },
  { inci: "retinyl palmitate", role: "rétinoïde (ester)", actives: ["retinoid"], flags: ["pregnancy_caution"] },
  { inci: "hydroxypinacolone retinoate", role: "rétinoïde", actives: ["retinoid"], flags: ["pregnancy_caution"] },
  { inci: "bakuchiol", role: "alternative végétale au rétinol" },
  { inci: "glycolic acid", role: "AHA exfoliant", actives: ["aha"], flags: ["potential_irritant"] },
  { inci: "lactic acid", role: "AHA exfoliant", actives: ["aha"] },
  { inci: "mandelic acid", role: "AHA exfoliant doux", actives: ["aha"] },
  { inci: "salicylic acid", aliases: ["bha", "betaine salicylate"], role: "BHA exfoliant", actives: ["bha"], flags: ["pregnancy_caution"] },
  { inci: "gluconolactone", role: "PHA exfoliant doux", actives: ["pha"] },
  { inci: "ascorbic acid", role: "vitamine C", actives: ["vitamin_c"], flags: ["potential_irritant"] },
  { inci: "sodium ascorbyl phosphate", role: "vitamine C (dérivé)", actives: ["vitamin_c"] },
  { inci: "ascorbyl glucoside", role: "vitamine C (dérivé)", actives: ["vitamin_c"] },
  { inci: "3-o-ethyl ascorbic acid", aliases: ["ethyl ascorbic acid"], role: "vitamine C (dérivé)", actives: ["vitamin_c"] },
  { inci: "niacinamide", role: "vitamine B3", actives: ["niacinamide"], comedogenic: 0 },
  { inci: "benzoyl peroxide", role: "anti-acné", actives: ["benzoyl_peroxide"], flags: ["potential_irritant"] },
  { inci: "azelaic acid", role: "anti-acné, anti-rougeurs", actives: ["azelaic_acid"] },
  { inci: "zinc pca", role: "séborégulateur" },
  // Sunscreen filters
  { inci: "zinc oxide", role: "filtre UV minéral", actives: ["spf"], comedogenic: 1 },
  { inci: "titanium dioxide", role: "filtre UV minéral", actives: ["spf"], comedogenic: 0 },
  { inci: "bis-ethylhexyloxyphenol methoxyphenyl triazine", aliases: ["tinosorb s"], role: "filtre UV", actives: ["spf"] },
  { inci: "methylene bis-benzotriazolyl tetramethylbutylphenol", aliases: ["tinosorb m"], role: "filtre UV", actives: ["spf"] },
  { inci: "butyl methoxydibenzoylmethane", aliases: ["avobenzone"], role: "filtre UVA", actives: ["spf"] },
  { inci: "ethylhexyl triazone", role: "filtre UVB", actives: ["spf"] },
  { inci: "diethylamino hydroxybenzoyl hexyl benzoate", aliases: ["uvinul a plus"], role: "filtre UVA", actives: ["spf"] },
  { inci: "octocrylene", role: "filtre UVB", actives: ["spf"], flags: ["potential_irritant"] },
  // Oils & butters (comedogenic indicative ratings)
  { inci: "isopropyl myristate", role: "émollient", comedogenic: 5 },
  { inci: "isopropyl palmitate", role: "émollient", comedogenic: 4 },
  { inci: "cocos nucifera oil", aliases: ["coconut oil"], role: "huile", comedogenic: 4 },
  { inci: "theobroma cacao seed butter", aliases: ["cocoa butter"], role: "beurre", comedogenic: 4 },
  { inci: "laureth-4", role: "émulsifiant", comedogenic: 5 },
  { inci: "algae extract", role: "extrait d'algues", comedogenic: 5 },
  { inci: "butyrospermum parkii butter", aliases: ["shea butter"], role: "beurre", comedogenic: 0 },
  { inci: "simmondsia chinensis seed oil", aliases: ["jojoba oil"], role: "huile", comedogenic: 2 },
  { inci: "argania spinosa kernel oil", aliases: ["argan oil"], role: "huile", comedogenic: 0 },
  { inci: "caprylic/capric triglyceride", role: "émollient", comedogenic: 1 },
  // Hair-relevant
  { inci: "sodium lauryl sulfate", role: "tensioactif détergent fort", flags: ["sulfate", "potential_irritant"] },
  { inci: "sodium laureth sulfate", role: "tensioactif détergent", flags: ["sulfate"] },
  { inci: "ammonium lauryl sulfate", role: "tensioactif détergent fort", flags: ["sulfate", "potential_irritant"] },
  { inci: "cocamidopropyl betaine", role: "tensioactif doux" },
  { inci: "sodium cocoyl isethionate", role: "tensioactif doux" },
  { inci: "dimethicone", role: "silicone", flags: ["silicone"], comedogenic: 1 },
  { inci: "amodimethicone", role: "silicone", flags: ["silicone"] },
  { inci: "cyclopentasiloxane", role: "silicone volatile", flags: ["silicone"] },
  { inci: "hydrolyzed keratin", role: "protéine", flags: ["protein"] },
  { inci: "hydrolyzed wheat protein", role: "protéine", flags: ["protein"] },
  { inci: "behentrimonium chloride", role: "agent démêlant" },
  // Alcohols
  { inci: "alcohol denat.", aliases: ["alcohol denat", "alcohol", "sd alcohol", "ethanol"], role: "alcool asséchant", flags: ["drying_alcohol", "potential_irritant"] },
  { inci: "cetearyl alcohol", role: "alcool gras (émollient)", comedogenic: 2 },
  { inci: "cetyl alcohol", role: "alcool gras (émollient)", comedogenic: 2 },
  // Fragrance & EU-listed fragrance allergens
  { inci: "parfum", aliases: ["fragrance", "aroma"], role: "parfum", flags: ["fragrance"] },
  ...[
    "limonene", "linalool", "citronellol", "geraniol", "citral", "eugenol", "isoeugenol",
    "coumarin", "benzyl alcohol", "benzyl benzoate", "benzyl salicylate", "benzyl cinnamate",
    "cinnamal", "cinnamyl alcohol", "hexyl cinnamal", "amyl cinnamal", "farnesol",
    "hydroxycitronellal", "anise alcohol", "alpha-isomethyl ionone",
  ].map((inci): IngredientInfo => ({ inci, role: "allergène de parfum", flags: ["fragrance_allergen"] })),
  { inci: "lavandula angustifolia oil", aliases: ["lavender oil"], role: "huile essentielle", flags: ["essential_oil", "fragrance"] },
  { inci: "melaleuca alternifolia leaf oil", aliases: ["tea tree oil"], role: "huile essentielle", flags: ["essential_oil"] },
  { inci: "mentha piperita oil", aliases: ["peppermint oil"], role: "huile essentielle", flags: ["essential_oil", "potential_irritant"] },
  // Preservatives
  { inci: "phenoxyethanol", role: "conservateur" },
  { inci: "methylisothiazolinone", role: "conservateur", flags: ["potential_irritant"] },
];

export function normalize(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .replace(/\s*\.\s*$/, ".")
    .trim();
}

const INDEX = new Map<string, IngredientInfo>();
for (const info of KB) {
  INDEX.set(normalize(info.inci), info);
  for (const a of info.aliases ?? []) INDEX.set(normalize(a), info);
}

export function lookup(name: string): IngredientInfo | undefined {
  const n = normalize(name);
  return INDEX.get(n) ?? INDEX.get(n.replace(/\.$/, "")) ?? INDEX.get(`${n}.`);
}

/**
 * Split an INCI list into ingredients. Handles "Aqua/Water/Eau", parentheses
 * ("Tocopherol (Vitamin E)"), "May contain / +/-" sections, bullets and line breaks.
 */
export function parseInciList(text: string): string[] {
  const cleaned = text
    .replace(/^\s*(ingredients?|ingrédients?|inci)\s*:?/i, "")
    .replace(/\[\s*\+\/-.*$/is, "") // drop "[+/- may contain" colourant sections
    .replace(/\b(may contain|peut contenir)\b.*$/is, "");
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const ch of cleaned) {
    if (ch === "(") depth++;
    if (ch === ")") depth = Math.max(0, depth - 1);
    if ((ch === "," || ch === "•" || ch === "\n" || ch === ";") && depth === 0) {
      parts.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  parts.push(current);
  return parts
    .map((p) => p.replace(/\*+/g, "").replace(/\s+/g, " ").trim().replace(/\.$/, ""))
    .filter((p) => p.length > 1);
}

function variants(raw: string): string[] {
  // "Aqua/Water/Eau" -> each name ; "Tocopherol (Vitamin E)" -> outer and inner names
  const out = new Set<string>([raw]);
  for (const piece of raw.split("/")) out.add(piece.trim());
  const m = raw.match(/^(.*?)\s*\((.*)\)\s*$/);
  if (m) {
    out.add(m[1].trim());
    out.add(m[2].trim());
  }
  return [...out].filter(Boolean);
}

export type FlagLevel = "info" | "caution" | "avoid";

export interface Flag {
  level: FlagLevel;
  ingredient?: string;
  message: string;
}

export interface AnalyzedIngredient {
  position: number;
  name: string;
  known: boolean;
  role?: string;
  actives?: Active[];
  comedogenic?: number;
}

export interface Analysis {
  ingredients: AnalyzedIngredient[];
  actives: Active[];
  flags: Flag[];
  summary: {
    count: number;
    recognized: number;
    maxComedogenic: number | null;
    fragranceFree: boolean;
    sulfateFree: boolean;
    siliconeFree: boolean;
  };
}

export function analyzeIngredients(
  inciText: string,
  profile?: Pick<Profile, "skinType" | "hairType" | "concerns" | "allergies" | "pregnant">,
): Analysis {
  const names = parseInciList(inciText);
  const ingredients: AnalyzedIngredient[] = [];
  const flags: Flag[] = [];
  const actives = new Set<Active>();
  const seenFlags = new Set<string>();
  let maxCom: number | null = null;
  let fragrance = false;
  let sulfate = false;
  let silicone = false;

  const allergies = (profile?.allergies ?? []).map(normalize).filter(Boolean);
  const acneProne =
    profile?.skinType === "oily" ||
    (profile?.concerns ?? []).some((c) => /acn|bouton|imperfection|comedon|pores/i.test(c));
  const sensitive =
    profile?.skinType === "sensitive" ||
    (profile?.concerns ?? []).some((c) => /sensib|rougeur|rosac|eczema|ecz[eé]ma|irrit/i.test(c));
  const curly = profile?.hairType === "curly" || profile?.hairType === "coily";

  const add = (key: string, flag: Flag) => {
    if (!seenFlags.has(key)) {
      seenFlags.add(key);
      flags.push(flag);
    }
  };

  names.forEach((name, i) => {
    const info = variants(name).map(lookup).find(Boolean);
    const position = i + 1;
    ingredients.push({
      position, name, known: !!info, role: info?.role, actives: info?.actives, comedogenic: info?.comedogenic,
    });

    // Allergies declared in the profile: match on any variant, before KB lookups
    const n = normalize(name);
    for (const a of allergies) {
      if (a.length >= 3 && (n.includes(a) || (info && normalize(info.inci).includes(a)))) {
        add(`allergy:${a}:${n}`, { level: "avoid", ingredient: name, message: `Contient « ${name} », signalé dans vos allergies.` });
      }
    }
    if (!info) return;

    info.actives?.forEach((a) => actives.add(a));
    const f = new Set(info.flags ?? []);
    if (info.comedogenic !== undefined) maxCom = Math.max(maxCom ?? 0, info.comedogenic);
    if (f.has("fragrance") || f.has("fragrance_allergen")) fragrance = true;
    if (f.has("sulfate")) sulfate = true;
    if (f.has("silicone")) silicone = true;

    if (acneProne && (info.comedogenic ?? 0) >= 4 && position <= 10) {
      add(`com:${name}`, {
        level: "caution", ingredient: name,
        message: `${name} est réputé comédogène (${info.comedogenic}/5) et figure en position ${position} : à surveiller pour une peau à imperfections.`,
      });
    }
    if (f.has("fragrance_allergen")) {
      add(`fa:${name}`, {
        level: sensitive ? "caution" : "info", ingredient: name,
        message: `${name} fait partie des allergènes de parfum à déclarer dans l'UE.`,
      });
    }
    if (f.has("fragrance") && sensitive) {
      add(`fr:${name}`, { level: "caution", ingredient: name, message: "Produit parfumé : souvent mal toléré par les peaux sensibles." });
    }
    if (f.has("drying_alcohol") && position <= 5) {
      add(`alc:${name}`, {
        level: sensitive || profile?.skinType === "dry" ? "caution" : "info", ingredient: name,
        message: `Alcool asséchant en position ${position} (haut de liste = concentration élevée).`,
      });
    }
    if (f.has("essential_oil") && sensitive) {
      add(`eo:${name}`, { level: "caution", ingredient: name, message: `${name} (huile essentielle) peut irriter une peau sensible.` });
    }
    if (f.has("potential_irritant") && sensitive && !f.has("drying_alcohol") && !f.has("fragrance")) {
      add(`irr:${name}`, { level: "caution", ingredient: name, message: `${name} peut être irritant pour une peau sensible : introduire progressivement.` });
    }
    if (f.has("pregnancy_caution") && profile?.pregnant) {
      add(`preg:${name}`, {
        level: "avoid", ingredient: name,
        message: `${name} : ingrédient généralement déconseillé pendant la grossesse. Demandez l'avis d'un professionnel de santé.`,
      });
    }
    if (f.has("sulfate") && curly) {
      add(`sulf:${name}`, { level: "caution", ingredient: name, message: `${name} est un sulfate détergent : souvent évité pour les cheveux bouclés à crépus (méthode curly).` });
    }
    if (f.has("silicone") && curly && name.toLowerCase().includes("dimethicone") && !name.toLowerCase().includes("amodimethicone")) {
      add(`sil:${name}`, { level: "info", ingredient: name, message: `${name} est un silicone non hydrosoluble : nécessite un lavage plus détergent pour être éliminé.` });
    }
  });

  if (actives.has("retinoid") && (actives.has("aha") || actives.has("bha"))) {
    add("combo:ret-acid", { level: "caution", message: "Rétinoïde et acide exfoliant dans le même produit : formule potentiellement irritante." });
  }
  if ((actives.has("retinoid") || actives.has("aha") || actives.has("bha")) && !actives.has("spf")) {
    add("sun", { level: "info", message: "Contient des actifs photosensibilisants : protection solaire indispensable en journée." });
  }

  const unknown = ingredients.filter((x) => !x.known).length;
  if (unknown > 0) {
    flags.push({ level: "info", message: `${unknown} ingrédient(s) absent(s) de la base de référence : non évalués.` });
  }

  const order: Record<FlagLevel, number> = { avoid: 0, caution: 1, info: 2 };
  flags.sort((a, b) => order[a.level] - order[b.level]);

  return {
    ingredients,
    actives: [...actives],
    flags,
    summary: {
      count: ingredients.length,
      recognized: ingredients.length - unknown,
      maxComedogenic: maxCom,
      fragranceFree: !fragrance,
      sulfateFree: !sulfate,
      siliconeFree: !silicone,
    },
  };
}

export function activesFromIngredients(inciText: string): Active[] {
  return analyzeIngredients(inciText).actives;
}
