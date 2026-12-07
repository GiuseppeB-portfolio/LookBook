import { useRef, useState } from "react";

export default function ImageUpload({ image, onSelect, onRemove, disabled, error }) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);

  const handleFiles = (files) => {
    const file = files?.[0];
    if (file) onSelect(file);
  };

  if (image) {
    return (
      <div className="upload-preview">
        <img src={image.previewUrl} alt="Anteprima del capo caricato" />
        <button type="button" className="btn-link" onClick={onRemove} disabled={disabled}>
          Cambia foto
        </button>
      </div>
    );
  }

  return (
    <div>
      <label
        className={`dropzone${dragging ? " dropzone--active" : ""}${error ? " dropzone--error" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (!disabled) handleFiles(e.dataTransfer.files);
        }}
      >
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = "";
          }}
          disabled={disabled}
          className="visually-hidden"
        />
        <span className="dropzone__title">Carica la foto del capo</span>
        <span className="dropzone__hint">Trascinala qui o clicca per sceglierla · JPEG, PNG o WebP</span>
      </label>
      {error && <p className="field-error">{error}</p>}
    </div>
  );
}
