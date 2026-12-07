import {
  CATEGORIES,
  CONDITION_VALUES,
  ALLOWED_MEDIA_TYPES,
  MAX_IMAGE_BYTES,
  BRAND_MAX_LENGTH,
  FOLLOWUP_MAX_LENGTH,
} from "../../shared/options.js";

const BASE64_RE = /^[A-Za-z0-9+/]+={0,2}$/;
const DATA_URL_RE = /^data:(image\/[a-z]+);base64,/i;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Riconosce il formato reale dell'immagine dai primi byte (magic numbers). */
export function detectMediaType(buffer) {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return "image/png";
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

/** Rimuove caratteri di controllo e parentesi angolari, compatta gli spazi. */
export function sanitizeText(value) {
  return String(value)
    .replace(/[\u0000-\u001f\u007f<>]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Valida il body della richiesta POST.
 * Restituisce { ok: true, data } oppure { ok: false, errors }.
 */
export function validateInput(body) {
  const errors = [];

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, errors: ["Il body deve essere un oggetto JSON."] };
  }

  const category = typeof body.category === "string" ? body.category.trim() : "";
  if (!CATEGORIES.includes(category)) {
    errors.push("Categoria mancante o non valida.");
  }

  const brand = typeof body.brand === "string" ? sanitizeText(body.brand) : "";
  if (!brand) {
    errors.push("Il brand è obbligatorio (scrivi \"Senza marca\" se non c'è).");
  } else if (brand.length > BRAND_MAX_LENGTH) {
    errors.push(`Il brand non può superare ${BRAND_MAX_LENGTH} caratteri.`);
  }

  const condition = typeof body.condition === "string" ? body.condition.trim().toLowerCase() : "";
  if (!CONDITION_VALUES.includes(condition)) {
    errors.push("Stato non valido: usa nuovo, buono o usato.");
  }

  let imageBase64 = typeof body.image === "string" ? body.image.trim() : "";
  let mediaType = null;

  if (!imageBase64) {
    errors.push("La foto del capo è obbligatoria.");
  } else {
    const prefix = imageBase64.match(DATA_URL_RE);
    if (prefix) imageBase64 = imageBase64.slice(prefix[0].length);

    if (!BASE64_RE.test(imageBase64)) {
      errors.push("L'immagine non è in un formato base64 valido.");
    } else {
      const buffer = Buffer.from(imageBase64, "base64");
      if (buffer.length > MAX_IMAGE_BYTES) {
        errors.push("L'immagine è troppo pesante (massimo 4 MB).");
      }
      mediaType = detectMediaType(buffer);
      if (!mediaType || !ALLOWED_MEDIA_TYPES.includes(mediaType)) {
        errors.push("Formato immagine non supportato: usa JPEG, PNG o WebP.");
      }
    }
  }

  if (errors.length) return { ok: false, errors };
  return { ok: true, data: { category, brand, condition, imageBase64, mediaType } };
}

/** Valida una domanda successiva: { conversation_id, message }. */
export function validateFollowUp(body) {
  const errors = [];
  if (!isValidConversationId(body?.conversation_id)) {
    errors.push("conversation_id mancante o non valido.");
  }
  // Teniamo gli a capo, togliamo gli altri caratteri di controllo
  const message =
    typeof body?.message === "string"
      ? body.message.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ").replace(/\n{3,}/g, "\n\n").trim()
      : "";
  if (!message) {
    errors.push("Il messaggio è vuoto.");
  } else if (message.length > FOLLOWUP_MAX_LENGTH) {
    errors.push(`Il messaggio non può superare ${FOLLOWUP_MAX_LENGTH} caratteri.`);
  }
  if (errors.length) return { ok: false, errors };
  return { ok: true, data: { conversationId: body.conversation_id, message } };
}

export function isValidConversationId(id) {
  return typeof id === "string" && UUID_RE.test(id);
}

/**
 * Controlla e normalizza il JSON prodotto dal modello.
 * Lo schema di structured output garantisce la forma; qui verifichiamo la coerenza
 * dei numeri (min <= prezzo <= max, valori positivi) e la qualità minima dei campi.
 */
export function normalizeResult(raw) {
  const warnings = [];
  if (!raw || typeof raw !== "object") throw new Error("Risposta del modello non è un oggetto.");

  const num = (v, name) => {
    const n = Number(v);
    if (!Number.isFinite(n)) throw new Error(`Campo numerico non valido: ${name}`);
    return n;
  };

  let suggested = Math.round(num(raw.suggested_price, "suggested_price"));
  let min = Math.round(num(raw.range?.min, "range.min"));
  let max = Math.round(num(raw.range?.max, "range.max"));

  if (min > max) {
    [min, max] = [max, min];
    warnings.push("range_invertito");
  }
  if (min < 1) {
    min = 1;
    warnings.push("min_corretto");
  }
  if (max < min) max = min;
  if (suggested < min || suggested > max) {
    suggested = Math.min(Math.max(suggested, min), max);
    warnings.push("prezzo_fuori_range_corretto");
  }

  const motivation = typeof raw.motivation === "string" ? raw.motivation.trim() : "";
  if (!motivation) throw new Error("Motivazione mancante.");

  const tips = Array.isArray(raw.selling_tips)
    ? raw.selling_tips.filter((t) => typeof t === "string" && t.trim()).map((t) => t.trim())
    : [];
  if (tips.length === 0) throw new Error("Suggerimenti di vendita mancanti.");

  const analysis = {};
  for (const key of ["category", "brand", "condition", "season", "rarity", "demand"]) {
    analysis[key] = typeof raw.analysis?.[key] === "string" ? raw.analysis[key].trim() : "";
  }

  const confidence = ["alta", "media", "bassa"].includes(raw.confidence) ? raw.confidence : "media";

  return {
    result: {
      suggested_price: suggested,
      range: { min, max },
      motivation,
      selling_tips: tips.slice(0, 5),
      analysis,
      confidence,
    },
    warnings,
  };
}
