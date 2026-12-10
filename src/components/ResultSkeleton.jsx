/** Segnaposto con la forma del risultato, mostrato durante l'attesa. Solo visivo. */
export default function ResultSkeleton() {
  return (
    <div className="card skeleton" aria-hidden="true">
      <div className="skeleton__row">
        <div className="sk sk--thumb" />
        <div className="skeleton__col">
          <div className="sk sk--eyebrow" />
          <div className="sk sk--price" />
          <div className="sk sk--bar" />
        </div>
      </div>
      <div className="sk sk--line" />
      <div className="sk sk--line" />
      <div className="sk sk--line sk--short" />
    </div>
  );
}
