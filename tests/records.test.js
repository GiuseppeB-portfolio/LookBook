import { test } from "node:test";
import assert from "node:assert/strict";
import { toPublicView, followupsLeft, isStalePending, upgradeRecord } from "../netlify/lib/records.mjs";

const base = {
  schema_version: 2,
  id: "00000000-0000-4000-8000-000000000000",
  created_at: "2026-12-10T10:00:00.000Z",
  status: "ok",
  model: "claude-haiku-5-5",
  system_prompt_version: "1.1.0",
  input: { category: "Felpe", brand: "Zara", condition: "buono", image: { key: "x", media_type: "image/jpeg" } },
  valuation: { user_text: "...", raw_output: "{}", result: { suggested_price: 12 }, usage: { input_tokens: 1 }, latency_ms: 10 },
  followups: [],
};

const turn = (status, extra = {}) => ({ id: crypto.randomUUID(), status, question: "q", answer: "a", created_at: new Date().toISOString(), ...extra });

test("la vista pubblica non contiene metadati interni", () => {
  const view = toPublicView({ ...base, error: { detail: "segreto" }, followups: [turn("ok", { usage: { input_tokens: 9 } })] });
  const json = JSON.stringify(view);
  for (const leak of ["claude-haiku", "1.1.0", "input_tokens", "segreto", "latency", "raw_output"]) {
    assert.equal(json.includes(leak), false, `trapelato: ${leak}`);
  }
  assert.equal(view.chat.length, 2);
});

test("la chat contiene solo i turni riusciti, con id stabili", () => {
  const view = toPublicView({ ...base, followups: [turn("error"), turn("ok"), turn("pending")] });
  assert.equal(view.chat.length, 2);
  assert.match(view.chat[0].id, /-q$/);
});

test("domande rimaste: conta risposte e tentativi", () => {
  const ok = Array.from({ length: 10 }, () => turn("ok"));
  assert.equal(followupsLeft({ followups: ok }), 0);
  const errors = Array.from({ length: 15 }, () => turn("error"));
  assert.equal(followupsLeft({ followups: errors }), 0);
  assert.equal(followupsLeft({ followups: [turn("ok"), turn("error")] }), 9);
});

test("pending vecchio = abbandonato", () => {
  assert.equal(isStalePending(turn("pending", { created_at: new Date(Date.now() - 10 * 60_000).toISOString() })), true);
  assert.equal(isStalePending(turn("pending")), false);
});

test("salvataggio fallito: niente immagine né chat", () => {
  const view = toPublicView(base, { saved: false });
  assert.equal(view.item.image_url, null);
  assert.equal(view.can_chat, false);
});

test("i record già aggiornati non vengono toccati", () => {
  assert.equal(upgradeRecord(base), base);
});
