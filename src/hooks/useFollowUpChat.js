import { useCallback, useEffect, useReducer, useRef } from "react";
import { sendMessage } from "../api/client.js";
import { chatReducer, initChatState } from "../state/chatReducer.js";

/** Chat di approfondimento: invio in streaming, interruzione, domande rimaste. */
export function useFollowUpChat(valuation) {
  const [state, dispatch] = useReducer(chatReducer, valuation, initChatState);
  const controllerRef = useRef(null);

  useEffect(() => () => controllerRef.current?.abort(), []);

  /** Restituisce true se la domanda è andata a buon fine (il componente svuota il campo). */
  const send = useCallback(
    async (question) => {
      const controller = new AbortController();
      controllerRef.current = controller;
      dispatch({ type: "SEND", question, tempId: crypto.randomUUID() });
      try {
        const done = await sendMessage(valuation.id, question, {
          signal: controller.signal,
          onDelta: (text) => dispatch({ type: "DELTA", text }),
        });
        dispatch({ type: "DONE", messages: done.messages, followupsLeft: done.followups_left });
        return true;
      } catch (err) {
        const error = err.name === "AbortError" ? "Risposta interrotta." : err.message;
        dispatch({ type: "FAIL", error, followupsLeft: err.followupsLeft });
        return false;
      } finally {
        controllerRef.current = null;
      }
    },
    [valuation.id],
  );

  const stop = useCallback(() => controllerRef.current?.abort(), []);

  return { ...state, send, stop };
}
