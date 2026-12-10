// Stato del flusso di valutazione, come reducer puro (testabile senza React).
//
// phase:
//   "idle"       form pronto
//   "restoring"  caricamento di una valutazione dal link
//   "sending"    invio della foto al server
//   "analyzing"  foto ricevuta, Claude sta valutando
//   "done"       risultato disponibile

export const initialValuationState = {
  phase: "idle",
  valuation: null,
  localPreview: null, // anteprima della foto appena caricata, prima che il server la salvi
  error: null,
  fieldErrors: {},
  notice: null,
  startedAt: null,
};

export function valuationReducer(state, action) {
  switch (action.type) {
    case "RESTORE_START":
      return { ...initialValuationState, phase: "restoring" };
    case "RESTORE_SUCCESS":
      return { ...initialValuationState, phase: "done", valuation: action.valuation };
    case "RESTORE_FAILURE":
      return { ...initialValuationState, error: action.error };

    case "SUBMIT_START":
      return { ...state, phase: "sending", error: null, fieldErrors: {}, notice: null, localPreview: action.preview, startedAt: action.now };
    case "UPLOADED":
      return state.phase === "sending" ? { ...state, phase: "analyzing" } : state;
    case "SUBMIT_SUCCESS":
      return { ...state, phase: "done", valuation: action.valuation };
    case "SUBMIT_FAILURE":
      return { ...state, phase: "idle", error: action.error, fieldErrors: action.fieldErrors ?? {}, startedAt: null };
    case "CANCELLED":
      return { ...state, phase: "idle", notice: "Valutazione annullata.", startedAt: null };

    case "CLEAR_FIELD_ERROR": {
      if (!state.fieldErrors[action.field]) return state;
      const { [action.field]: _removed, ...rest } = state.fieldErrors;
      return { ...state, fieldErrors: rest };
    }
    case "RESET":
      return initialValuationState;
    default:
      return state;
  }
}

export const isBusy = (phase) => phase === "sending" || phase === "analyzing" || phase === "restoring";
