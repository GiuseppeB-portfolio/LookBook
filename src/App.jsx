import { useEffect, useState } from "react";
import PricingForm from "./components/PricingForm.jsx";
import PricingResult from "./components/PricingResult.jsx";
import FollowUpChat from "./components/FollowUpChat.jsx";
import { prepareImage } from "./lib/image.js";
import { requestValuation, sendFollowUp, fetchConversation } from "./lib/api.js";
import { MAX_FOLLOWUPS } from "../shared/options.js";

const EMPTY_FORM = { category: "", brand: "", condition: "" };

/** Salva l'id della conversazione nell'URL, così un refresh o un link la riaprono. */
function setUrlConversation(id) {
  const url = new URL(window.location.href);
  if (id) url.searchParams.set("c", id);
  else url.searchParams.delete("c");
  window.history.replaceState(null, "", url);
}

export default function App() {
  const [values, setValues] = useState(EMPTY_FORM);
  const [image, setImage] = useState(null);
  const [imageError, setImageError] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  const [chat, setChat] = useState([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState("");
  const [followupsLeft, setFollowupsLeft] = useState(MAX_FOLLOWUPS);
  const [restoring, setRestoring] = useState(() => new URLSearchParams(window.location.search).has("c"));

  // Libera la memoria dell'anteprima quando la foto cambia
  useEffect(() => () => image?.previewUrl && URL.revokeObjectURL(image.previewUrl), [image]);

  // Ripristina una conversazione salvata se l'URL contiene ?c=<id>
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("c");
    if (!id) return;
    fetchConversation(id)
      .then((record) => {
        if (record.status !== "ok" || !record.result) throw new Error("Valutazione non disponibile.");
        setResult({ conversation_id: record.id, ...record.result });
        // I primi due messaggi sono la valutazione iniziale (dati + JSON); il resto è la chat
        setChat(record.messages.slice(2).map((m) => ({ role: m.role, content: m.content })));
        const used = (record.followups ?? []).filter((f) => f.status === "ok").length;
        setFollowupsLeft(Math.max(0, MAX_FOLLOWUPS - used));
      })
      .catch(() => {
        setUrlConversation(null);
        setError("Non è stato possibile recuperare la valutazione richiesta.");
      })
      .finally(() => setRestoring(false));
  }, []);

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
      setChat([]);
      setFollowupsLeft(MAX_FOLLOWUPS);
      if (data.persisted) setUrlConversation(data.conversation_id);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleFollowUp = async (message) => {
    setChatError("");
    setChat((c) => [...c, { role: "user", content: message }]);
    setChatLoading(true);
    try {
      const data = await sendFollowUp(result.conversation_id, message);
      setChat((c) => [...c, { role: "assistant", content: data.reply }]);
      setFollowupsLeft(data.followups_left);
      return true;
    } catch (err) {
      setChat((c) => c.slice(0, -1)); // toglie il messaggio non inviato
      setChatError(err.message);
      return false;
    } finally {
      setChatLoading(false);
    }
  };

  const handleReset = () => {
    setResult(null);
    setValues(EMPTY_FORM);
    setImage(null);
    setError("");
    setChat([]);
    setChatError("");
    setFollowupsLeft(MAX_FOLLOWUPS);
    setUrlConversation(null);
  };

  return (
    <div className="app">
      <header className="header">
        <p className="logo">LookBook</p>
        <h1>Quanto vale il tuo capo?</h1>
        <p className="subtitle">Carica una foto, indica categoria, brand e stato: Smart Pricing AI ti suggerisce il prezzo giusto per venderlo.</p>
      </header>

      <main className="main">
        {restoring ? (
          <p className="card meta">Recupero la valutazione…</p>
        ) : result ? (
          <>
            <PricingResult result={result} onReset={handleReset} />
            {result.persisted !== false && (
              <FollowUpChat
                messages={chat}
                onSend={handleFollowUp}
                loading={chatLoading}
                error={chatError}
                followupsLeft={followupsLeft}
              />
            )}
          </>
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
