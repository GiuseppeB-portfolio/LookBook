// Opzioni condivise tra front end e back end: un'unica fonte di verità
// per le categorie e gli stati ammessi.

export const CATEGORIES = [
  "T-shirt e top",
  "Camicie e bluse",
  "Maglieria",
  "Felpe",
  "Giacche e cappotti",
  "Jeans",
  "Pantaloni",
  "Gonne",
  "Abiti",
  "Shorts",
  "Tute e salopette",
  "Abbigliamento sportivo",
  "Scarpe",
  "Borse",
  "Accessori",
];

export const CONDITIONS = [
  {
    value: "nuovo",
    label: "Nuovo",
    description: "Mai indossato, con o senza cartellino",
  },
  {
    value: "buono",
    label: "Buono",
    description: "Indossato poche volte, nessun difetto visibile",
  },
  {
    value: "usato",
    label: "Usato",
    description: "Segni d'uso visibili (lavaggi, pilling, piccole imperfezioni)",
  },
];

export const CONDITION_VALUES = CONDITIONS.map((c) => c.value);

export const ALLOWED_MEDIA_TYPES = ["image/jpeg", "image/png", "image/webp"];

// Netlify accetta al massimo 6 MB di payload per le funzioni sincrone;
// il base64 aggiunge circa il 33%, quindi teniamo l'immagine decodificata sotto i 4 MB.
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

export const BRAND_MAX_LENGTH = 60;

// Conversazione a più turni
export const MAX_FOLLOWUPS = 10; // risposte riuscite per valutazione, per contenere i costi
export const MAX_FOLLOWUP_ATTEMPTS = 15; // tentativi totali, errori compresi: i fallimenti non sono illimitati
export const FOLLOWUP_MAX_LENGTH = 1000; // caratteri per messaggio

// Messaggi di validazione condivisi: il front end mostra gli stessi testi del server
export const FIELD_MESSAGES = {
  image: "Carica una foto del capo.",
  category: "Scegli una categoria.",
  brand: 'Indica il brand (scrivi "Senza marca" se non c\'è).',
  condition: "Indica lo stato del capo.",
};
