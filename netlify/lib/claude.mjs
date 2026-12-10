import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { MODEL, LLM_TIMEOUT_MS, VALUATION_MAX_TOKENS, FOLLOWUP_MAX_TOKENS } from "./config.mjs";
import { SYSTEM_PROMPT } from "./prompt/systemPrompt.mjs";
import { PricingOutput } from "./schemas.mjs";

// Servizio unico per le chiamate a Claude. Gli handler non usano mai l'SDK direttamente.

// Schema JSON per gli structured outputs + parser Zod, generati dalla stessa definizione
const pricingFormat = zodOutputFormat(PricingOutput);

let client;
function getClient() {
  client ??= new Anthropic({
    apiKey: process.env.ANTHROPIC_API_KEY,
    timeout: LLM_TIMEOUT_MS,
    maxRetries: 0,
  });
  return client;
}

/**
 * Errore della chiamata al modello. `code` è stabile e finisce nel record;
 * `userMessage` è il testo da mostrare; `detail` (messaggio originale) resta solo lato server.
 */
export class LlmError extends Error {
  constructor(code, userMessage, status, detail) {
    super(userMessage);
    this.code = code;
    this.userMessage = userMessage;
    this.status = status;
    this.detail = detail;
  }
}

function toLlmError(err) {
  if (err instanceof LlmError) return err;
  const detail = err?.message ?? String(err);
  if (err instanceof Anthropic.APIUserAbortError) return new LlmError("cancelled", "Richiesta annullata.", 499, detail);
  if (err instanceof Anthropic.APIConnectionTimeoutError) {
    return new LlmError("timeout", "Il modello ha impiegato troppo tempo a rispondere. Riprova tra poco.", 504, detail);
  }
  if (err instanceof Anthropic.APIConnectionError) {
    return new LlmError("network", "Non è stato possibile contattare il servizio AI. Riprova tra poco.", 502, detail);
  }
  if (err instanceof Anthropic.APIError) {
    if (err.status === 401) return new LlmError("auth", "Servizio AI non configurato correttamente.", 500, detail);
    if (err.status === 429) return new LlmError("rate_limit", "Troppe richieste in questo momento. Riprova tra qualche secondo.", 429, detail);
    if (err.status === 400) return new LlmError("bad_request", "Il modello non è riuscito a elaborare la richiesta.", 422, detail);
    return new LlmError("api_error", "Il servizio AI non è disponibile. Riprova tra poco.", 502, detail);
  }
  return new LlmError("unexpected", "Errore imprevisto durante la chiamata al modello.", 500, detail);
}

function metaFrom(message, started) {
  return {
    model: message.model,
    anthropic_message_id: message.id,
    stop_reason: message.stop_reason,
    usage: message.usage,
    latency_ms: Date.now() - started,
  };
}

/**
 * Valutazione iniziale con structured output.
 * Restituisce { result, rawOutput, meta } oppure lancia LlmError (con `meta`/`rawOutput` se disponibili).
 */
export async function requestValuation(userMessage) {
  const started = Date.now();
  let message;
  try {
    message = await getClient().messages.create({
      model: MODEL,
      max_tokens: VALUATION_MAX_TOKENS,
      system: SYSTEM_PROMPT,
      messages: [userMessage],
      output_config: { format: { type: pricingFormat.type, schema: pricingFormat.schema } },
      // Caching automatico: system prompt e foto finiscono in cache, le domande successive li rileggono
      cache_control: { type: "ephemeral" },
    });
  } catch (err) {
    throw toLlmError(err);
  }

  const meta = metaFrom(message, started);
  const rawOutput = message.content.find((b) => b.type === "text")?.text ?? "";

  let failure;
  if (message.stop_reason === "refusal") failure = new LlmError("refusal", "Il modello non ha potuto valutare questa foto.", 422);
  else if (message.stop_reason === "max_tokens") failure = new LlmError("max_tokens", "La risposta del modello è risultata incompleta. Riprova.", 502);
  else {
    try {
      return { result: pricingFormat.parse(rawOutput), rawOutput, meta };
    } catch (err) {
      failure = new LlmError("invalid_output", "Il modello ha restituito una risposta non valida. Riprova.", 502, err.message);
    }
  }
  failure.meta = meta;
  failure.rawOutput = rawOutput;
  throw failure;
}

/**
 * Domanda successiva in streaming. `onText` riceve i pezzi di testo man mano che arrivano.
 * Restituisce { text, meta } oppure lancia LlmError.
 */
export async function streamFollowUp(messages, { onText, signal } = {}) {
  const started = Date.now();
  let final;
  try {
    const stream = getClient().messages.stream(
      {
        model: MODEL,
        max_tokens: FOLLOWUP_MAX_TOKENS,
        system: SYSTEM_PROMPT,
        messages,
        cache_control: { type: "ephemeral" },
      },
      { signal },
    );
    stream.on("text", (delta) => onText?.(delta));
    final = await stream.finalMessage();
  } catch (err) {
    throw toLlmError(err);
  }

  const meta = metaFrom(final, started);
  const text = final.content
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("")
    .trim();

  let failure;
  if (final.stop_reason === "refusal") failure = new LlmError("refusal", "Il modello non ha risposto a questa domanda. Prova a riformularla.", 422);
  else if (!text) failure = new LlmError("empty", "Il modello non ha fornito una risposta. Riprova.", 502);
  if (failure) {
    failure.meta = meta;
    throw failure;
  }
  return { text, meta };
}
