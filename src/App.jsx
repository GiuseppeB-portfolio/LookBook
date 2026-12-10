import PricingForm from "./components/PricingForm.jsx";
import PricingResult from "./components/PricingResult.jsx";
import ValuationProgress from "./components/ValuationProgress.jsx";
import ResultSkeleton from "./components/ResultSkeleton.jsx";
import FollowUpChat, { ChatUnavailable } from "./components/FollowUpChat.jsx";
import { useValuation } from "./hooks/useValuation.js";
import { useRestoreFromUrl } from "./hooks/useRestoreFromUrl.js";

export default function App() {
  const { state, submit, cancel, restore, reset, clearFieldError } = useValuation();
  useRestoreFromUrl(restore);

  const { phase, valuation } = state;
  const working = phase === "sending" || phase === "analyzing";

  return (
    <div className="app">
      <header className="header">
        <p className="logo">LookBook</p>
        <h1>Quanto vale il tuo capo?</h1>
        <p className="subtitle">Carica una foto, indica categoria, brand e stato: Smart Pricing AI ti suggerisce il prezzo giusto per venderlo.</p>
      </header>

      <main className="main">
        {phase === "restoring" && (
          <>
            <p className="visually-hidden" role="status">
              Caricamento della valutazione…
            </p>
            <ResultSkeleton />
          </>
        )}

        {phase === "done" && valuation && (
          <>
            <PricingResult valuation={valuation} localPreview={state.localPreview} onReset={reset} />
            {valuation.can_chat ? <FollowUpChat key={valuation.id} valuation={valuation} /> : <ChatUnavailable valuation={valuation} />}
          </>
        )}

        {(phase === "idle" || working) && (
          <>
            {state.notice && <p className="notice">{state.notice}</p>}
            <PricingForm
              onSubmit={submit}
              busy={working}
              serverErrors={state.fieldErrors}
              onFieldChange={clearFieldError}
              submitError={state.error}
            />
            {working && (
              <>
                <ValuationProgress phase={phase} startedAt={state.startedAt} onCancel={cancel} />
                <ResultSkeleton />
              </>
            )}
          </>
        )}
      </main>

      <footer className="footer">La stima è indicativa: il prezzo finale lo decidi tu.</footer>
    </div>
  );
}
