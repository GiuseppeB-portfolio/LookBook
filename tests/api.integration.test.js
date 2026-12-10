import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BlobsServer } from "@netlify/blobs/server";
import { getStore } from "@netlify/blobs";
import { startMockAnthropic, VALID_OUTPUT } from "./helpers/mockAnthropic.js";

// Test di integrazione delle quattro rotte: Blobs reale (server locale) e Claude simulato.

const PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const validBody = { category: "Felpe", brand: "Zara", condition: "buono", image: PNG };

let blobs, blobsDir, anthropic, routes;

before(async () => {
  blobsDir = await mkdtemp(join(tmpdir(), "lookbook-blobs-"));
  blobs = new BlobsServer({ directory: blobsDir, token: "test" });
  const { port } = await blobs.start();
  anthropic = await startMockAnthropic();

  process.env.NETLIFY_BLOBS_CONTEXT = Buffer.from(
    JSON.stringify({ edgeURL: `http://127.0.0.1:${port}`, uncachedEdgeURL: `http://127.0.0.1:${port}`, token: "test", siteID: "test" }),
  ).toString("base64");
  process.env.ANTHROPIC_API_KEY = "test";
  process.env.ANTHROPIC_BASE_URL = anthropic.url;

  routes = {
    create: (await import("../netlify/functions/valuations-create.mjs")).default,
    get: (await import("../netlify/functions/valuations-get.mjs")).default,
    image: (await import("../netlify/functions/valuations-image.mjs")).default,
    messages: (await import("../netlify/functions/valuations-messages.mjs")).default,
  };
});

after(async () => {
  await anthropic.close();
  await blobs.stop();
  await rm(blobsDir, { recursive: true, force: true });
});

beforeEach(() => {
  Object.assign(anthropic.state, { valuationOutput: VALID_OUTPUT, followUpText: "Risposta di prova.", followUpDelayMs: 0, followUpStopReason: "end_turn" });
  anthropic.state.requests.length = 0;
});

const post = (body) => new Request("http://x/api", { method: "POST", body: JSON.stringify(body) });
const get = () => new Request("http://x/api");

async function createValuation() {
  const res = await routes.create(post(validBody), {});
  assert.equal(res.status, 201);
  return res.json();
}

/** Legge una risposta SSE e restituisce gli eventi come [{ event, data }]. */
async function readEvents(res) {
  const text = await res.text();
  return text
    .trim()
    .split("\n\n")
    .map((chunk) => {
      const event = chunk.match(/^event: (.*)$/m)[1];
      const data = JSON.parse(chunk.match(/^data: (.*)$/m)[1]);
      return { event, data };
    });
}

const ask = (id, message) => routes.messages(post({ message }), { params: { id } });

test("POST /api/valuations crea la valutazione e restituisce solo la vista pubblica", async () => {
  const view = await createValuation();
  assert.equal(view.result.suggested_price, 12);
  assert.equal(view.saved, true);
  assert.equal(view.can_chat, true);
  assert.equal(view.followups_left, 10);
  assert.deepEqual(view.chat, []);
  assert.equal(view.item.image_url, `/api/valuations/${view.id}/image`);
  for (const internal of ["model", "system_prompt_version", "usage", "latency_ms", "valuation", "error", "messages", "followups"]) {
    assert.equal(internal in view, false, `${internal} non deve essere esposto`);
  }
  const request = anthropic.state.requests[0];
  assert.deepEqual(request.cache_control, { type: "ephemeral" });
  assert.equal(request.output_config.format.type, "json_schema");
});

test("errori di validazione restituiti campo per campo", async () => {
  const res = await routes.create(post({ category: "Astronavi", brand: " ", image: "!!!" }), {});
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.deepEqual(Object.keys(body.fields).sort(), ["brand", "category", "condition", "image"]);
  assert.equal(anthropic.state.requests.length, 0);
});

