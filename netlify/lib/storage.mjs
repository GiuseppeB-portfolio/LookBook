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

export async function saveImage(id, base64, mediaType) {
  await images().set(id, base64, { metadata: { media_type: mediaType } });
}

export async function getImage(id) {
  const entry = await images().getWithMetadata(id, { type: "text" });
  if (!entry) return null;
  return { base64: entry.data, media_type: entry.metadata?.media_type ?? null };
}
