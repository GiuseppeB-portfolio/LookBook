# LookBook Smart Pricing AI

Sistema di valutazione automatica del prezzo dei capi d'abbigliamento usati per **LookBook**, marketplace italiano di moda second-hand.

L'utente carica la foto del capo, indica categoria, brand e stato; un modello Claude (Anthropic) analizza immagine e dati e restituisce un prezzo consigliato, un range realistico, una motivazione strutturata e dei suggerimenti per vendere più velocemente. Dopo la valutazione l'utente può fare domande di approfondimento sullo stesso capo (cambio di prezzo, testo dell'annuncio, foto) e ricevere le risposte in streaming.

**Demo live:** [lookbook-smart-pricing.netlify.app](https://lookbook-smart-pricing.netlify.app)

<!-- Per aggiungere uno screenshot: salva l'immagine in docs/screenshot.png e togli il commento alla riga seguente -->
<!-- ![Esempio di valutazione](docs/screenshot.png) -->

Le modifiche fatte dopo la revisione del progetto sono elencate in [CHANGELOG.md](CHANGELOG.md).

## Stack

| Livello | Tecnologia |
|---|---|
| Front end | React 19 + Vite, stato con `useReducer` e hook personalizzati |
| Back end | Netlify Functions (Node.js 22), una funzione per rotta |
| LLM | Claude via `@anthropic-ai/sdk`: structured outputs, streaming, prompt caching |
| Validazione | Zod: una sola definizione per input, JSON Schema dell'output e controlli |
| Persistenza | Netlify Blobs con scritture condizionali (etag) |
| Deploy | Netlify |

## Architettura

```
Browser (React)
  │
  ├─ POST /api/valuations ──────────────► valuations-create.mjs
  │    foto (base64), categoria,              valida con Zod → Claude (structured output)
  │    brand, stato                           → salva record e foto → vista pubblica
  │
  ├─ GET  /api/valuations/:id ──────────► valuations-get.mjs
  │                                           vista pubblica: risultato, chat, domande rimaste
  ├─ GET  /api/valuations/:id/image ────► valuations-image.mjs
  │                                           la foto come immagine (non dentro il JSON)
  └─ POST /api/valuations/:id/messages ─► valuations-messages.mjs
       domanda successiva                     1. prenota il turno (scrittura condizionale)
                                              2. Claude in streaming → eventi SSE al browser
                                              3. chiude il turno (ok o errore) nel record

Tutti gli handler usano gli stessi servizi in netlify/lib:
  valuationService  logica applicativa (valutazione, prenotazione e chiusura dei turni)
  claude            unico punto di contatto con l'SDK Anthropic
  repository        Netlify Blobs, con aggiornamenti condizionali e retry
  records           formato del record, vista pubblica, limiti (funzioni pure)
  schemas           schemi Zod di input e output
```

## Struttura del progetto

```
LookBook/
├── netlify.toml
├── package.json
├── shared/
│   └── options.js                 # categorie, stati, limiti e messaggi condivisi FE/BE
├── netlify/
│   ├── functions/                 # un handler piccolo per rotta
│   │   ├── valuations-create.mjs
│   │   ├── valuations-get.mjs
│   │   ├── valuations-image.mjs
│   │   └── valuations-messages.mjs
│   └── lib/
│       ├── claude.mjs             # chiamate a Claude, classificazione degli errori
│       ├── config.mjs             # modello, timeout, limiti
│       ├── http.mjs               # risposte JSON, HttpError, gestione centralizzata
│       ├── records.mjs            # formato del record, vista pubblica, migrazione v1 → v2
│       ├── repository.mjs         # Netlify Blobs
│       ├── schemas.mjs            # schemi Zod
│       ├── sse.mjs                # risposta Server-Sent Events
│       ├── valuationService.mjs   # logica applicativa
│       └── prompt/
│           ├── systemPrompt.mjs   # system prompt (versionato)
│           └── messages.mjs       # user message e cronologia
├── src/
│   ├── App.jsx                    # solo composizione: nessuno stato proprio
│   ├── api/client.js              # client delle API, lettura dello streaming
│   ├── hooks/
│   │   ├── useValuation.js        # invio, avanzamento, annullamento, ripristino
│   │   ├── useRestoreFromUrl.js   # riapre la valutazione presente nell'URL
│   │   └── useFollowUpChat.js     # chat in streaming
│   ├── state/                     # reducer puri, testati senza browser
│   │   ├── valuationReducer.js
│   │   └── chatReducer.js
│   ├── components/
│   │   ├── PricingForm.jsx        # form con errori per campo e ARIA
│   │   ├── ImageUpload.jsx
│   │   ├── ValuationProgress.jsx  # passaggi di avanzamento + annulla
│   │   ├── ResultSkeleton.jsx
│   │   ├── PricingResult.jsx
│   │   └── FollowUpChat.jsx
│   └── lib/                       # image.js (resize), sse.js (parser), url.js
└── tests/                         # unitari + integrazione (Blobs locale, Claude simulato)
```

## Avvio in locale

Prerequisiti: Node.js 22 (vedi `.nvmrc`) e una chiave API Anthropic.

```bash
npm install
cp .env.example .env        # poi inserisci ANTHROPIC_API_KEY nel file .env
npm run dev
```

`npm run dev` avvia `netlify dev`: front end, Functions e Blobs emulati insieme su **http://localhost:8888**. Usa questo indirizzo, non la porta 5173 di Vite, altrimenti le API non rispondono.

```bash
npm test          # test unitari e di integrazione (non serve la chiave API)
npm run build     # build di produzione in dist/
```

## Deploy su Netlify

1. Su Netlify: **Add new project → Import an existing project → GitHub** e scegli il repository `LookBook`.
2. Le impostazioni di build vengono lette da `netlify.toml`.
3. In **Project configuration → Environment variables** aggiungi `ANTHROPIC_API_KEY`.
4. Avvia il deploy. Netlify Blobs non richiede configurazione.

## Variabili d'ambiente

| Variabile | Obbligatoria | Default | Descrizione |
|---|---|---|---|
| `ANTHROPIC_API_KEY` | sì | – | Chiave generata su console.anthropic.com |
| `ANTHROPIC_MODEL` | no | `claude-haiku-5-5` | Modello Claude da usare |
| `LLM_TIMEOUT_MS` | no | `25000` | Timeout della singola chiamata a Claude |

**Scelta del modello.** Il limite di esecuzione delle funzioni sincrone e in streaming di Netlify è di 60 secondi. Haiku resta il default per costo e velocità; Sonnet (`claude-sonnet-5-5`) è utilizzabile senza modifiche al codice. Il timeout di 25 secondi lascia margine per registrare l'errore e rispondere prima che Netlify interrompa la funzione.

## API

Gli errori hanno sempre la forma `{ "error": "messaggio", "code"?: "...", "fields"?: { "campo": "messaggio" } }`.

### `POST /api/valuations`

```json
{ "category": "Felpe", "brand": "Zara", "condition": "buono", "image": "<base64 JPEG/PNG/WebP, max 4 MB>" }
```

`201` con la vista pubblica (vedi sotto). `400` con `fields` se i dati non sono validi (un messaggio per campo, mostrato sotto il campo corrispondente).

### `GET /api/valuations/:id`

Vista pubblica, l'unica forma in cui una valutazione esce dal server:

```json
{
  "id": "…",
  "created_at": "2026-12-10T10:00:00.000Z",
  "item": { "category": "Felpe", "brand": "Zara", "condition": "buono", "image_url": "/api/valuations/…/image" },
  "result": {
    "suggested_price": 12,
    "range": { "min": 8, "max": 16 },
    "motivation": "…",
    "selling_tips": ["…"],
    "analysis": { "category": "…", "brand": "…", "condition": "…", "season": "…", "rarity": "…", "demand": "…" },
    "confidence": "media"
  },
  "chat": [{ "id": "…-q", "role": "user", "content": "…" }, { "id": "…-a", "role": "assistant", "content": "…" }],
  "followups_left": 9,
  "saved": true,
  "can_chat": true
}
```

Modello, versione del prompt, token, latenze, errori interni e output grezzo del modello restano solo nel record sul server.

### `GET /api/valuations/:id/image`

La foto del capo, servita come immagine con cache privata del browser.

### `POST /api/valuations/:id/messages`

```json
{ "message": "E se lo metto a 18 euro?" }
```

Errori di validazione (`400`), valutazione inesistente (`404`), risposta già in corso (`409`, `code: "busy"`) e limite raggiunto (`409`, `code: "limit_reached"`) arrivano come JSON **prima** di qualsiasi chiamata al modello. Poi la risposta arriva in streaming come Server-Sent Events:

```
event: delta   data: {"text":"A 18 euro "}
event: delta   data: {"text":"sei sopra il range…"}
event: done    data: {"messages":[…domanda e risposta con id…],"followups_left":8}
```

oppure `event: error  data: {"error":"…","code":"…","followups_left":8}`.

## Persistenza e concorrenza

Ogni valutazione è un record nello store `conversations`; la foto sta nello store `item-images`. Il record contiene input, testo inviato a Claude, output grezzo e validato, token (comprese letture e scritture della cache), latenze e un array `followups` con ogni turno: domanda, risposta, esito e metriche. Gli errori, di qualunque tipo, sono registrati nello stesso modo (`status: "error"` con un `code` stabile e il dettaglio tecnico solo lato server).

**Prenotazione del turno.** Prima di chiamare Claude la funzione aggiunge al record un turno `pending` con una scrittura condizionale sull'etag letto. Se nel frattempo un'altra richiesta ha modificato il record, la scrittura fallisce, il record viene riletto e la richiesta trova il turno in corso: riceve `409` senza aver consumato una chiamata al modello. Per lo stesso motivo il limite di domande non si può superare con richieste parallele. Un turno `pending` più vecchio di 75 secondi (funzione interrotta) viene marcato `abandoned` e non blocca più la conversazione.

**Limiti.** Al massimo 10 risposte riuscite e 15 tentativi totali per valutazione: anche i tentativi falliti sono limitati.

**Formato precedente.** I record salvati prima della revisione vengono convertiti al volo nel nuovo formato (`records.mjs → upgradeRecord`), quindi i vecchi link continuano a funzionare.

## Costi e latenza

- **Prompt caching automatico** (`cache_control` a livello di richiesta): system prompt, foto e cronologia vengono letti dalla cache nei turni successivi invece di essere rielaborati per intero. Su Haiku 5.5 la soglia minima è di 512 token, ampiamente superata. L'effetto si verifica nel record: `usage.cache_read_input_tokens` dei turni successivi.
- **Streaming** delle risposte della chat: il primo testo compare dopo pochi istanti invece che a risposta completa.

## Qualità

- `npm test`: test unitari (schemi, vista pubblica, limiti, reducer, parser SSE) e di integrazione delle quattro rotte con Netlify Blobs locale e un server Anthropic simulato (streaming, doppio invio, limiti, errori, record del formato precedente).
- Accessibilità verificata con axe-core sugli stati principali (form, errori, attesa, risultato, chat): nessuna violazione WCAG 2.1 AA rilevata. Errori collegati ai campi con `aria-invalid` e `aria-describedby`, focus spostato sul primo campo da correggere, controlli raggiungibili da tastiera con focus visibile, range descritto in testo per gli screen reader, annunci della chat solo a risposta completata.

## Note e limiti

- **Costi e abusi.** Gli endpoint sono pubblici: imposta un limite di spesa nella console Anthropic; per un uso reale servono autenticazione e rate limiting.
- **Condivisione.** Chi ha il link (`?c=<id>`) vede risultato, chat e foto, ma nessun metadato interno. L'id è un UUID non indovinabile e non esiste un endpoint che elenchi le valutazioni.
- **Concorrenza in locale.** L'emulatore di Netlify Blobs usato da `netlify dev` non applica le scritture condizionali in modo atomico per richieste nello stesso istante; in produzione Netlify le applica in modo atomico. Netlify consiglia comunque un database transazionale (per esempio Netlify DB) quando i vincoli devono reggere carichi concorrenti elevati: è l'evoluzione naturale se l'app crescesse.
- **Stime.** Il prezzo è una stima del modello basata su euristiche descritte nel system prompt, non su dati di vendita reali.
