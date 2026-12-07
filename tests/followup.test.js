import { test } from "node:test";
import assert from "node:assert/strict";
import { validateFollowUp } from "../netlify/lib/validation.mjs";
import { rehydrateMessages } from "../netlify/lib/userMessage.mjs";

const id = crypto.randomUUID();

test("accetta una domanda valida e mantiene gli a capo", () => {
  const r = validateFollowUp({ conversation_id: id, message: "  Riga 1\nRiga 2  " });
  assert.equal(r.ok, true);
  assert.equal(r.data.message, "Riga 1\nRiga 2");
});

test("rifiuta id non valido, messaggio vuoto o troppo lungo", () => {
  assert.equal(validateFollowUp({ conversation_id: "abc", message: "ciao" }).ok, false);
  assert.equal(validateFollowUp({ conversation_id: id, message: "   " }).ok, false);
  assert.equal(validateFollowUp({ conversation_id: id, message: "a".repeat(1001) }).ok, false);
});

test("rimette la foto al posto del riferimento al blob", () => {
  const stored = [
    {
      role: "user",
      content: [
        { type: "image", source: { type: "blob_ref", store: "item-images", key: id, media_type: "image/jpeg" } },
        { type: "text", text: "dati" },
      ],
    },
    { role: "assistant", content: "{\"suggested_price\":10}" },
    { role: "user", content: "E se lo metto a 15?" },
  ];
  const out = rehydrateMessages(stored, { base64: "AAAA", media_type: "image/jpeg" });
  assert.deepEqual(out[0].content[0], { type: "image", source: { type: "base64", media_type: "image/jpeg", data: "AAAA" } });
  assert.equal(out[1].content, "{\"suggested_price\":10}");
  assert.equal(out[2].content, "E se lo metto a 15?");
});
