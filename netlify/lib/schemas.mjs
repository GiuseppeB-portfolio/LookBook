import * as z from "zod/v4";
import {
  CATEGORIES,
  CONDITION_VALUES,
  ALLOWED_MEDIA_TYPES,
  MAX_IMAGE_BYTES,
  BRAND_MAX_LENGTH,
  FOLLOWUP_MAX_LENGTH,
  FIELD_MESSAGES,
} from "../../shared/options.js";

// Unica fonte di verità per la forma dei dati: gli schemi Zod validano le richieste,
// e lo schema della risposta di Claude genera anche il JSON Schema degli structured outputs
// (tramite zodOutputFormat dell'SDK), quindi formato e controlli non possono divergere.

const BASE64_RE = /^[A-Za-z0-9+/]+={0,2}$/;
const DATA_URL_RE = /^data:image\/[a-z]+;base64,/i;

/** Riconosce il formato reale dell'immagine dai primi byte (magic numbers). */
export function detectMediaType(buffer) {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "image/jpeg";
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return "image/png";
  }
  if (buffer.length >= 12 && buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP") {
    return "image/webp";
  }
  return null;
}

/** Rimuove caratteri di controllo e parentesi angolari (che chiuderebbero i tag XML del prompt). */
export function sanitizeText(value) {
  return String(value).replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim();
}

const imageField = z
  .string({ error: FIELD_MESSAGES.image })
  .transform((value, ctx) => {
    const base64 = value.trim().replace(DATA_URL_RE, "");
    if (!base64) {
      ctx.addIssue({ code: "custom", message: FIELD_MESSAGES.image });
      return z.NEVER;
    }
    if (!BASE64_RE.test(base64)) {
      ctx.addIssue({ code: "custom", message: "La foto non è in un formato valido." });
      return z.NEVER;
    }
    const buffer = Buffer.from(base64, "base64");
    if (buffer.length > MAX_IMAGE_BYTES) {
      ctx.addIssue({ code: "custom", message: "La foto è troppo pesante (massimo 4 MB)." });
      return z.NEVER;
    }
    const mediaType = detectMediaType(buffer);
    if (!mediaType || !ALLOWED_MEDIA_TYPES.includes(mediaType)) {
      ctx.addIssue({ code: "custom", message: "Formato non supportato: usa JPEG, PNG o WebP." });
      return z.NEVER;
    }
    return { base64, mediaType };
  });

export const CreateValuationInput = z.object({
  category: z.enum(CATEGORIES, { error: FIELD_MESSAGES.category }),
  brand: z
    .string({ error: FIELD_MESSAGES.brand })
    .transform(sanitizeText)
    .pipe(
      z
        .string()
        .min(1, FIELD_MESSAGES.brand)
        .max(BRAND_MAX_LENGTH, `Il brand non può superare ${BRAND_MAX_LENGTH} caratteri.`),
    ),
  condition: z.enum(CONDITION_VALUES, { error: FIELD_MESSAGES.condition }),
  image: imageField,
});

export const FollowUpInput = z.object({
  message: z
    .string({ error: "Scrivi una domanda." })
    // Teniamo gli a capo, togliamo gli altri caratteri di controllo
    .transform((v) => v.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ").replace(/\n{3,}/g, "\n\n").trim())
    .pipe(
      z
        .string()
        .min(1, "Scrivi una domanda.")
        .max(FOLLOWUP_MAX_LENGTH, `La domanda non può superare ${FOLLOWUP_MAX_LENGTH} caratteri.`),
    ),
});

export const ValuationId = z.uuid();

/** Trasforma un errore Zod in { campo: primo messaggio }. */
export function fieldErrors(zodError) {
  const flat = z.flattenError(zodError);
  return Object.fromEntries(Object.entries(flat.fieldErrors).map(([field, messages]) => [field, messages[0]]));
}

// ---- Risposta di Claude alla valutazione ----
// L'ordine delle proprietà è voluto: prima analisi e motivazione, poi i numeri,
// così il prezzo deriva dal ragionamento.

const shortText = (description) => z.string().min(1).describe(description);

export const PricingOutput = z
  .object({
    analysis: z
      .object({
        category: shortText("Valutazione sintetica della categoria"),
        brand: shortText("Valutazione sintetica del brand"),
        condition: shortText("Valutazione sintetica dello stato"),
        season: shortText("Valutazione sintetica della stagionalità"),
        rarity: shortText("Valutazione sintetica di rarità o ricercatezza"),
        demand: shortText("Valutazione sintetica della domanda potenziale"),
      })
      .describe("Valutazione sintetica di ciascun fattore di prezzo."),
    motivation: z.string().min(1).describe("Spiegazione in italiano del perché il prezzo è appropriato."),
    range: z.object({
      min: z.number().int().min(1).describe("Prezzo minimo realistico in euro"),
      max: z.number().int().min(1).describe("Prezzo massimo realistico in euro"),
    }),
    suggested_price: z.number().int().min(1).describe("Prezzo consigliato in euro, compreso tra range.min e range.max."),
    selling_tips: z.array(z.string().min(1)).min(3).max(5).describe("Da 3 a 5 suggerimenti concreti per vendere più velocemente."),
    confidence: z.enum(["alta", "media", "bassa"]),
  })
  .refine((v) => v.range.min <= v.suggested_price && v.suggested_price <= v.range.max, {
    message: "suggested_price deve essere compreso tra range.min e range.max",
    path: ["suggested_price"],
  });
