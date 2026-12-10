import http from "node:http";

// Finto server Anthropic per i test: risponde alla valutazione (JSON) e alle domande
// successive (streaming SSE nel formato dell'API Messages). Registra le richieste ricevute.

export const VALID_OUTPUT = {
  analysis: {
    category: "Felpa girocollo",
    brand: "Fast fashion",
    condition: "Buono",
    season: "Stagione alta",
    rarity: "Modello comune",
    demand: "Domanda discreta",
  },
  motivation: "Felpa basic in buono stato.",
  range: { min: 8, max: 16 },
  suggested_price: 12,
  selling_tips: ["Foto con luce naturale", "Titolo chiaro", "Pubblica la sera"],
  confidence: "media",
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function sse(res, events) {
  res.writeHead(200, { "content-type": "text/event-stream" });
  for (const [type, data] of events) res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
  res.end();
}

export async function startMockAnthropic() {
  const state = {
    requests: [],
    valuationOutput: VALID_OUTPUT,
    followUpText: "Risposta di prova.",
    followUpDelayMs: 0,
    followUpStopReason: "end_turn",
  };

  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", async () => {
      const payload = JSON.parse(body);
      state.requests.push(payload);
      const usage = { input_tokens: 100, output_tokens: 20, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 };

      if (!payload.stream) {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(
          JSON.stringify({
            id: `msg_${state.requests.length}`,
            type: "message",
            role: "assistant",
            model: payload.model,
            content: [{ type: "text", text: JSON.stringify(state.valuationOutput) }],
            stop_reason: "end_turn",
            stop_sequence: null,
            usage,
          }),
        );
        return;
      }

      await sleep(state.followUpDelayMs);
      const words = state.followUpText ? state.followUpText.split(/(?<= )/) : [];
      sse(res, [
        ["message_start", { message: { id: `msg_${state.requests.length}`, type: "message", role: "assistant", model: payload.model, content: [], stop_reason: null, stop_sequence: null, usage } }],
        ["content_block_start", { index: 0, content_block: { type: "text", text: "" } }],
        ...words.map((w) => ["content_block_delta", { index: 0, delta: { type: "text_delta", text: w } }]),
        ["content_block_stop", { index: 0 }],
        ["message_delta", { delta: { stop_reason: state.followUpStopReason, stop_sequence: null }, usage: { output_tokens: 20 } }],
        ["message_stop", {}],
      ]);
    });
  });

  await new Promise((r) => server.listen(0, r));
  const { port } = server.address();
  return { url: `http://127.0.0.1:${port}`, state, close: () => new Promise((r) => server.close(r)) };
}
