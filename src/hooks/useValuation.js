import { useCallback, useEffect, useReducer, useRef } from "react";
import { createValuation, getValuation } from "../api/client.js";
import { valuationReducer, initialValuationState } from "../state/valuationReducer.js";
import { setValuationIdInUrl } from "../lib/url.js";

/** Flusso di valutazione: invio, avanzamento, annullamento, ripristino e reset. */
export function useValuation() {
  const [state, dispatch] = useReducer(valuationReducer, initialValuationState);
  const controllerRef = useRef(null);

  // Annulla eventuali richieste in corso se il componente viene smontato
  useEffect(() => () => controllerRef.current?.abort(), []);

  const submit = useCallback(async ({ category, brand, condition, image }) => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    dispatch({ type: "SUBMIT_START", preview: image.previewUrl, now: Date.now() });

    try {
      const valuation = await createValuation(
        { category, brand, condition, image: image.base64 },
        { signal: controller.signal, onUploaded: () => dispatch({ type: "UPLOADED" }) },
      );
      dispatch({ type: "SUBMIT_SUCCESS", valuation });
      if (valuation.saved) setValuationIdInUrl(valuation.id);
    } catch (err) {
      if (err.name === "AbortError") dispatch({ type: "CANCELLED" });
      else dispatch({ type: "SUBMIT_FAILURE", error: err.message, fieldErrors: err.fields ?? {} });
    } finally {
      if (controllerRef.current === controller) controllerRef.current = null;
    }
  }, []);

  const cancel = useCallback(() => controllerRef.current?.abort(), []);

  const restore = useCallback(async (id) => {
    const controller = new AbortController();
    controllerRef.current = controller;
    dispatch({ type: "RESTORE_START" });
    try {
      dispatch({ type: "RESTORE_SUCCESS", valuation: await getValuation(id, { signal: controller.signal }) });
    } catch (err) {
      if (err.name === "AbortError") return;
      setValuationIdInUrl(null);
      dispatch({ type: "RESTORE_FAILURE", error: "Non è stato possibile aprire la valutazione del link. Puoi farne una nuova." });
    }
  }, []);

  const reset = useCallback(() => {
    controllerRef.current?.abort();
    setValuationIdInUrl(null);
    dispatch({ type: "RESET" });
  }, []);

  const clearFieldError = useCallback((field) => dispatch({ type: "CLEAR_FIELD_ERROR", field }), []);

  return { state, submit, cancel, restore, reset, clearFieldError };
}