test("prezzo fuori range: errore registrato, nessun risultato incoerente all'utente", async () => {
  anthropic.state.valuationOutput = { ...VALID_OUTPUT, suggested_price: 40 };
  const res = await routes.create(post(validBody), {});
  assert.equal(res.status, 502);
  assert.equal((await res.json()).code, "invalid_output");
});

test("GET restituisce vista pubblica e immagine; id inesistente o non valido → 404", async () => {
  const { id } = await createValuation();
  const view = await (await routes.get(get(), { params: { id } })).json();
  assert.equal(view.id, id);
  assert.equal("valuation" in view, false);

  const img = await routes.image(get(), { params: { id } });
  assert.equal(img.status, 200);
  assert.equal(img.headers.get("content-type"), "image/png");

  assert.equal((await routes.get(get(), { params: { id: crypto.randomUUID() } })).status, 404);
  assert.equal((await routes.get(get(), { params: { id: "../etc" } })).status, 404);
});

test("domanda successiva in streaming: delta, done e chat pronta nella GET", async () => {
  const { id } = await createValuation();
  anthropic.state.followUpText = "A 15 euro vendi più lentamente.";
  const res = await ask(id, "E se lo metto a 15?");
  assert.equal(res.headers.get("content-type"), "text/event-stream; charset=utf-8");
  const events = await readEvents(res);

  const deltas = events.filter((e) => e.event === "delta").map((e) => e.data.text).join("");
  assert.equal(deltas, "A 15 euro vendi più lentamente.");
  const done = events.at(-1);
  assert.equal(done.event, "done");
  assert.equal(done.data.followups_left, 9);

  const view = await (await routes.get(get(), { params: { id } })).json();
  assert.deepEqual(view.chat.map((m) => [m.role, m.content]), [
    ["user", "E se lo metto a 15?"],
    ["assistant", "A 15 euro vendi più lentamente."],
  ]);
  assert.ok(view.chat.every((m) => typeof m.id === "string"));

  // La cronologia inviata a Claude contiene foto, valutazione e domanda, con caching automatico
  const sent = anthropic.state.requests.at(-1);
  assert.deepEqual(sent.messages.map((m) => m.role), ["user", "assistant", "user"]);
  assert.equal(sent.messages[0].content[0].type, "image");
  assert.deepEqual(sent.cache_control, { type: "ephemeral" });
});

test("doppio invio: la seconda domanda riceve 409 senza chiamare Claude", async () => {
  // Il primo turno resta "pending" mentre Claude risponde (ritardo simulato); la seconda
  // richiesta arriva in quel momento, come con un doppio click o una seconda scheda.
  // Nota: l'emulatore locale di Blobs non rende atomica la scrittura condizionale per
  // richieste nello stesso istante; in produzione Netlify la applica in modo atomico.
  const { id } = await createValuation();
  anthropic.state.followUpDelayMs = 300;
  const callsBefore = anthropic.state.requests.length;

  const first = await ask(id, "Prima");
  assert.equal(first.status, 200);
  const second = await ask(id, "Seconda");
  assert.equal(second.status, 409);
  assert.equal((await second.json()).code, "busy");
  await readEvents(first);

  assert.equal(anthropic.state.requests.length - callsBefore, 1);
});

test("scrittura con etag superato: il repository rilegge e riapplica la modifica", async () => {
  const repo = await import("../netlify/lib/repository.mjs");
  const id = crypto.randomUUID();
  await repo.insertValuation({ schema_version: 2, id, followups: [] });
  const store = getStore({ name: "conversations", consistency: "strong" });

  let calls = 0;
  const saved = await repo.updateValuation(id, async (rec) => {
    calls++;
    // Al primo tentativo un'altra istanza scrive tra la nostra lettura e la nostra scrittura
    if (calls === 1) await store.setJSON(id, { ...rec, followups: ["altra istanza"] });
    rec.followups.push("mia modifica");
    return rec;
  });

  assert.equal(calls, 2);
  assert.deepEqual(saved.followups, ["altra istanza", "mia modifica"]);
});

