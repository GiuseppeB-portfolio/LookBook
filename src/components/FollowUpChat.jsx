import { useEffect, useRef, useState } from "react";
import { FOLLOWUP_MAX_LENGTH } from "../../shared/options.js";
import { useFollowUpChat } from "../hooks/useFollowUpChat.js";

const SUGGESTIONS = ["E se lo metto a un prezzo più alto?", "Scrivimi la descrizione per l'annuncio", "Come posso fotografarlo meglio?"];

/** Spiega perché la chat non è disponibile, invece di farla sparire senza motivo. */
export function ChatUnavailable({ valuation }) {
  const message = !valuation.saved
    ? "Questa valutazione non è stata salvata per un problema temporaneo: puoi consultarla qui, ma non fare domande di approfondimento né riaprirla con un link. Per avere la chat, avvia una nuova valutazione."
    : "Hai usato tutte le domande disponibili per questa valutazione.";
  return (
    <section className="card chat">
      <h2>Domande sul capo</h2>
      <p className="notice">{message}</p>
    </section>
  );
}

export default function FollowUpChat({ valuation }) {
  const chat = useFollowUpChat(valuation);
  const [text, setText] = useState("");
  const endRef = useRef(null);
  const inputRef = useRef(null);
  const streaming = chat.status === "streaming";
  const exhausted = chat.followupsLeft <= 0;
  const lastContent = chat.messages.at(-1)?.content;

  useEffect(() => {
    if (chat.messages.length) endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [chat.messages.length, lastContent]);

  const send = async (value) => {
    const question = value.trim();
    if (!question || streaming || exhausted) return;
    setText("");
    const ok = await chat.send(question);
    if (!ok) {
      setText(question); // in caso di errore il testo torna nel campo
      inputRef.current?.focus();
    }
  };

  return (
    <section className="card chat" aria-labelledby="chat-title">
      <h2 id="chat-title">Hai altre domande su questo capo?</h2>
      <p className="chat__intro">Chiedi come cambia la vendita con un altro prezzo, fatti scrivere l'annuncio o chiedi consigli sulle foto.</p>

      {chat.messages.length > 0 && (
        <ol className="chat__messages" aria-busy={streaming}>
          {chat.messages.map((m) => (
            <li key={m.id} className={`bubble bubble--${m.role}${m.streaming && !m.content ? " bubble--typing" : ""}`}>
              <span className="visually-hidden">{m.role === "user" ? "Tu: " : "LookBook AI: "}</span>
              {m.content || (m.streaming ? "Sto scrivendo…" : "")}
            </li>
          ))}
          <li ref={endRef} aria-hidden="true" className="chat__anchor" />
        </ol>
      )}

      {/* Annunci per gli screen reader solo a risposta completata, non a ogni pezzo di testo */}
      <p className="visually-hidden" role="status">
        {chat.announcement}
      </p>

      {chat.messages.length === 0 && !exhausted && (
        <div className="chips">
          {SUGGESTIONS.map((s) => (
            <button key={s} type="button" className="chip" onClick={() => send(s)} disabled={streaming}>
              {s}
            </button>
          ))}
        </div>
      )}

      {chat.error && <p className="alert">{chat.error}</p>}

      {exhausted ? (
        <p className="notice">Hai usato tutte le domande disponibili per questa valutazione.</p>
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
            ref={inputRef}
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
            disabled={streaming}
            aria-describedby="followup-left"
          />
          {streaming ? (
            <button type="button" className="btn-secondary" onClick={chat.stop}>
              Interrompi
            </button>
          ) : (
            <button type="submit" className="btn-primary" disabled={!text.trim()}>
              Invia
            </button>
          )}
        </form>
      )}
      {!exhausted && (
        <p className="meta" id="followup-left">
          Domande rimaste: {chat.followupsLeft}
        </p>
      )}
    </section>
  );
}
