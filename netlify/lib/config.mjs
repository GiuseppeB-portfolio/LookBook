// Configurazione del back end letta dalle variabili d'ambiente.

// Haiku è il default per costo e velocità. Il limite delle funzioni sincrone di
// Netlify è di 60 secondi, quindi anche Sonnet è utilizzabile: basta impostare
// ANTHROPIC_MODEL=claude-sonnet-5-5.
export const MODEL = process.env.ANTHROPIC_MODEL || "claude-haiku-5-5";

// Timeout della singola chiamata a Claude. Resta ben sotto il limite della funzione
// per poter registrare l'errore e rispondere all'utente prima che Netlify la interrompa.
export const LLM_TIMEOUT_MS = Number(process.env.LLM_TIMEOUT_MS) || 25_000;

export const VALUATION_MAX_TOKENS = 1024;
export const FOLLOWUP_MAX_TOKENS = 700;

// Un turno "pending" più vecchio di così è considerato abbandonato (funzione
// interrotta o crash) e non blocca più la conversazione.
export const PENDING_TURN_TTL_MS = 75_000;

export function hasApiKey() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}
