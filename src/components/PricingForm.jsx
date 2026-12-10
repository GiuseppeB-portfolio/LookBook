import { useEffect, useRef, useState } from "react";
import { CATEGORIES, CONDITIONS, BRAND_MAX_LENGTH, FIELD_MESSAGES } from "../../shared/options.js";
import { prepareImage } from "../lib/image.js";
import ImageUpload from "./ImageUpload.jsx";

const FIELDS = ["image", "category", "brand", "condition"];

function validate({ image, category, brand, condition }) {
  const errors = {};
  if (!image) errors.image = FIELD_MESSAGES.image;
  if (!category) errors.category = FIELD_MESSAGES.category;
  if (!brand.trim()) errors.brand = FIELD_MESSAGES.brand;
  if (!condition) errors.condition = FIELD_MESSAGES.condition;
  return errors;
}

/** Proprietà ARIA che collegano un campo al suo messaggio d'errore. */
const errorProps = (field, error) =>
  error ? { "aria-invalid": true, "aria-describedby": `${field}-error` } : { "aria-invalid": undefined };

function FieldError({ field, message }) {
  if (!message) return null;
  return (
    <p className="field-error" id={`${field}-error`}>
      {message}
    </p>
  );
}

/**
 * Form di inserimento. Gestisce i propri campi; il pulsante "Valuta" è sempre attivo
 * e, se manca qualcosa, mostra l'errore sotto il campo e sposta lì il focus.
 */
export default function PricingForm({ onSubmit, busy, serverErrors, onFieldChange, submitError }) {
  const [values, setValues] = useState({ category: "", brand: "", condition: "" });
  const [image, setImage] = useState(null);
  const [preparing, setPreparing] = useState(false);
  const [clientErrors, setClientErrors] = useState({});
  const refs = { image: useRef(null), category: useRef(null), brand: useRef(null), condition: useRef(null) };

  const errors = { ...serverErrors, ...clientErrors };
  const hasErrors = FIELDS.some((f) => errors[f]);

  // Dopo un errore del server, porta il focus sul primo campo segnalato
  useEffect(() => {
    const first = FIELDS.find((f) => serverErrors[f]);
    if (first) refs[first].current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverErrors]);

  const clearError = (field) => {
    setClientErrors(({ [field]: _removed, ...rest }) => rest);
    onFieldChange(field);
  };

  const change = (field, value) => {
    setValues((v) => ({ ...v, [field]: value }));
    clearError(field);
  };

  // Libera la memoria della vecchia anteprima quando la foto cambia. Non lo facciamo allo
  // smontaggio del form: l'anteprima serve ancora alla schermata del risultato.
  const replaceImage = (next) => {
    setImage((prev) => {
      if (prev?.previewUrl && prev.previewUrl !== next?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
      return next;
    });
  };

  const selectImage = async (file) => {
    clearError("image");
    setPreparing(true);
    try {
      replaceImage(await prepareImage(file));
    } catch (err) {
      replaceImage(null);
      setClientErrors((e) => ({ ...e, image: err.message }));
    } finally {
      setPreparing(false);
    }
  };

  const submit = (e) => {
    e.preventDefault();
    const found = validate({ ...values, image });
    setClientErrors(found);
    const first = FIELDS.find((f) => found[f]);
    if (first) {
      refs[first].current?.focus();
      return;
    }
    onSubmit({ ...values, brand: values.brand.trim(), image });
  };

  return (
    <form className="card form" onSubmit={submit} noValidate aria-busy={busy}>
      <p className="form__hint">Tutti i campi sono obbligatori.</p>

      <ImageUpload
        ref={refs.image}
        image={image}
        onSelect={selectImage}
        onRemove={() => replaceImage(null)}
        disabled={busy}
        preparing={preparing}
        error={errors.image}
      />

      <div className="field">
        <label htmlFor="category" className="field__label">
          Categoria
        </label>
        <select
          id="category"
          ref={refs.category}
          value={values.category}
          onChange={(e) => change("category", e.target.value)}
          disabled={busy}
          {...errorProps("category", errors.category)}
        >
          <option value="">Seleziona una categoria</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <FieldError field="category" message={errors.category} />
      </div>

      <div className="field">
        <label htmlFor="brand" className="field__label">
          Brand
        </label>
        <input
          id="brand"
          ref={refs.brand}
          type="text"
          value={values.brand}
          onChange={(e) => change("brand", e.target.value)}
          placeholder={`Es. Levi's, Zara, Patagonia oppure "Senza marca"`}
          maxLength={BRAND_MAX_LENGTH}
          disabled={busy}
          autoComplete="off"
          {...errorProps("brand", errors.brand)}
        />
        <FieldError field="brand" message={errors.brand} />
      </div>

      <fieldset className="field" aria-describedby={errors.condition ? "condition-error" : undefined}>
        <legend className="field__label">Stato</legend>
        <div className="conditions">
          {CONDITIONS.map((c, i) => (
            <label key={c.value} className={`condition${values.condition === c.value ? " condition--selected" : ""}`}>
              <input
                ref={i === 0 ? refs.condition : undefined}
                type="radio"
                name="condition"
                value={c.value}
                checked={values.condition === c.value}
                onChange={(e) => change("condition", e.target.value)}
                disabled={busy}
                aria-invalid={errors.condition ? true : undefined}
              />
              <span className="condition__label">{c.label}</span>
              <span className="condition__desc">{c.description}</span>
            </label>
          ))}
        </div>
        <FieldError field="condition" message={errors.condition} />
      </fieldset>

      {hasErrors && (
        <p className="alert" role="alert">
          Controlla i campi evidenziati.
        </p>
      )}
      {submitError && !hasErrors && (
        <p className="alert" role="alert">
          {submitError}
        </p>
      )}

      {!busy && (
        <button type="submit" className="btn-primary" disabled={preparing}>
          Valuta
        </button>
      )}
    </form>
  );
}
