import { test } from "node:test";
import assert from "node:assert/strict";
import { analyzeIngredients, lookup, parseInciList } from "../src/lib/inci.ts";
import { emptyProfile } from "../src/lib/types.ts";

const SERUM =
  "Ingredients: Aqua/Water/Eau, Glycerin, Niacinamide, Retinol, Glycolic Acid, Parfum (Fragrance), Linalool, Tocopherol (Vitamin E), Phenoxyethanol.";

test("parseInciList splits on commas but keeps parentheses together", () => {
  const list = parseInciList(SERUM);
  assert.equal(list.length, 9);
  assert.equal(list[0], "Aqua/Water/Eau");
  assert.equal(list[7], "Tocopherol (Vitamin E)");
  assert.equal(list[8], "Phenoxyethanol");
});

test("parseInciList drops 'may contain' colourant sections", () => {
  const list = parseInciList("Talc, Mica, Dimethicone [+/- CI 77491, CI 77492]");
  assert.deepEqual(list, ["Talc", "Mica", "Dimethicone"]);
});

test("lookup handles aliases, case and accents", () => {
  assert.equal(lookup("HYALURONIC ACID")?.inci, "sodium hyaluronate");
  assert.equal(lookup("Alcohol Denat")?.inci, "alcohol denat.");
  assert.equal(lookup("unknown thing"), undefined);
});

test("detects actives and combination warning", () => {
  const a = analyzeIngredients(SERUM);
  assert.ok(a.actives.includes("retinoid"));
  assert.ok(a.actives.includes("aha"));
  assert.ok(a.flags.some((f) => f.message.includes("Rétinoïde et acide")));
  assert.equal(a.summary.fragranceFree, false);
});

test("personalises flags for a pregnant user with a declared allergy", () => {
  const profile = { ...emptyProfile("u"), pregnant: true, allergies: ["linalool"] };
  const a = analyzeIngredients(SERUM, profile);
  const avoid = a.flags.filter((f) => f.level === "avoid");
  assert.ok(avoid.some((f) => f.ingredient === "Retinol"));
  assert.ok(avoid.some((f) => f.ingredient === "Linalool"));
  assert.equal(a.flags[0].level, "avoid"); // most severe first
});

test("acne-prone skin gets comedogenic warnings, others do not", () => {
  const cream = "Aqua, Isopropyl Myristate, Cocos Nucifera Oil, Glycerin";
  const oily = analyzeIngredients(cream, { ...emptyProfile("u"), skinType: "oily" });
  const normal = analyzeIngredients(cream, { ...emptyProfile("u"), skinType: "normal" });
  assert.equal(oily.flags.filter((f) => f.message.includes("comédogène")).length, 2);
  assert.equal(normal.flags.filter((f) => f.message.includes("comédogène")).length, 0);
  assert.equal(oily.summary.maxComedogenic, 5);
});

test("curly hair profile flags sulfates", () => {
  const shampoo = "Aqua, Sodium Laureth Sulfate, Cocamidopropyl Betaine, Dimethicone, Parfum";
  const a = analyzeIngredients(shampoo, { ...emptyProfile("u"), hairType: "curly" });
  assert.ok(a.flags.some((f) => f.message.includes("sulfate")));
  assert.equal(a.summary.sulfateFree, false);
  assert.equal(a.summary.siliconeFree, false);
});

test("sensitive skin is warned about high drying alcohol", () => {
  const toner = "Aqua, Alcohol Denat., Hamamelis Virginiana Water";
  const a = analyzeIngredients(toner, { ...emptyProfile("u"), skinType: "sensitive" });
  assert.ok(a.flags.some((f) => f.level === "caution" && f.message.includes("asséchant")));
  assert.ok(a.flags.some((f) => f.message.includes("non évalués")));
});
