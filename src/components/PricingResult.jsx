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

export default function PricingResult({ result, onReset }) {
  const { suggested_price, range, motivation, selling_tips, analysis, confidence, conversation_id } = result;
  const span = range.max - range.min;
  const position = span > 0 ? ((suggested_price - range.min) / span) * 100 : 50;

  return (
    <section className="card result" aria-live="polite">
      <div className="result__header">
        <p className="eyebrow">Prezzo consigliato</p>
        {confidence && <span className={`badge badge--${confidence}`}>{CONFIDENCE_LABELS[confidence]}</span>}
      </div>

      <p className="price">{euro(suggested_price)}</p>

      <div className="range" aria-label={`Range consigliato da ${euro(range.min)} a ${euro(range.max)}`}>
        <div className="range__track">
          <div className="range__marker" style={{ left: `${position}%` }} />
        </div>
        <div className="range__labels">
          <span>{euro(range.min)}</span>
          <span>{euro(range.max)}</span>
        </div>
      </div>

      <h2>Perché questo prezzo</h2>
      <p className="motivation">{motivation}</p>

      {analysis && Object.values(analysis).some(Boolean) && (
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

      <h2>Consigli per vendere più in fretta</h2>
      <ul className="tips">
        {selling_tips.map((tip, i) => (
          <li key={i}>{tip}</li>
        ))}
      </ul>

      <div className="result__footer">
        {conversation_id && <p className="meta">ID valutazione: {conversation_id}</p>}
        <button type="button" className="btn-secondary" onClick={onReset}>
          Valuta un altro capo
        </button>
      </div>
    </section>
  );
}