test("risposta vuota: errore registrato come gli altri e conteggiato nei tentativi", async () => {
  const { id } = await createValuation();
  anthropic.state.followUpText = "";
  const events = await readEvents(await ask(id, "Ciao?"));
  assert.equal(events.at(-1).event, "error");
  assert.equal(events.at(-1).data.code, "empty");

  const raw = await getStore({ name: "conversations", consistency: "strong" }).get(id, { type: "json" });
  assert.equal(raw.followups[0].status, "error");
  assert.equal(raw.followups[0].error.code, "empty");
});

test("limite di tentativi: dopo 15 errori la conversazione non accetta altre domande", async () => {
  const { id } = await createValuation();
  anthropic.state.followUpText = "";
  for (let i = 0; i < 15; i++) await readEvents(await ask(id, `Tentativo ${i}`));
  const res = await ask(id, "Ancora?");
  assert.equal(res.status, 409);
  assert.equal((await res.json()).code, "limit_reached");
  const view = await (await routes.get(get(), { params: { id } })).json();
  assert.equal(view.can_chat, false);
});

test("turno pending abbandonato non blocca la conversazione", async () => {
  const { id } = await createValuation();
  const store = getStore({ name: "conversations", consistency: "strong" });
  const rec = await store.get(id, { type: "json" });
  rec.followups.push({ id: "old", status: "pending", question: "?", created_at: new Date(Date.now() - 5 * 60_000).toISOString() });
  await store.setJSON(id, rec);

  const events = await readEvents(await ask(id, "Ci sei?"));
  assert.equal(events.at(-1).event, "done");
  const after = await store.get(id, { type: "json" });
  assert.equal(after.followups[0].error.code, "abandoned");
});

test("record nel formato precedente: letti e convertiti senza indici magici nel front end", async () => {
  const id = crypto.randomUUID();
  const store = getStore({ name: "conversations", consistency: "strong" });
  await store.setJSON(id, {
    id,
    created_at: "2026-12-07T16:32:26.849Z",
    status: "ok",
    model: "claude-haiku-5-5",
    system_prompt_version: "1.1.0",
    input: { category: "Felpe", brand: "zara", condition: "buono", image: { store: "item-images", key: id, media_type: "image/png" } },
    messages: [
      { role: "user", content: [{ type: "image", source: { type: "blob_ref", key: id } }, { type: "text", text: "Valuta questo capo" }] },
      { role: "assistant", content: JSON.stringify(VALID_OUTPUT) },
      { role: "user", content: "Domanda vecchia" },
      { role: "assistant", content: "Risposta vecchia" },
    ],
    followups: [{ status: "error" }, { status: "ok" }],
    result: VALID_OUTPUT,
  });
  await getStore({ name: "item-images", consistency: "strong" }).set(id, PNG, { metadata: { media_type: "image/png" } });

  const view = await (await routes.get(get(), { params: { id } })).json();
  assert.deepEqual(view.chat.map((m) => m.content), ["Domanda vecchia", "Risposta vecchia"]);
  assert.equal(view.followups_left, 9);

  // Una nuova domanda sul record vecchio ricostruisce correttamente la cronologia
  const events = await readEvents(await ask(id, "Nuova domanda"));
  assert.equal(events.at(-1).event, "done");
  const sent = anthropic.state.requests.at(-1);
  assert.deepEqual(sent.messages.map((m) => (typeof m.content === "string" ? m.content : "[blocchi]")), [
    "[blocchi]",
    JSON.stringify(VALID_OUTPUT),
    "Domanda vecchia",
    "Risposta vecchia",
    "Nuova domanda",
  ]);
});

test("metodi non consentiti → 405", async () => {
  const res = await routes.create(new Request("http://x/api", { method: "DELETE" }), {});
  assert.equal(res.status, 405);
});
