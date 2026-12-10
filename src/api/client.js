import { createSseParser } from "../lib/sse.js";

// Client delle API. Tre rotte esplicite, nessun contratto implicito nel body:
//   POST /api/valuations                 nuova valutazione
//   GET  /api/valuations/:id             valutazione salvata (risultato, chat, domande rimaste)
//   POST /api/valuations/:id/messages    domanda successiva, risposta in streaming

/** Errore delle API con i dettagli per campo, se il server li fornisce. */
export class ApiError extends Error {
  constructor(message, { status = 0, fields = null, code = null } = {}) {
    super(message);
    this.status = status;
    this.fields = fields;
    this.code = code;
  }
}

function errorFromBody(status, body) {
  if (body && typeof body.error === "string") {
    return new ApiError(body.error, { status, fields: body.fields ?? null, code: body.code ?? null });
  }
  if (status === 413) return new ApiError("La foto è troppo pesante.", { status });
  if (status === 502 || status === 504) return new ApiError("Il server ha impiegato troppo tempo a rispondere. Riprova.", { status });
  return new ApiError(`Risposta inattesa dal server (HTTP ${status}).`, { status });
}

function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * Crea una valutazione. Usa XMLHttpRequest invece di fetch perché permette di sapere
 * quando l'upload della foto è terminato: `onUploaded` segna il passaggio a "analisi in corso".
 */
export function createValuation(payload, { signal, onUploaded } = {}) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/valuations");
    xhr.setRequestHeader("Content-Type", "application/json");
    xhr.timeout = 60_000;

    xhr.upload.onload = () => onUploaded?.();
    xhr.onload = () => {
      const body = parseJson(xhr.responseText);
      if (xhr.status >= 200 && xhr.status < 300 && body) resolve(body);
      else reject(errorFromBody(xhr.status, body));
    };
    xhr.onerror = () => reject(new ApiError("Impossibile contattare il server. Controlla la connessione."));
    xhr.ontimeout = () => reject(new ApiError("La richiesta è scaduta. Riprova."));
    xhr.onabort = () => reject(new DOMException("Richiesta annullata", "AbortError"));

    if (signal) {
      if (signal.aborted) return xhr.abort();
      signal.addEventListener("abort", () => xhr.abort(), { once: true });
    }
    xhr.send(JSON.stringify(payload));
  });
}

export async function getValuation(id, { signal } = {}) {
  let response;
  try {
    response = await fetch(`/api/valuations/${encodeURIComponent(id)}`, { signal });
  } catch (err) {
    if (err.name === "AbortError") throw err;
    throw new ApiError("Impossibile contattare il server.");
  }
  const body = parseJson(await response.text());
  if (!response.ok || !body) throw errorFromBody(response.status, body);
  return body;
}

/**
 * Invia una domanda e legge la risposta in streaming.
 * `onDelta(text)` riceve i pezzi di testo; la promessa si risolve con l'evento finale
 * { messages, followups_left } oppure viene rifiutata con ApiError.
 */
export async function sendMessage(id, message, { signal, onDelta } = {}) {
  let response;
  try {
    response = await fetch(`/api/valuations/${encodeURIComponent(id)}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message }),
      signal,
    });
  } catch (err) {
    if (err.name === "AbortError") throw err;
    throw new ApiError("Impossibile contattare il server.");
  }

  // Errori prima dello streaming (validazione, limite, concorrenza) arrivano come JSON
  if (!response.ok || !response.headers.get("content-type")?.includes("text/event-stream")) {
    throw errorFromBody(response.status, parseJson(await response.text()));
  }

  let result = null;
  let failure = null;
  const push = createSseParser((event, data) => {
    if (event === "delta") onDelta?.(data.text);
    else if (event === "done") result = data;
    else if (event === "error") {
      failure = new ApiError(data.error, { code: data.code, status: 200 });
      failure.followupsLeft = data.followups_left;
    }
  });

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    push(value);
  }

  if (failure) throw failure;
  if (!result) throw new ApiError("La risposta si è interrotta. Riprova.");
  return result;
}
