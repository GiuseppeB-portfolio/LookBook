const ENDPOINT = "/api/valuta";
const CLIENT_TIMEOUT_MS = 30000;

async function readJson(response) {
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    // Netlify restituisce HTML o testo in caso di timeout della funzione o payload troppo grande
    if (response.status === 502 || response.status === 504) {
      return { error: "Il server ha impiegato troppo tempo a rispondere. Riprova." };
    }
    if (response.status === 413) {
      return { error: "La foto è troppo pesante." };
    }
    return { error: `Risposta inattesa dal server (HTTP ${response.status}).` };
  }
}

async function post(payload) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);

  try {
    const response = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const data = await readJson(response);

    if (!response.ok) {
      const details = Array.isArray(data.details) ? ` ${data.details.join(" ")}` : "";
      throw new Error((data.error || "Richiesta non riuscita.") + details);
    }
    return data;
  } catch (err) {
    if (err.name === "AbortError") throw new Error("La richiesta è scaduta. Controlla la connessione e riprova.");
    if (err instanceof TypeError) throw new Error("Impossibile contattare il server.");
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/** Invia i dati del capo e restituisce la valutazione generata da Claude. */
export function requestValuation({ category, brand, condition, image }) {
  return post({ category, brand, condition, image });
}

/** Invia una domanda successiva sulla stessa valutazione. */
export function sendFollowUp(conversationId, message) {
  return post({ conversation_id: conversationId, message });
}

/** Recupera una valutazione salvata tramite il suo id. */
export async function fetchConversation(id) {
  const response = await fetch(`${ENDPOINT}?id=${encodeURIComponent(id)}`);
  const data = await readJson(response);
  if (!response.ok) throw new Error(data.error || "Conversazione non trovata.");
  return data;
}
