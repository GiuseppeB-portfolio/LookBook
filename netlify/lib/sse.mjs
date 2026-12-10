// Server-Sent Events su una Response in streaming (Netlify Functions accetta un ReadableStream come body).

const encoder = new TextEncoder();

export function formatEvent(event, data) {
  return encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

/**
 * Crea una risposta SSE. `run(emit, signal)` produce gli eventi; lo stream si chiude quando `run` termina.
 * Se il client si disconnette (o annulla), `signal` viene interrotto: la chiamata al modello si ferma
 * e `run` arriva comunque alla fine, così il turno viene sempre chiuso correttamente nello storage.
 */
export function sseResponse(run) {
  let closed = false;
  const disconnect = new AbortController();
  const body = new ReadableStream({
    async start(controller) {
      const emit = (event, data) => {
        if (closed) return;
        try {
          controller.enqueue(formatEvent(event, data));
        } catch {
          closed = true;
        }
      };
      try {
        await run(emit, disconnect.signal);
      } finally {
        if (!closed) {
          closed = true;
          controller.close();
        }
      }
    },
    cancel() {
      closed = true;
      disconnect.abort();
    },
  });

  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store",
      Connection: "keep-alive",
    },
  });
}
