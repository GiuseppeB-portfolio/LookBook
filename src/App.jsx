import { useEffect, useState } from "react";
import PricingForm from "./components/PricingForm.jsx";
import PricingResult from "./components/PricingResult.jsx";
import { prepareImage } from "./lib/image.js";
import { requestValuation } from "./lib/api.js";

const EMPTY_FORM = { category: "", brand: "", condition: "" };

export default function App() {
  const [values, setValues] = useState(EMPTY_FORM);
  const [image, setImage] = useState(null);
  const [imageError, setImageError] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  // Libera la memoria dell'anteprima quando la foto cambia
  useEffect(() => () => image?.previewUrl && URL.revokeObjectURL(image.previewUrl), [image]);

  const handleImageSelect = async (file) => {
    setImageError("");
    try {
      setImage(await prepareImage(file));
    } catch (err) {
      setImage(null);
      setImageError(err.message);
    }
  };

  const handleSubmit = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await requestValuation({ ...values, brand: values.brand.trim(), image: image.base64 });
      setResult(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setResult(null);
    setValues(EMPTY_FORM);
    setImage(null);
    setError("");
  };

  return (
    <div className="app">
      <header className="header">
        <p className="logo">LookBook</p>
        <h1>Quanto vale il tuo capo?</h1>
        <p className="subtitle">Carica una foto, indica categoria, brand e stato: Smart Pricing AI ti suggerisce il prezzo giusto per venderlo.</p>
      </header>

      <main>
        {result ? (
          <PricingResult result={result} onReset={handleReset} />
        ) : (
          <>
            <PricingForm
              values={values}
              onChange={(field, value) => setValues((v) => ({ ...v, [field]: value }))}
              image={image}
              imageError={imageError}
              onImageSelect={handleImageSelect}
              onImageRemove={() => setImage(null)}
              onSubmit={handleSubmit}
              loading={loading}
            />
            {error && (
              <p className="alert" role="alert">
                {error}
              </p>
            )}
          </>
        )}
      </main>

      <footer className="footer">La stima è indicativa: il prezzo finale lo decidi tu.</footer>
    </div>
  );
}
