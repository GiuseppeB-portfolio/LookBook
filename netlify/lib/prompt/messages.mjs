// Costruzione dei messaggi inviati a Claude.

/** Testo dello user message della valutazione: i dati del capo nei tag XML + la data di oggi. */
export function buildValuationText({ category, brand, condition }, now = new Date()) {
  const today = new Intl.DateTimeFormat("it-IT", {
    timeZone: "Europe/Rome",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(now);

  return [
    "Valuta questo capo per la vendita su LookBook.",
    "",
    `<categoria>${category}</categoria>`,
    `<brand>${brand}</brand>`,
    `<stato>${condition}</stato>`,
    `<data_valutazione>${today}</data_valutazione>`,
  ].join("\n");
}

/** Primo messaggio: prima l'immagine, poi il testo (ordine consigliato da Anthropic). */
export function valuationUserMessage(text, image) {
  return {
    role: "user",
    content: [
      { type: "image", source: { type: "base64", media_type: image.mediaType, data: image.base64 } },
      { type: "text", text },
    ],
  };
}

/**
 * Cronologia completa per una domanda successiva: valutazione iniziale,
 * turni già completati e nuova domanda. Solo i turni riusciti entrano nel contesto.
 */
export function followUpMessages(record, image, question) {
  const messages = [
    valuationUserMessage(record.valuation.user_text, image),
    { role: "assistant", content: record.valuation.raw_output },
  ];
  for (const turn of record.followups) {
    if (turn.status !== "ok") continue;
    messages.push({ role: "user", content: turn.question }, { role: "assistant", content: turn.answer });
  }
  messages.push({ role: "user", content: question });
  return messages;
}
