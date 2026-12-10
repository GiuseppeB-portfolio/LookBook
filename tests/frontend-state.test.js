import { test } from "node:test";
import assert from "node:assert/strict";
import { valuationReducer, initialValuationState } from "../src/state/valuationReducer.js";
import { chatReducer, initChatState } from "../src/state/chatReducer.js";
import { createSseParser } from "../src/lib/sse.js";

// Stato del front end: reducer e parser sono funzioni pure, testabili senza browser.

test("valutazione: invio → upload completato → risultato", () => {
  let s = valuationReducer(initialValuationState, { type: "SUBMIT_START", preview: "blob:x", now: 1 });
  assert.equal(s.phase, "sending");
  s = valuationReducer(s, { type: "UPLOADED" });
  assert.equal(s.phase, "analyzing");
  s = valuationReducer(s, { type: "SUBMIT_SUCCESS", valuation: { id: "v" } });
  assert.equal(s.phase, "done");
  assert.equal(s.localPreview, "blob:x");
});

test("valutazione: errori per campo e loro rimozione", () => {
  let s = valuationReducer(initialValuationState, { type: "SUBMIT_FAILURE", error: "Controlla", fieldErrors: { brand: "x", category: "y" } });
  assert.equal(s.phase, "idle");
  s = valuationReducer(s, { type: "CLEAR_FIELD_ERROR", field: "brand" });
  assert.deepEqual(s.fieldErrors, { category: "y" });
});

test("valutazione: annullamento torna al form con un avviso", () => {
  const s = valuationReducer({ ...initialValuationState, phase: "analyzing" }, { type: "CANCELLED" });
  assert.equal(s.phase, "idle");
  assert.equal(s.notice, "Valutazione annullata.");
});

const valuation = { id: "v", chat: [{ id: "a-q", role: "user", content: "Ciao" }, { id: "a-a", role: "assistant", content: "Ciao!" }], followups_left: 9 };

test("chat: streaming con id provvisori sostituiti da quelli del server", () => {
  let s = initChatState(valuation);
  s = chatReducer(s, { type: "SEND", question: "Prezzo?", tempId: "tmp" });
  s = chatReducer(s, { type: "DELTA", text: "Dodici " });
  s = chatReducer(s, { type: "DELTA", text: "euro." });
  assert.equal(s.messages.at(-1).content, "Dodici euro.");
  assert.equal(s.announcement, "");
  s = chatReducer(s, {
    type: "DONE",
    messages: [{ id: "b-q", role: "user", content: "Prezzo?" }, { id: "b-a", role: "assistant", content: "Dodici euro." }],
    followupsLeft: 8,
  });
  assert.deepEqual(s.messages.map((m) => m.id), ["a-q", "a-a", "b-q", "b-a"]);
  assert.equal(s.followupsLeft, 8);
  assert.equal(s.announcement, "Risposta ricevuta.");
});

test("chat: errore rimuove i messaggi provvisori e aggiorna le domande rimaste", () => {
  let s = chatReducer(initChatState(valuation), { type: "SEND", question: "?", tempId: "t" });
  s = chatReducer(s, { type: "FAIL", error: "Riprova", followupsLeft: 8 });
  assert.equal(s.messages.length, 2);
  assert.equal(s.error, "Riprova");
  assert.equal(s.followupsLeft, 8);
});

test("parser SSE: eventi spezzati in più pezzi", () => {
  const events = [];
  const push = createSseParser((event, data) => events.push([event, data]));
  push('event: delta\ndata: {"text":"Ci');
  push('ao"}\n\nevent: done\r\n');
  push('data: {"followups_left":9}\r\n\r\n');
  assert.deepEqual(events, [["delta", { text: "Ciao" }], ["done", { followups_left: 9 }]]);
});
