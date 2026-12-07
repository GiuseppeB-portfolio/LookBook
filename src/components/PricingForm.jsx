import { CATEGORIES, CONDITIONS, BRAND_MAX_LENGTH } from "../../shared/options.js";
import ImageUpload from "./ImageUpload.jsx";

export default function PricingForm({
  values,
  onChange,
  image,
  imageError,
  onImageSelect,
  onImageRemove,
  onSubmit,
  loading,
}) {
  const canSubmit = image && values.category && values.brand.trim() && values.condition && !loading;

  return (
    <form
      className="card form"
      onSubmit={(e) => {
        e.preventDefault();
        if (canSubmit) onSubmit();
      }}
      noValidate
    >
      <ImageUpload
        image={image}
        onSelect={onImageSelect}
        onRemove={onImageRemove}
        disabled={loading}
        error={imageError}
      />

      <div className="field">
        <label htmlFor="category">Categoria</label>
        <select
          id="category"
          value={values.category}
          onChange={(e) => onChange("category", e.target.value)}
          disabled={loading}
          required
        >
          <option value="">Seleziona una categoria</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      <div className="field">
        <label htmlFor="brand">Brand</label>
        <input
          id="brand"
          type="text"
          value={values.brand}
          onChange={(e) => onChange("brand", e.target.value)}
          placeholder={`Es. Levi's, Zara, Patagonia oppure "Senza marca"`}
          maxLength={BRAND_MAX_LENGTH}
          disabled={loading}
          autoComplete="off"
          required
        />
      </div>

      <fieldset className="field">
        <legend>Stato</legend>
        <div className="conditions">
          {CONDITIONS.map((c) => (
            <label key={c.value} className={`condition${values.condition === c.value ? " condition--selected" : ""}`}>
              <input
                type="radio"
                name="condition"
                value={c.value}
                checked={values.condition === c.value}
                onChange={(e) => onChange("condition", e.target.value)}
                disabled={loading}
              />
              <span className="condition__label">{c.label}</span>
              <span className="condition__desc">{c.description}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <button type="submit" className="btn-primary" disabled={!canSubmit}>
        {loading ? "Valutazione in corso…" : "Valuta"}
      </button>
    </form>
  );
}
