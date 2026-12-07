/**
 * Costruisce lo user message per Claude: prima l'immagine, poi il testo
 * (Anthropic consiglia di mettere le immagini prima delle istruzioni).
 */
export function buildUserMessage({ category, brand, condition, imageBase64, mediaType }, now = new Date()) {
  const today = new Intl.DateTimeFormat("it-IT", {
    timeZone: "Europe/Rome",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(now);

  const text = [
    "Valuta questo capo per la vendita su LookBook.",
    "",
    `<categoria>${category}</categoria>`,
    `<brand>${brand}</brand>`,
    `<stato>${condition}</stato>`,
    `<data_valutazione>${today}</data_valutazione>`,
  ].join("\n");

  return {
    role: "user",
    content: [
      { type: "image", source: { type: "base64", media_type: mediaType, data: imageBase64 } },
      { type: "text", text },
    ],
  };
}

/**
 * Versione del messaggio da salvare: l'immagine è sostituita da un riferimento
 * al blob in cui è archiviata, per non duplicare megabyte di base64 nel record.
 */
export function messageForStorage(message, imageKey) {
  return {
    role: message.role,
    content: message.content.map((block) =>
      block.type === "image"
        ? { type: "image", source: { type: "blob_ref", store: "item-images", key: imageKey, media_type: block.source.media_type } }
        : block,
    ),
  };
}

/**
 * Ricostruisce la cronologia da inviare a Claude a partire dai messaggi salvati,
 * rimettendo la foto (in base64) al posto del riferimento al blob.
 */
export function rehydrateMessages(storedMessages, image) {
  return storedMessages.map((message) => {
    if (typeof message.content === "string") return { role: message.role, content: message.content };
    return {
      role: message.role,
      content: message.content.map((block) =>
        block.type === "image" && block.source?.type === "blob_ref"
          ? { type: "image", source: { type: "base64", media_type: image.media_type, data: image.base64 } }
          : block,
      ),
    };
  });
}
