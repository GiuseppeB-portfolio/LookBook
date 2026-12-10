import { handle, readJson, allowMethods, HttpError } from "../lib/http.mjs";
import { FollowUpInput, ValuationId, fieldErrors } from "../lib/schemas.mjs";
import { reserveFollowUp, runFollowUp } from "../lib/valuationService.mjs";
import { sseResponse } from "../lib/sse.mjs";
import { hasApiKey } from "../lib/config.mjs";

// POST /api/valuations/:id/messages — domanda successiva sulla stessa valutazione.
// Gli errori di validazione, limite e concorrenza arrivano come JSON prima di qualsiasi
// chiamata al modello; la risposta di Claude arriva poi in streaming (Server-Sent Events):
//   event: delta  { text }                         pezzi di testo
//   event: done   { messages, followups_left }      turno salvato
//   event: error  { error, code, followups_left }   turno fallito e registrato
export default handle(async (req, context) => {
  allowMethods(req, ["POST"]);
  if (!hasApiKey()) throw new HttpError(500, "Servizio AI non configurato sul server.");

  const id = ValuationId.safeParse(context.params?.id);
  if (!id.success) throw new HttpError(404, "Valutazione non trovata.");

  const parsed = FollowUpInput.safeParse(await readJson(req));
  if (!parsed.success) {
    throw new HttpError(400, "Controlla la domanda.", { fields: fieldErrors(parsed.error) });
  }
  const question = parsed.data.message;

  const reservation = await reserveFollowUp(id.data, question);

  return sseResponse((emit, signal) => runFollowUp({ id: id.data, question, emit, signal, ...reservation }));
});

export const config = { path: "/api/valuations/:id/messages" };
