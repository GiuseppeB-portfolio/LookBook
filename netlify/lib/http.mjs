// Utilità HTTP condivise dagli handler: risposte JSON, errori tipizzati e gestione centralizzata.

/** Errore con stato HTTP e messaggio pensato per l'utente. `fields` mappa campo → messaggio. */
export class HttpError extends Error {
  constructor(status, message, { fields, code } = {}) {
    super(message);
    this.status = status;
    this.fields = fields;
    this.code = code;
  }
}

const BASE_HEADERS = { "Cache-Control": "no-store" };

export function json(body, status = 200, headers = {}) {
  return Response.json(body, { status, headers: { ...BASE_HEADERS, ...headers } });
}

export function errorResponse(err) {
  const body = { error: err.message };
  if (err.fields) body.fields = err.fields;
  if (err.code) body.code = err.code;
  return json(body, err.status);
}

export async function readJson(req) {
  try {
    return await req.json();
  } catch {
    throw new HttpError(400, "Il corpo della richiesta non è un JSON valido.");
  }
}

export function allowMethods(req, methods) {
  if (!methods.includes(req.method)) {
    throw new HttpError(405, "Metodo non consentito.");
  }
}

/**
 * Avvolge un handler: gli HttpError diventano risposte con il loro stato,
 * tutto il resto diventa un 500 generico (il dettaglio resta nei log).
 */
export function handle(fn) {
  return async (req, context) => {
    try {
      return await fn(req, context);
    } catch (err) {
      if (err instanceof HttpError) return errorResponse(err);
      console.error("[api] Errore non gestito:", err);
      return json({ error: "Errore interno del server." }, 500);
    }
  };
}
