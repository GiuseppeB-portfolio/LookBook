import { handle, json, allowMethods, HttpError } from "../lib/http.mjs";
import { ValuationId } from "../lib/schemas.mjs";
import { getValuationView } from "../lib/valuationService.mjs";

// GET /api/valuations/:id — vista pubblica di una valutazione (risultato, chat, domande rimaste).
export default handle(async (req, context) => {
  allowMethods(req, ["GET"]);
  const id = ValuationId.safeParse(context.params?.id);
  if (!id.success) throw new HttpError(404, "Valutazione non trovata.");

  return json(await getValuationView(id.data));
});

export const config = { path: "/api/valuations/:id" };
