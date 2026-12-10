import { getStore } from "@netlify/blobs";
import { upgradeRecord } from "./records.mjs";

// Accesso a Netlify Blobs. In produzione le credenziali sono iniettate da Netlify;
// in locale funziona con `netlify dev`.
//
// - "conversations": un record JSON per valutazione
// - "item-images":   la foto in base64, separata per tenere leggeri i record

const valuations = () => getStore({ name: "conversations", consistency: "strong" });
const images = () => getStore({ name: "item-images", consistency: "strong" });

/** Errore lanciato quando un aggiornamento condizionale fallisce più volte di seguito. */
export class ConflictError extends Error {}

export async function insertValuation(record) {
  const { modified } = await valuations().setJSON(record.id, record, { onlyIfNew: true });
  if (!modified) throw new ConflictError(`Record già esistente: ${record.id}`);
}

/** Legge il record (aggiornato al formato corrente) insieme al suo etag. */
export async function findValuation(id) {
  const entry = await valuations().getWithMetadata(id, { type: "json" });
  if (!entry) return null;
  return { record: upgradeRecord(entry.data), etag: entry.etag };
}

/**
 * Lettura-modifica-scrittura con controllo di concorrenza ottimistico:
 * la scrittura riesce solo se nessuno ha modificato il record dopo la lettura (etag).
 * In caso di conflitto rilegge e riapplica `mutate`, che può lanciare per rifiutare la modifica.
 * Restituisce il record salvato, oppure null se il record non esiste.
 */
export async function updateValuation(id, mutate, { attempts = 3 } = {}) {
  for (let i = 0; i < attempts; i++) {
    const current = await findValuation(id);
    if (!current) return null;
    const next = await mutate(structuredClone(current.record));
    next.updated_at = new Date().toISOString();
    const { modified } = await valuations().setJSON(id, next, { onlyIfMatch: current.etag });
    if (modified) return next;
  }
  throw new ConflictError(`Aggiornamento concorrente non risolto per ${id}`);
}

export async function saveImage(id, base64, mediaType) {
  await images().set(id, base64, { metadata: { media_type: mediaType } });
}

export async function findImage(id) {
  const entry = await images().getWithMetadata(id, { type: "text" });
  if (!entry) return null;
  return { base64: entry.data, mediaType: entry.metadata?.media_type ?? "image/jpeg" };
}
