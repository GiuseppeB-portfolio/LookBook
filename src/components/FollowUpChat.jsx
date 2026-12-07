import { useEffect, useRef, useState } from "react";
import { FOLLOWUP_MAX_LENGTH } from "../../shared/options.js";

const SUGGESTIONS = [
  "E se lo metto a un prezzo più alto?",
  "Scrivimi la descrizione per l'annuncio",
  "Come posso fotografarlo meglio?",
];

export default function FollowUpChat({ messages, onSend, loading, error, followupsLeft }) {
  const [text, setText] = useState("");
  const endRef = useRef(null);
  const exhausted = followupsLeft <= 0;

  useEffect(() => {
    if (messages.length) endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages.length, loading]);

  const send = async (value) => {
    const message = value.trim();
    if (!message || loading || exhausted) return;
    setText("");
    const ok = await onSend(message);
    if (!ok) setText(message); // in caso di errore il testo torna nel campo
  };

  return (
    <section className="card chat">
      <h2>Hai altre domande su questo capo?</h2>
      <p className="chat__intro">Chiedi come cambia la vendita con un altro prezzo, fatti scrivere l'annuncio o chiedi consigli sulle foto.</p>

      {messages.length > 0 && (
        <ol className="chat__messages" aria-live="polite">
          {messages.map((m, i) => (
            <li key={i} className={`bubble bubble--${m.role}`}>
              <span className="visually-hidden">{m.role === "user" ? "Tu:" : "LookBook AI:"}</span>
              {m.content}
            </li>
          ))}
          {loading && <li className="bubble bubble--assistant bubble--typing">Sto scrivendo…</li>}
          <li ref={endRef} aria-hidden="true" className="chat__anchor" />
        </ol>
      )}

      {messages.length === 0 && !exhausted && (
        <div className="chips">
          {SUGGESTIONS.map((s) => (
            <button key={s} type="button" className="chip" onClick={() => send(s)} disabled={loading}>
              {s}
            </button>
          ))}
        </div>
      )}

      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}

      {exhausted ? (
        <p className="meta">Hai usato tutte le domande disponibili per questa valutazione.</p>
      ) : (
        <form
          className="chat__form"
          onSubmit={(e) => {
            e.preventDefault();
            send(text);
          }}
        >
          <label htmlFor="followup" className="visually-hidden">
            Scrivi una domanda
          </label>
          <textarea
            id="followup"
            rows={2}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send(text);
              }
            }}
            placeholder="Scrivi una domanda…"
            maxLength={FOLLOWUP_MAX_LENGTH}
            disabled={loading}
          />
          <button type="submit" className="btn-primary" disabled={loading || !text.trim()}>
            Invia
          </button>
        </form>
      )}
      {!exhausted && messages.length > 0 && (
        <p className="meta">Domande rimaste: {followupsLeft}</p>
      )}
    </section>
  );
}
