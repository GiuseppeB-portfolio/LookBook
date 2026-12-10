import { MODEL } from "./config.mjs";
import { SYSTEM_PROMPT_VERSION } from "./prompt/systemPrompt.mjs";
import { buildValuationText, valuationUserMessage, followUpMessages } from "./prompt/messages.mjs";
import { requestValuation, streamFollowUp, LlmError } from "./claude.mjs";
import { insertValuation, findValuation, updateValuation, saveImage, findImage, ConflictError } from "./repository.mjs";
import { SCHEMA_VERSION, isStalePending, followupsLeft, toPublicView } from "./records.mjs";
import { HttpError } from "./http.mjs";

// Logica applicativa condivisa dagli handler: valutazione, domande successive e lettura.

/** Salvataggio "best effort": se fallisce, l'utente riceve comunque la valutazione. */
async function persistNew(record, image) {
  try {
    await Promise.all([insertValuation(record), saveImage(record.id, image.base64, image.mediaType)]);
    return true;
  } catch (err) {
    console.error(`[valuations] Persistenza fallita per ${record.id}:`, err);
    return false;
  }
}

/** Crea una valutazione. Restituisce la vista pubblica, oppure lancia HttpError. */
export async function createValuation({ category, brand, condition, image }) {
  const now = new Date();
  const userText = buildValuationText({ category, brand, condition }, now);
  const record = {
    schema_version: SCHEMA_VERSION,
    id: crypto.randomUUID(),
    created_at: now.toISOString(),
    updated_at: now.toISOString(),
    status: "ok",
    model: MODEL,
    system_prompt_version: SYSTEM_PROMPT_VERSION,
    input: { category, brand, condition, image: { key: null, media_type: image.mediaType } },
    valuation: { user_text: userText, raw_output: "", result: null },
    followups: [],
  };
  record.input.image.key = record.id;

  try {
    const { result, rawOutput, meta } = await requestValuation(valuationUserMessage(userText, image));
    Object.assign(record.valuation, { raw_output: rawOutput, result, ...meta });
  } catch (err) {
    if (!(err instanceof LlmError)) throw err;
    record.status = "error";
    record.error = { stage: "valuation", code: err.code, detail: err.detail ?? null };
    Object.assign(record.valuation, { raw_output: err.rawOutput ?? "", ...(err.meta ?? {}) });
    await persistNew(record, image);
    console.error(`[valuations] Valutazione ${record.id} fallita: ${err.code}`, err.detail ?? "");
    throw new HttpError(err.status, err.userMessage, { code: err.code });
  }

  const saved = await persistNew(record, image);
  return toPublicView(record, { saved });
}

export async function getValuationView(id) {
  const found = await findValuation(id);
  if (!found || found.record.status !== "ok") throw new HttpError(404, "Valutazione non trovata.");
  return toPublicView(found.record);
}

export async function getValuationImage(id) {
  const found = await findValuation(id);
  if (!found || found.record.status !== "ok") return null;
  return findImage(id);
}

/**
 * Prenota un turno PRIMA di chiamare il modello, con una scrittura condizionale.
 * Due richieste contemporanee non possono prenotare entrambe: la seconda riceve 409
 * senza aver consumato una chiamata a Claude, e il limite di domande non si può superare.
 */
export async function reserveFollowUp(id, question) {
  const turnId = crypto.randomUUID();
  const now = new Date();

  const record = await updateValuation(id, (rec) => {
    if (rec.status !== "ok") throw new HttpError(404, "Valutazione non trovata.");

    for (const turn of rec.followups) {
      if (isStalePending(turn, now.getTime())) {
        Object.assign(turn, { status: "error", completed_at: now.toISOString(), error: { code: "abandoned", detail: null } });
      }
    }
    if (rec.followups.some((t) => t.status === "pending")) {
      throw new HttpError(409, "C'è già una risposta in arrivo per questa valutazione. Attendi che finisca.", { code: "busy" });
    }
    if (followupsLeft(rec) <= 0) {
      throw new HttpError(409, "Hai esaurito le domande disponibili per questa valutazione.", { code: "limit_reached" });
    }

    rec.followups.push({
      id: turnId,
      status: "pending",
      question,
      created_at: now.toISOString(),
      model: MODEL,
      system_prompt_version: SYSTEM_PROMPT_VERSION,
    });
    return rec;
  }).catch((err) => {
    if (err instanceof ConflictError) {
      throw new HttpError(409, "C'è già una risposta in arrivo per questa valutazione. Attendi che finisca.", { code: "busy" });
    }
    throw err;
  });
  if (!record) throw new HttpError(404, "Valutazione non trovata.");

  const image = await findImage(id);
  if (!image) {
    await failFollowUp(id, turnId, { code: "image_missing", detail: null });
    throw new HttpError(409, "La foto di questa valutazione non è più disponibile: avviane una nuova.");
  }
  return { turnId, record, image };
}

function patchTurn(id, turnId, patch) {
  return updateValuation(id, (rec) => {
    const turn = rec.followups.find((t) => t.id === turnId);
    if (turn) Object.assign(turn, patch, { completed_at: new Date().toISOString() });
    return rec;
  });
}

export async function completeFollowUp(id, turnId, answer, meta) {
  const rec = await patchTurn(id, turnId, { status: "ok", answer, ...meta });
  return rec ? followupsLeft(rec) : 0;
}

/** Ogni fallimento viene registrato allo stesso modo e conta nei tentativi. */
export async function failFollowUp(id, turnId, { code, detail, meta }) {
  try {
    await patchTurn(id, turnId, { status: "error", error: { code, detail: detail ?? null }, ...(meta ?? {}) });
  } catch (err) {
    console.error(`[valuations] Impossibile registrare l'errore del turno ${turnId}:`, err);
  }
}

/**
 * Esegue una domanda successiva già prenotata, in streaming.
 * `emit(event, data)` invia gli eventi al client. Non lancia: gli errori diventano un evento "error".
 */
export async function runFollowUp({ id, turnId, record, image, question, emit, signal }) {
  try {
    const messages = followUpMessages(record, image, question);
    const { text, meta } = await streamFollowUp(messages, { onText: (delta) => emit("delta", { text: delta }), signal });
    const left = await completeFollowUp(id, turnId, text, meta);
    emit("done", {
      messages: [
        { id: `${turnId}-q`, role: "user", content: question },
        { id: `${turnId}-a`, role: "assistant", content: text },
      ],
      followups_left: left,
    });
  } catch (err) {
    const llm = err instanceof LlmError ? err : null;
    await failFollowUp(id, turnId, { code: llm?.code ?? "unexpected", detail: llm?.detail ?? err?.message, meta: llm?.meta });
    if (!llm) console.error(`[valuations] Errore nel turno ${turnId}:`, err);
    const fresh = await findValuation(id).catch(() => null);
    emit("error", {
      error: llm?.userMessage ?? "Errore imprevisto. Riprova.",
      code: llm?.code ?? "unexpected",
      followups_left: fresh ? followupsLeft(fresh.record) : undefined,
    });
  }
}
