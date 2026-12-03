/** Routine-level checks: active ingredient conflicts, missing sunscreen, step order. */
import type { Active, Period, RoutineStep } from "./types.ts";
import type { Flag } from "./inci.ts";

const CATEGORY_ORDER = [
  "demaquillant", "nettoyant", "lotion", "exfoliant", "serum", "traitement",
  "contour des yeux", "creme", "huile", "spf", "shampooing", "apres-shampooing", "masque", "soin sans rincage",
];

export function normalizeCategory(c: string): string {
  return c.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").trim();
}

function categoryRank(c: string): number {
  const n = normalizeCategory(c);
  const i = CATEGORY_ORDER.findIndex((k) => n.includes(k));
  return i === -1 ? CATEGORY_ORDER.length : i;
}

/** Suggested application order: cleansers first, thinnest to thickest, sunscreen last. */
export function suggestedOrder(steps: RoutineStep[]): RoutineStep[] {
  return [...steps].sort((a, b) => categoryRank(a.category) - categoryRank(b.category) || a.position - b.position);
}

const PERIOD_LABEL: Record<Period, string> = { am: "du matin", pm: "du soir", weekly: "hebdomadaire" };

function has(steps: RoutineStep[], a: Active): RoutineStep[] {
  return steps.filter((s) => s.actives.includes(a));
}

export function checkRoutine(steps: RoutineStep[]): Flag[] {
  const flags: Flag[] = [];
  for (const period of ["am", "pm", "weekly"] as Period[]) {
    const s = steps.filter((x) => x.period === period);
    if (s.length === 0) continue;
    const label = PERIOD_LABEL[period];
    const retinoids = has(s, "retinoid");
    const acids = [...has(s, "aha"), ...has(s, "bha")];
    const bpo = has(s, "benzoyl_peroxide");
    const vitc = has(s, "vitamin_c");

    if (retinoids.length && acids.length) {
      flags.push({ level: "caution", message: `Routine ${label} : rétinoïde (${names(retinoids)}) et acide exfoliant (${names(acids)}) le même soir augmentent le risque d'irritation. Alternez les soirs.` });
    }
    if (retinoids.length && bpo.length) {
      flags.push({ level: "caution", message: `Routine ${label} : le peroxyde de benzoyle peut dégrader certains rétinoïdes et irriter. Utilisez-les à des moments différents.` });
    }
    if (vitc.length && acids.length) {
      flags.push({ level: "info", message: `Routine ${label} : vitamine C et acides exfoliants ensemble peuvent picoter. Si c'est le cas, séparez-les matin/soir.` });
    }
    const exfoliants = new Set(acids.map((x) => x.id));
    if (exfoliants.size >= 2) {
      flags.push({ level: "caution", message: `Routine ${label} : ${exfoliants.size} produits exfoliants. Risque de sur-exfoliation.` });
    }
    if (period === "am" && (retinoids.length || acids.length) && !has(s, "spf").length) {
      flags.push({ level: "caution", message: "Actifs photosensibilisants le matin sans protection solaire dans la routine." });
    }
  }
  const am = steps.filter((x) => x.period === "am");
  if (am.length && !has(am, "spf").length && !am.some((x) => /spf|solaire|sunscreen/i.test(`${x.category} ${x.product}`))) {
    flags.push({ level: "info", message: "Aucune protection solaire dans la routine du matin." });
  }
  return flags;
}

function names(steps: RoutineStep[]): string {
  return steps.map((s) => s.product).join(", ");
}
