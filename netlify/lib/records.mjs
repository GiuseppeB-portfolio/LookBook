import { MAX_FOLLOWUPS, MAX_FOLLOWUP_ATTEMPTS } from "../../shared/options.js";
import { PENDING_TURN_TTL_MS } from "./config.mjs";

// Formato del record salvato e funzioni pure che lo leggono o lo trasformano.
// Nessun accesso a rete o storage: tutto qui è testabile in isolamento.
//
// Record (schema_version 2):
// {
//   schema_version, id, created_at, updated_at, status: "ok" | "error",
//   model, system_prompt_version,
//   input: { category, brand, condition, image: { key, media_type } },
//   valuation: { user_text, raw_output, result, latency_ms, usage, stop_reason, anthropic_message_id },
//   error?: { stage, code, detail },
//   followups: [{ id, status: "pending" | "ok" | "error", question, answer?, created_at,
//                 completed_at?, model, system_prompt_version, latency_ms?, usage?, stop_reason?,
//                 anthropic_message_id?, error?: { code, detail } }]
// }

export const SCHEMA_VERSION = 2;

/** Converte i record salvati con il formato precedente (messaggi grezzi) nel formato corrente. */
export function upgradeRecord(record) {
  if (!record || record.schema_version === SCHEMA_VERSION) return record;

  const messages = record.messages ?? [];
  const userText = messages[0]?.content?.find?.((b) => b.type === "text")?.text ?? "";
  // Nel formato v1 i turni riusciti sono coppie domanda/risposta dopo i primi due messaggi
  const pairs = [];
  for (let i = 2; i + 1 < messages.length; i += 2) pairs.push([messages[i].content, messages[i + 1].content]);

  let pairIndex = 0;
  const followups = (record.followups ?? []).map((f, i) => {
    const turn = { ...f, id: `legacy-${i}` };
    if (f.status === "ok") {
      const [question, answer] = pairs[pairIndex++] ?? ["", ""];
      Object.assign(turn, { question, answer });
    }
    return turn;
  });

  return {
    schema_version: SCHEMA_VERSION,
    id: record.id,
    created_at: record.created_at,
    updated_at: record.updated_at ?? record.created_at,
    status: record.status === "ok" ? "ok" : "error",
    model: record.model,
    system_prompt_version: record.system_prompt_version,
    input: {
      category: record.input?.category,
      brand: record.input?.brand,
      condition: record.input?.condition,
      image: { key: record.input?.image?.key ?? record.id, media_type: record.input?.image?.media_type },
    },
    valuation: {
      user_text: userText,
      raw_output: typeof messages[1]?.content === "string" ? messages[1].content : "",
      result: record.result ?? null,
      latency_ms: record.latency_ms,
      usage: record.usage,
      stop_reason: record.stop_reason,
      anthropic_message_id: record.anthropic_message_id,
    },
    ...(record.error ? { error: { stage: record.error.stage, code: "legacy", detail: record.error.message } } : {}),
    followups,
  };
}

/** Un turno "pending" troppo vecchio appartiene a una funzione interrotta: non blocca più. */
export function isStalePending(turn, now = Date.now()) {
  return turn.status === "pending" && now - Date.parse(turn.created_at) > PENDING_TURN_TTL_MS;
}

/** Domande ancora disponibili: limite sulle risposte riuscite e sui tentativi totali. */
export function followupsLeft(record) {
  const turns = record.followups ?? [];
  const answered = turns.filter((t) => t.status === "ok").length;
  return Math.max(0, Math.min(MAX_FOLLOWUPS - answered, MAX_FOLLOWUP_ATTEMPTS - turns.length));
}

/**
 * Vista pubblica del record: solo ciò che serve alla UI.
 * Modello, versione del prompt, token, latenze, errori interni e output grezzo restano sul server.
 */
export function toPublicView(record, { saved = true } = {}) {
  const chat = [];
  for (const turn of record.followups ?? []) {
    if (turn.status !== "ok") continue;
    chat.push({ id: `${turn.id}-q`, role: "user", content: turn.question });
    chat.push({ id: `${turn.id}-a`, role: "assistant", content: turn.answer });
  }
  const left = followupsLeft(record);
  return {
    id: record.id,
    created_at: record.created_at,
    item: {
      category: record.input.category,
      brand: record.input.brand,
      condition: record.input.condition,
      image_url: saved ? `/api/valuations/${record.id}/image` : null,
    },
    result: record.valuation.result,
    chat,
    followups_left: left,
    saved,
    can_chat: saved && record.status === "ok" && left > 0,
  };
}
