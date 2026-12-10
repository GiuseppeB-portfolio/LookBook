import { handle, json, readJson, allowMethods, HttpError } from "../lib/http.mjs";
import { CreateValuationInput, fieldErrors } from "../lib/schemas.mjs";
import { createValuation } from "../lib/valuationService.mjs";
import { hasApiKey } from "../lib/config.mjs";

// POST /api/valuations — crea una nuova valutazione da foto, categoria, brand e stato.
export default handle(async (req) => {
  allowMethods(req, ["POST"]);
  if (!hasApiKey()) throw new HttpError(500, "Servizio AI non configurato sul server.");

  const parsed = CreateValuationInput.safeParse(await readJson(req));
  if (!parsed.success) {
    throw new HttpError(400, "Controlla i campi evidenziati.", { fields: fieldErrors(parsed.error) });
  }

  const view = await createValuation(parsed.data);
  return json(view, 201);
});

export const config = { path: "/api/valuations" };
