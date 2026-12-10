import { useEffect } from "react";
import { getValuationIdFromUrl } from "../lib/url.js";

/** All'avvio, se l'URL contiene l'id di una valutazione, la riapre. */
export function useRestoreFromUrl(restore) {
  useEffect(() => {
    const id = getValuationIdFromUrl();
    if (id) restore(id);
  }, [restore]);
}
