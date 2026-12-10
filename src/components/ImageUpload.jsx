import { forwardRef, useRef, useState } from "react";

/**
 * Selezione della foto. Il controllo raggiungibile da tastiera è un vero <button>
 * (con focus visibile) che apre il selettore di file; il drag & drop è un'aggiunta.
 */
const ImageUpload = forwardRef(function ImageUpload({ image, onSelect, onRemove, disabled, error, preparing }, buttonRef) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const errorId = "image-error";
  const hintId = "image-hint";

  const openPicker = () => inputRef.current?.click();
  const pick = (files) => {
    const file = files?.[0];
    if (file) onSelect(file);
  };

  return (
    <div className="field">
      <span className="field__label" id="image-label">
        Foto del capo
      </span>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="visually-hidden"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          pick(e.target.files);
          e.target.value = "";
        }}
        disabled={disabled}
      />

      {image ? (
        <div className="upload-preview">
          <img src={image.previewUrl} alt="Anteprima della foto caricata" />
          <div className="upload-preview__actions">
            <button ref={buttonRef} type="button" className="btn-secondary" onClick={openPicker} disabled={disabled}>
              Cambia foto
            </button>
            <button type="button" className="btn-link" onClick={onRemove} disabled={disabled}>
              Rimuovi
            </button>
          </div>
        </div>
      ) : (
        <div
          className={`dropzone${dragging ? " dropzone--active" : ""}${error ? " dropzone--error" : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            if (!disabled) pick(e.dataTransfer.files);
          }}
        >
          <button
            ref={buttonRef}
            type="button"
            className="btn-secondary"
            onClick={openPicker}
            disabled={disabled || preparing}
            aria-labelledby="image-label image-button-text"
            aria-describedby={[hintId, error ? errorId : null].filter(Boolean).join(" ")}
          >
            <span id="image-button-text">{preparing ? "Preparazione della foto…" : "Scegli una foto"}</span>
          </button>
          <span className="dropzone__hint" id={hintId}>
            Oppure trascinala qui · JPEG, PNG o WebP
          </span>
        </div>
      )}

      {error && (
        <p className="field-error" id={errorId}>
          {error}
        </p>
      )}
    </div>
  );
});

export default ImageUpload;
