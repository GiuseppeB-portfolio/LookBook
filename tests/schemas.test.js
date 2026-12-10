import { test } from "node:test";
import assert from "node:assert/strict";
import { CreateValuationInput, FollowUpInput, PricingOutput, fieldErrors } from "../netlify/lib/schemas.mjs";
import { VALID_OUTPUT } from "./helpers/mockAnthropic.js";

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46]).toString("base64");
const valid = { category: "Jeans", brand: "Levi's", condition: "buono", image: JPEG };

test("input valido: immagine decodificata e formato riconosciuto dai byte", () => {
  const r = CreateValuationInput.parse({ ...valid, image: `data:image/png;base64,${JPEG}` });
  assert.equal(r.image.mediaType, "image/jpeg"); // conta il contenuto, non il prefisso dichiarato
});

test("errori restituiti per campo", () => {
  const r = CreateValuationInput.safeParse({ category: "Astronavi", brand: "", image: "GIF89a" });
  assert.equal(r.success, false);
  const fields = fieldErrors(r.error);
  assert.deepEqual(Object.keys(fields).sort(), ["brand", "category", "condition", "image"]);
  assert.equal(fields.category, "Scegli una categoria.");
});

test("il brand viene ripulito da parentesi angolari e spazi", () => {
  assert.equal(CreateValuationInput.parse({ ...valid, brand: "  <b>Zara</b> " }).brand, "b Zara /b");
});

test("domanda: mantiene gli a capo, rifiuta vuote e troppo lunghe", () => {
  assert.equal(FollowUpInput.parse({ message: " Riga 1\r\nRiga 2 " }).message, "Riga 1\nRiga 2");
  assert.equal(FollowUpInput.safeParse({ message: "   " }).success, false);
  assert.equal(FollowUpInput.safeParse({ message: "a".repeat(1001) }).success, false);
});

test("output del modello: stessa definizione per schema JSON e controlli", () => {
  assert.equal(PricingOutput.safeParse(VALID_OUTPUT).success, true);
  assert.equal(PricingOutput.safeParse({ ...VALID_OUTPUT, suggested_price: 30 }).success, false);
  assert.equal(PricingOutput.safeParse({ ...VALID_OUTPUT, selling_tips: ["uno"] }).success, false);
  assert.equal(PricingOutput.safeParse({ ...VALID_OUTPUT, confidence: "altissima" }).success, false);
  assert.equal(PricingOutput.safeParse({ ...VALID_OUTPUT, extra: 1 }).success, true); // campi extra ignorati dal parser
});
