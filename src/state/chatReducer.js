// Stato della chat di approfondimento, come reducer puro.
// I messaggi hanno sempre un id: quelli provvisori vengono sostituiti dagli id del server.

export function initChatState(valuation) {
  return {
    messages: valuation.chat,
    status: "idle", // "idle" | "streaming"
    error: null,
    followupsLeft: valuation.followups_left,
    announcement: "", // testo per gli screen reader, aggiornato solo a fine risposta
  };
}

export function chatReducer(state, action) {
  switch (action.type) {
    case "SEND":
      return {
        ...state,
        status: "streaming",
        error: null,
        announcement: "",
        messages: [
          ...state.messages,
          { id: action.tempId + "-q", role: "user", content: action.question },
          { id: action.tempId + "-a", role: "assistant", content: "", streaming: true },
        ],
      };
    case "DELTA": {
      const messages = state.messages.slice();
      const last = messages.at(-1);
      if (!last?.streaming) return state;
      messages[messages.length - 1] = { ...last, content: last.content + action.text };
      return { ...state, messages };
    }
    case "DONE":
      return {
        ...state,
        status: "idle",
        messages: [...state.messages.slice(0, -2), ...action.messages],
        followupsLeft: action.followupsLeft,
        announcement: "Risposta ricevuta.",
      };
    case "FAIL":
      return {
        ...state,
        status: "idle",
        messages: state.messages.slice(0, -2),
        error: action.error,
        followupsLeft: action.followupsLeft ?? state.followupsLeft,
        announcement: action.error ?? "",
      };
    default:
      return state;
  }
}
