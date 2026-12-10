# Modifiche dopo la revisione

Ogni punto del feedback e la modifica corrispondente.

## Back end

**Endpoint unico con contratto implicito.** `valuta.mjs` è stato sostituito da quattro funzioni, una per rotta: `POST /api/valuations`, `GET /api/valuations/:id`, `GET /api/valuations/:id/image`, `POST /api/valuations/:id/messages`. Gli handler sono di 15-30 righe; la logica condivisa sta in `netlify/lib` (servizio applicativo, servizio Claude, repository Blobs, schemi).

**Il GET esponeva il record interno.** Il GET restituisce una vista pubblica (`records.mjs → toPublicView`) con solo risultato, chat, domande rimaste e dati del capo. Modello, versione del prompt, token, latenze, errori dell'SDK, warning e output grezzo restano sul server. La foto ha una rotta dedicata e non viaggia più nel JSON.

**Chiamata a Claude prima del controllo di concorrenza.** Il turno viene prenotato con una scrittura condizionale sull'etag prima di chiamare il modello. Un doppio invio riceve `409` senza consumare una chiamata, e il limite di domande non si può superare con richieste parallele. I turni rimasti `pending` per un crash vengono marcati come abbandonati dopo 75 secondi.

**Costi e latenza delle domande successive.** Attivato il prompt caching automatico, che rilegge dalla cache system prompt, foto e cronologia. Le risposte della chat arrivano in streaming (Server-Sent Events).

**Errori registrati in modo incoerente.** Ogni fallimento di una domanda (rete, timeout, rifiuto, risposta vuota, interruzione, abbandono) è registrato nello stesso modo nel turno e conta nei tentativi: massimo 10 risposte riuscite e 15 tentativi. Schema JSON degli structured outputs e controlli derivano da un'unica definizione Zod (`schemas.mjs → PricingOutput`, con `zodOutputFormat` dell'SDK), che valida anche gli input delle richieste.

## Front end

**App.jsx concentrava troppo stato.** `App.jsx` ora compone soltanto. Lo stato vive in due reducer puri (`src/state`), testati senza browser, e in tre hook: `useValuation`, `useFollowUpChat`, `useRestoreFromUrl`. Il form gestisce i propri campi. La chat arriva già pronta dal back end: nessun indice legato al formato di storage.

**Esperienza durante l'attesa e dopo il ripristino.** Durante la valutazione compaiono i passaggi di avanzamento reali (il passaggio da "invio" ad "analisi" avviene alla fine effettiva dell'upload), il tempo trascorso, uno skeleton del risultato e il pulsante "Annulla". Il risultato mostra la foto del capo, anche quando si riapre dal link. Se il salvataggio fallisce, al posto della chat compare una spiegazione. Le risposte della chat compaiono man mano e si possono interrompere.

**Errori e accessibilità del form.** Il pulsante "Valuta" è sempre attivo: se manca qualcosa, l'errore compare sotto il campo, collegato con `aria-invalid` e `aria-describedby`, e il focus va sul primo campo da correggere. Gli errori del server arrivano per campo e vengono mostrati allo stesso modo. La foto si sceglie con un vero pulsante raggiungibile da tastiera, con focus visibile. Il range ha una descrizione testuale per gli screen reader. I messaggi della chat hanno id stabili come key, e gli screen reader ricevono un annuncio solo a risposta completata. Controllo con axe-core su form, errori, attesa, risultato e chat: nessuna violazione WCAG 2.1 AA.

## Altro

- Corretto il limite di esecuzione delle funzioni Netlify: è di 60 secondi (non 10, come indicato nella prima versione). Il timeout della chiamata a Claude passa da 9 a 25 secondi.
- I record salvati con il formato precedente vengono convertiti al volo: i vecchi link continuano a funzionare.
- Test: da 13 a 29, compresi i test di integrazione delle quattro rotte.
