import { useEffect, useState } from "react";

const STEPS = [
  { phase: "sending", label: "Invio della foto" },
  { phase: "analyzing", label: "Analisi del capo con l'AI" },
  { phase: "done", label: "Calcolo di prezzo e consigli" },
];

/**
 * Avanzamento reale della valutazione: il passaggio da "invio" ad "analisi" avviene
 * quando l'upload è davvero terminato. L'ultimo passo si completa con la risposta.
 */
export default function ValuationProgress({ phase, startedAt, onCancel }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const current = STEPS.findIndex((s) => s.phase === phase);
  const seconds = startedAt ? Math.max(0, Math.round((now - startedAt) / 1000)) : 0;

  return (
    <section className="card progress" aria-labelledby="progress-title">
      <div className="progress__header">
        <h2 id="progress-title">Valutazione in corso</h2>
        <span className="meta" aria-hidden="true">
          {seconds} s
        </span>
      </div>

      <ol className="steps">
        {STEPS.map((step, i) => {
          const status = i < current ? "done" : i === current ? "current" : "todo";
          return (
            <li key={step.phase} className={`step step--${status}`} aria-current={status === "current" ? "step" : undefined}>
              <span className="step__dot" aria-hidden="true" />
              {step.label}
              {status === "current" && <span className="visually-hidden"> (in corso)</span>}
              {status === "done" && <span className="visually-hidden"> (completato)</span>}
            </li>
          );
        })}
      </ol>

      <p className="visually-hidden" role="status">
        {STEPS[current]?.label}
      </p>
      <p className="meta">Di solito servono pochi secondi.</p>

      <button type="button" className="btn-secondary" onClick={onCancel}>
        Annulla
      </button>
    </section>
  );
}
