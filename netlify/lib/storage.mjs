import { getStore } from "@netlify/blobs";

// Netlify Blobs: key/value store gestito da Netlify, nessun database esterno da configurare.
// In produzione le credenziali sono iniettate automaticamente nelle Functions;
// in locale funziona con `netlify dev`.
//
// - "conversations": un record JSON per valutazione (input, messaggi, risposta, usage, errori)
// - "item-images":   la foto in base64, separata per tenere leggeri i record

const conversations = () => getStore({ name: "conversations", consistency: "strong" });
const images = () => getStore({ name: "item-images", consistency: "strong" });

export async function saveConversation(record) {
  await conversations().setJSON(record.id, record, {
    metadata: { created_at: record.created_at, status: record.status },
  });
}

export async function getConversation(id) {
  return conversations().get(id, { type: "json" });
}

/** Legge il record insieme al suo etag, per poterlo aggiornare in modo sicuro. */
export async function getConversationWithEtag(id) {
  const entry = await conversations().getWithMetadata(id, { type: "json" });
  if (!entry) return null;
  return { record: entry.data, etag: entry.etag };
}

/**
 * Aggiorna il record solo se nessun altro l'ha modificato nel frattempo
 * (due messaggi inviati in parallelo non si sovrascrivono a vicenda).
 * Restituisce false in caso di conflitto.
 */
export async function updateConversation(record, etag) {
  const { modified } = await conversations().setJSON(record.id, record, {
    onlyIfMatch: etag,
    metadata: { created_at: record.created_at, status: record.status },
  });
  return modified;
}

export async function saveImage(id, base64, mediaType) {
  await images().set(id, base64, { metadata: { media_type: mediaType } });
}

export async function getImage(id) {
  const entry = await images().getWithMetadata(id, { type: "text" });
  if (!entry) return null;
  return { base64: entry.data, media_type: entry.metadata?.media_type ?? null };
}
