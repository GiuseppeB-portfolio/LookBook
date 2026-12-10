import { handle, allowMethods, HttpError } from "../lib/http.mjs";
import { ValuationId } from "../lib/schemas.mjs";
import { getValuationImage } from "../lib/valuationService.mjs";

// GET /api/valuations/:id/image — la foto del capo, servita come immagine e non dentro il JSON.
export default handle(async (req, context) => {
  allowMethods(req, ["GET"]);
  const id = ValuationId.safeParse(context.params?.id);
  if (!id.success) throw new HttpError(404, "Immagine non trovata.");

  const image = await getValuationImage(id.data);
  if (!image) throw new HttpError(404, "Immagine non trovata.");

  return new Response(Buffer.from(image.base64, "base64"), {
    headers: {
      "Content-Type": image.mediaType,
      // La foto non cambia mai: il browser può tenerla in cache, ma non i proxy condivisi
      "Cache-Control": "private, max-age=86400, immutable",
    },
  });
});

export const config = { path: "/api/valuations/:id/image" };
