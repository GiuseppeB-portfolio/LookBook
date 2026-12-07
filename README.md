# LookBook Smart Pricing AI

Sistema di valutazione automatica del prezzo dei capi d'abbigliamento usati per **LookBook**, marketplace italiano di moda second-hand.

L'utente carica la foto del capo, indica categoria, brand e stato; un modello Claude (Anthropic) analizza immagine e dati e restituisce un prezzo consigliato, un range realistico, una motivazione strutturata e dei suggerimenti per vendere più velocemente.

## Stack

| Livello | Tecnologia |
|---|---|
| Front end | React 19 + Vite |
| Back end | Netlify Functions (Node.js 22) |
| LLM | Claude via `@anthropic-ai/sdk`, con structured outputs (JSON Schema) |
| Persistenza | Netlify Blobs |
| Deploy | Netlify |

## Architettura

```
Browser (React)
  │  1. ridimensiona la foto (max 1568 px, JPEG) e la converte in base64
  │  2. POST /api/valuta  { category, brand, condition, image }
  ▼
Netlify Function  netlify/functions/valuta.mjs
  │  3. valida l'input (enum, lunghezze, formato reale dell'immagine dai magic bytes)
  │  4. chiama Claude: system prompt + user message (immagine + dati nei tag XML)
  │     con output_config.format = JSON Schema → risposta sempre in JSON valido
  │  5. controlla la coerenza dei numeri (min ≤ prezzo ≤ max)
  │  6. salva conversazione e immagine su Netlify Blobs
  ▼
Risposta JSON → renderizzata dal front end
```

## Struttura del progetto

```
LookBook/
├── index.html
├── netlify.toml                  # build, functions, dev server, redirect SPA
├── package.json
├── vite.config.js
├── .env.example                  # variabili d'ambiente da configurare
├── public/
│   └── favicon.svg
├── shared/
│   └── options.js                # categorie, stati e limiti condivisi FE/BE
├── src/                          # front end React
│   ├── main.jsx
│   ├── App.jsx
│   ├── index.css
│   ├── components/
│   │   ├── ImageUpload.jsx
│   │   ├── PricingForm.jsx
│   │   └── PricingResult.jsx
│   └── lib/
│       ├── api.js                # chiamate all'endpoint
│       └── image.js              # resize + base64 lato client
├── netlify/
│   ├── functions/
│   │   └── valuta.mjs            # unico endpoint: POST valuta, GET recupera
│   └── lib/
│       ├── systemPrompt.mjs      # system prompt dell'LLM (versionato)
│       ├── schema.mjs            # JSON Schema della risposta
│       ├── userMessage.mjs       # costruzione dello user message
│       ├── validation.mjs        # validazione input e normalizzazione output
│       └── storage.mjs           # persistenza su Netlify Blobs
└── tests/
    └── validation.test.js
```

## Avvio in locale

Prerequisiti: Node.js 22 (vedi `.nvmrc`) e una chiave API Anthropic.

```bash
npm install
cp .env.example .env        # poi inserisci ANTHROPIC_API_KEY nel file .env
npm run dev
```

`npm run dev` avvia `netlify dev`: front end, Functions e Blobs emulati insieme su **http://localhost:8888**. Usa questo indirizzo, non la porta 5173 di Vite, altrimenti `/api/valuta` non risponde.

Altri comandi:

```bash
npm test          # test unitari di validazione e normalizzazione
npm run build     # build di produzione in dist/
```

## Deploy su Netlify

1. Su Netlify: **Add new project → Import an existing project → GitHub** e scegli il repository `LookBook`.
2. Le impostazioni di build vengono lette da `netlify.toml` (comando `npm run build`, cartella `dist`, funzioni in `netlify/functions`).
3. In **Project configuration → Environment variables** aggiungi `ANTHROPIC_API_KEY` (e, se vuoi, `ANTHROPIC_MODEL`).
4. Avvia il deploy. Netlify Blobs non richiede configurazione: le credenziali vengono iniettate automaticamente nella funzione.

## Variabili d'ambiente

| Variabile | Obbligatoria | Default | Descrizione |
|---|---|---|---|
| `ANTHROPIC_API_KEY` | sì | – | Chiave generata su console.anthropic.com |
| `ANTHROPIC_MODEL` | no | `claude-haiku-5-5` | Modello Claude da usare |
| `LLM_TIMEOUT_MS` | no | `9000` | Timeout della chiamata a Claude |

**Scelta del modello.** Il default è Haiku perché le funzioni sincrone di Netlify vanno in timeout dopo 10 secondi (26 sul piano Pro, su richiesta al supporto). Sonnet (`claude-sonnet-5-5`) dà stime più ragionate ma è più lento: usalo se hai il timeout esteso, alzando anche `LLM_TIMEOUT_MS` (per esempio a 24000).

## API

### `POST /api/valuta`

Request:

```json
{
  "category": "Jeans",
  "brand": "Levi's",
  "condition": "buono",
  "image": "<base64 JPEG/PNG/WebP, max 4 MB>"
}
```

Response `200`:

```json
{
  "conversation_id": "ce0372da-8808-4a85-9354-cb7e4efd8321",
  "persisted": true,
  "suggested_price": 22,
  "range": { "min": 18, "max": 27 },
  "motivation": "...",
  "selling_tips": ["...", "..."],
  "analysis": {
    "category": "...", "brand": "...", "condition": "...",
    "season": "...", "rarity": "...", "demand": "..."
  },
  "confidence": "alta"
}
```

Oltre ai campi richiesti dalla specifica (`suggested_price`, `range`, `motivation`, `selling_tips`), la risposta include `analysis` (valutazione dei singoli fattori) e `confidence` (alta, media, bassa).

Errori: `400` input non valido (con `details`), `429` rate limit, `502` risposta del modello non valida, `504` timeout.

### `GET /api/valuta?id=<conversation_id>[&image=1]`

Restituisce il record completo della conversazione salvata; con `image=1` include la foto in base64.

## Persistenza dei dati conversazionali

Ogni valutazione, riuscita o fallita, viene salvata su Netlify Blobs:

- store `conversations`: id, data, modello, versione del system prompt, input, messaggi (user e assistant), risultato, `usage` dei token, latenza, `stop_reason`, eventuali errori e correzioni applicate;
- store `item-images`: la foto in base64, separata per tenere leggeri i record (nel messaggio salvato l'immagine è sostituita da un riferimento).

Salvare la versione del system prompt permette di confrontare le stime prima e dopo una modifica al prompt.

## Note e limiti

- **Costi e abusi.** L'endpoint è pubblico: chiunque conosca l'URL può consumare credito API. Imposta un limite di spesa nella console Anthropic; per un uso reale aggiungi autenticazione e rate limiting.
- **Privacy.** Le foto vengono conservate. Il recupero avviene solo tramite id (UUID non indovinabile) e non esiste un endpoint che elenchi tutte le conversazioni.
- **Formati.** Le foto HEIC degli iPhone non sono supportate dal browser: l'utente deve caricarle in JPEG/PNG/WebP (iOS di solito converte automaticamente in fase di upload).
- **Stime.** Il prezzo è una stima del modello basata su euristiche descritte nel system prompt, non su dati di vendita reali. Un'evoluzione naturale è passare al modello esempi di prezzi effettivi dal marketplace.
