import { test } from "node:test";
import assert from "node:assert/strict";
import { validateInput, normalizeResult, detectMediaType, isValidConversationId } from "../netlify/lib/validation.mjs";

// JPEG minimo: bastano i magic bytes per il riconoscimento del formato
const JPEG_B64 = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46]).toString("base64");

const valid = { category: "Jeans", brand: "Levi's", condition: "buono", image: JPEG_B64 };

test("accetta un input valido", () => {
  const r = validateInput(valid);
  assert.equal(r.ok, true);
  assert.equal(r.data.mediaType, "image/jpeg");
});

test("accetta il prefisso data URL", () => {
  const r = validateInput({ ...valid, image: `data:image/jpeg;base64,${JPEG_B64}` });
  assert.equal(r.ok, true);
});

test("rifiuta categoria, stato e immagine non validi", () => {
  const r = validateInput({ category: "Astronavi", brand: "", condition: "rotto", image: "!!!" });
  assert.equal(r.ok, false);
  assert.equal(r.errors.length, 4);
});

test("rifiuta immagini che non sono JPEG/PNG/WebP", () => {
  const gif = Buffer.from("GIF89a....").toString("base64");
  assert.equal(validateInput({ ...valid, image: gif }).ok, false);
});

test("rimuove le parentesi angolari dal brand", () => {
  const r = validateInput({ ...valid, brand: "<b>Zara</b>" });
  assert.equal(r.data.brand, "b Zara /b");
});

test("riconosce PNG e WebP", () => {
  assert.equal(detectMediaType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), "image/png");
  assert.equal(detectMediaType(Buffer.from("RIFF\0\0\0\0WEBP", "binary")), "image/webp");
});

const raw = {
  analysis: { category: "a", brand: "b", condition: "c", season: "d", rarity: "e", demand: "f" },
  motivation: "Motivo.",
  range: { min: 18, max: 27 },
  suggested_price: 22,
  selling_tips: ["uno", "due", "tre"],
  confidence: "alta",
};

test("normalizza una risposta corretta senza warning", () => {
  const { result, warnings } = normalizeResult(raw);
  assert.equal(result.suggested_price, 22);
  assert.deepEqual(warnings, []);
});

test("corregge range invertito e prezzo fuori range", () => {
  const { result, warnings } = normalizeResult({ ...raw, range: { min: 30, max: 20 }, suggested_price: 50 });
  assert.deepEqual(result.range, { min: 20, max: 30 });
  assert.equal(result.suggested_price, 30);
  assert.ok(warnings.includes("range_invertito"));
  assert.ok(warnings.includes("prezzo_fuori_range_corretto"));
});

test("lancia errore se mancano motivazione o consigli", () => {
  assert.throws(() => normalizeResult({ ...raw, motivation: "" }));
  assert.throws(() => normalizeResult({ ...raw, selling_tips: [] }));
});

test("valida gli id conversazione", () => {
  assert.equal(isValidConversationId(crypto.randomUUID()), true);
  assert.equal(isValidConversationId("../../etc"), false);
});
