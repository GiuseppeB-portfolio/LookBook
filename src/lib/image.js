import { ALLOWED_MEDIA_TYPES } from "../../shared/options.js";

// Claude lavora al meglio con immagini fino a ~1568 px sul lato lungo:
// oltre, l'API le ridimensiona comunque e si pagano solo latenza e banda.
const MAX_SIDE = 1568;
const JPEG_QUALITY = 0.85;
const MAX_INPUT_BYTES = 20 * 1024 * 1024;

/**
 * Ridimensiona e comprime la foto nel browser, poi la converte in base64.
 * Così il payload resta ben sotto il limite di 6 MB delle Netlify Functions.
 */
export async function prepareImage(file) {
  if (!file) throw new Error("Nessun file selezionato.");
  if (!ALLOWED_MEDIA_TYPES.includes(file.type)) {
    throw new Error("Formato non supportato: carica una foto JPEG, PNG o WebP.");
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error("La foto supera i 20 MB: scegline una più leggera.");
  }

  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff"; // sfondo bianco per i PNG con trasparenza
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close?.();

  const blob = await new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Conversione immagine fallita."))), "image/jpeg", JPEG_QUALITY),
  );

  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Lettura immagine fallita."));
    reader.readAsDataURL(blob);
  });

  return {
    base64: String(dataUrl).split(",")[1],
    mediaType: "image/jpeg",
    previewUrl: URL.createObjectURL(blob),
    width,
    height,
    bytes: blob.size,
  };
}
