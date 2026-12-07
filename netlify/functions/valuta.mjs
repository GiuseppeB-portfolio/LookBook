import Anthropic from "@anthropic-ai/sdk";
import { SYSTEM_PROMPT, SYSTEM_PROMPT_VERSION } from "../lib/systemPrompt.mjs";
import { PRICING_SCHEMA } from "../lib/schema.mjs";
import { validateInput, normalizeResult, isValidConversationId } from "../lib/validation.mjs";
import { buildUserMessage, messageForStorage } from "../lib/userMessage.mjs";
import { saveConversation, getConversation, saveImage, getImage } from "../lib/storage.mjs";

// Haiku è il default perché le funzioni sincrone di Netlify vanno in timeout
// dopo 10 secondi (26 sul piano Pro, su richiesta). Per stime più accurate puoi
// impostare ANTHROPIC_MODEL=claude-sonnet-5-5 nelle variabili d'ambiente.
const MODEL = process.env.ANTHROPIC_MODEL || "claude-haiku-5-5";
const MAX_TOKENS = 1024;
const LLM_TIMEOUT_MS = Number(process.env.LLM_TIMEOUT_MS) || 9000;

let client;
function getClient() {
  if (!client) {
    client = new Anthropic({
      apiKey: process.env.ANTHROPIC_API_KEY,
      timeout: LLM_TIMEOUT_MS,
      maxRetries: 0, // con un timeout di piattaforma così stretto un retry non farebbe in tempo
    });
  }
  return client;
}

function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers },
  });
}

/** Salvataggio "best effort": un errore di persistenza non deve far perdere la valutazione all'utente. */
async function persist(record, imageBase64, mediaType) {
  try {
    await Promise.all([
      saveConversation(record),
      imageBase64 ? saveImage(record.id, imageBase64, mediaType) : Promise.resolve(),
    ]);
    return true;
  } catch (err) {
    console.error(`[valuta] Persistenza fallita per ${record.id}:`, err);
    return false;
  }
}

function describeLlmError(err) {
  if (err instanceof Anthropic.APIConnectionTimeoutError) {
    return { status: 504, message: "Il modello ha impiegato troppo tempo a rispondere. Riprova tra poco." };
  }
  if (err instanceof Anthropic.APIError) {
    if (err.status === 401) return { status: 500, message: "Chiave API Anthropic non valida o mancante." };
    if (err.status === 429) return { status: 429, message: "Troppe richieste in questo momento. Riprova tra qualche secondo." };
    if (err.status === 400) return { status: 422, message: "Il modello non è riuscito a elaborare la richiesta (immagine o dati non validi)." };
    if (err.status >= 500) return { status: 502, message: "Il servizio AI non è disponibile. Riprova tra poco." };
  }
  return { status: 500, message: "Errore imprevisto durante la valutazione." };
}

async function handlePost(req) {
  if (!process.env.ANTHROPIC_API_KEY) {
    return json({ error: "ANTHROPIC_API_KEY non configurata sul server." }, 500);
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Body JSON non valido." }, 400);
  }

  const validation = validateInput(body);
  if (!validation.ok) {
    return json({ error: "Dati non validi.", details: validation.errors }, 400);
  }

  const input = validation.data;
  const id = crypto.randomUUID();
  const createdAt = new Date();
  const userMessage = buildUserMessage(input, createdAt);

  const record = {
    id,
    created_at: createdAt.toISOString(),
    status: "pending",
    model: MODEL,
    system_prompt_version: SYSTEM_PROMPT_VERSION,
    input: {
      category: input.category,
      brand: input.brand,
      condition: input.condition,
      image: { store: "item-images", key: id, media_type: input.mediaType },
    },
    messages: [messageForStorage(userMessage, id)],
  };

  const started = Date.now();
  let response;
  try {
    response = await getClient().messages.create({
      model: MODEL,
      max_tokens: MAX_TOKENS,
      system: SYSTEM_PROMPT,
      messages: [userMessage],
      output_config: { format: { type: "json_schema", schema: PRICING_SCHEMA } },
    });
  } catch (err) {
    const { status, message } = describeLlmError(err);
    console.error(`[valuta] Errore LLM per ${id}:`, err);
    record.status = "error";
    record.latency_ms = Date.now() - started;
    record.error = { stage: "llm", message: err?.message ?? String(err), http_status: err?.status ?? null };
    await persist(record, input.imageBase64, input.mediaType);
    return json({ error: message, conversation_id: id }, status);
  }

  record.latency_ms = Date.now() - started;
  record.anthropic_message_id = response.id;
  record.stop_reason = response.stop_reason;
  record.usage = response.usage;

  const rawText = response.content.find((b) => b.type === "text")?.text ?? "";
  record.messages.push({ role: "assistant", content: rawText });

  let normalized;
  try {
    if (response.stop_reason === "refusal") throw new Error("Il modello ha rifiutato la richiesta.");
    if (response.stop_reason === "max_tokens") throw new Error("Risposta troncata (max_tokens).");
    normalized = normalizeResult(JSON.parse(rawText));
  } catch (err) {
    console.error(`[valuta] Risposta non valida per ${id}:`, err);
    record.status = "error";
    record.error = { stage: "parsing", message: err.message };
    await persist(record, input.imageBase64, input.mediaType);
    return json({ error: "Il modello ha restituito una risposta non valida. Riprova.", conversation_id: id }, 502);
  }

  record.status = "ok";
  record.result = normalized.result;
  record.warnings = normalized.warnings;
  const persisted = await persist(record, input.imageBase64, input.mediaType);

  return json({ conversation_id: id, persisted, ...normalized.result });
}

async function handleGet(req) {
  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  if (!isValidConversationId(id)) {
    return json({ error: "Parametro id mancante o non valido." }, 400);
  }

  const record = await getConversation(id);
  if (!record) return json({ error: "Conversazione non trovata." }, 404);

  if (url.searchParams.get("image") === "1") {
    record.image = await getImage(id);
  }
  return json(record);
}

export default async (req) => {
  try {
    if (req.method === "POST") return await handlePost(req);
    if (req.method === "GET") return await handleGet(req);
    return json({ error: "Metodo non consentito." }, 405, { Allow: "GET, POST" });
  } catch (err) {
    console.error("[valuta] Errore non gestito:", err);
    return json({ error: "Errore interno del server." }, 500);
  }
};

export const config = {
  path: "/api/valuta",
};
