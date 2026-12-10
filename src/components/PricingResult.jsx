import { useState } from "react";
import { CONDITIONS } from "../../shared/options.js";

const ANALYSIS_LABELS = {
  category: "Categoria",
  brand: "Brand",
  condition: "Stato",
  season: "Stagione",
  rarity: "Rarità",
  demand: "Domanda",
};

const CONFIDENCE_LABELS = {
  alta: "Affidabilità alta",
  media: "Affidabilità media",
  bassa: "Affidabilità bassa",
};

const euro = (n) => new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n);
const conditionLabel = (value) => CONDITIONS.find((c) => c.value === value)?.label ?? value;

export default function PricingResult({ valuation, localPreview, onReset }) {
  const { item, result } = valuation;
  const { suggested_price, range, motivation, selling_tips, analysis, confidence } = result;
  // Prima l'anteprima locale (immediata), poi la foto salvata sul server, altrimenti niente
  const sources = [localPreview, item.image_url].filter(Boolean);
  const [sourceIndex, setSourceIndex] = useState(0);
  const photo = sources[sourceIndex];

  const span = range.max - range.min;
  const position = span > 0 ? ((suggested_price - range.min) / span) * 100 : 50;

  return (
    <section className="card result" aria-labelledby="result-title">
      <div className="result__top">
        {photo && (
          <img
            className="result__photo"
            src={photo}
            alt={`Foto del capo valutato: ${item.category}, ${item.brand}`}
            onError={() => setSourceIndex((i) => i + 1)}
          />
        )}
        <div className="result__summary">
          <p className="item-line">
            {item.category} · {item.brand} · {conditionLabel(item.condition)}
          </p>
          <div className="result__header">
            <h2 id="result-title" className="eyebrow">
              Prezzo consigliato
            </h2>
            {confidence && <span className={`badge badge--${confidence}`}>{CONFIDENCE_LABELS[confidence]}</span>}
          </div>
          <p className="price">{euro(suggested_price)}</p>

          <p className="visually-hidden">
            Range consigliato da {euro(range.min)} a {euro(range.max)}.
          </p>
          <div className="range" aria-hidden="true">
            <div className="range__track">
              <div className="range__marker" style={{ left: `${position}%` }} />
            </div>
            <div className="range__labels">
              <span>{euro(range.min)}</span>
              <span>{euro(range.max)}</span>
            </div>
          </div>
        </div>
      </div>

      <h3>Perché questo prezzo</h3>
      <p className="motivation">{motivation}</p>

      {analysis && (
        <dl className="analysis">
          {Object.entries(ANALYSIS_LABELS).map(([key, label]) =>
            analysis[key] ? (
              <div key={key} className="analysis__item">
                <dt>{label}</dt>
                <dd>{analysis[key]}</dd>
              </div>
            ) : null,
          )}
        </dl>
      )}

      <h3>Consigli per vendere più in fretta</h3>
      <ul className="tips">
        {selling_tips.map((tip) => (
          <li key={tip}>{tip}</li>
        ))}
      </ul>

      <div className="result__footer">
        <button type="button" className="btn-secondary" onClick={onReset}>
          Valuta un altro capo
        </button>
      </div>
    </section>
  );
}
