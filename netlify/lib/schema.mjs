// JSON Schema usato con gli structured outputs di Claude (output_config.format):
// la risposta del modello è vincolata a questa forma, quindi non serve
// "ripulire" il testo da markdown o frasi introduttive.
//
// L'ordine delle proprietà è voluto: il modello genera prima l'analisi e la
// motivazione e solo dopo i numeri, così il prezzo deriva dal ragionamento.
// Al front end l'ordine delle chiavi è indifferente.

export const PRICING_SCHEMA = {
  type: "object",
  properties: {
    analysis: {
      type: "object",
      description: "Valutazione sintetica di ciascun fattore di prezzo.",
      properties: {
        category: { type: "string" },
        brand: { type: "string" },
        condition: { type: "string" },
        season: { type: "string" },
        rarity: { type: "string" },
        demand: { type: "string" },
      },
      required: ["category", "brand", "condition", "season", "rarity", "demand"],
      additionalProperties: false,
    },
    motivation: {
      type: "string",
      description: "Spiegazione in italiano del perché il prezzo è appropriato.",
    },
    range: {
      type: "object",
      properties: {
        min: { type: "number" },
        max: { type: "number" },
      },
      required: ["min", "max"],
      additionalProperties: false,
    },
    suggested_price: {
      type: "number",
      description: "Prezzo consigliato in euro, compreso tra range.min e range.max.",
    },
    selling_tips: {
      type: "array",
      items: { type: "string" },
      description: "Da 3 a 5 suggerimenti concreti per vendere più velocemente.",
    },
    confidence: {
      type: "string",
      enum: ["alta", "media", "bassa"],
    },
  },
  required: ["analysis", "motivation", "range", "suggested_price", "selling_tips", "confidence"],
  additionalProperties: false,
};
