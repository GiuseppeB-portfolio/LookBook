// L'id della valutazione vive nell'URL (?c=<id>): un refresh o un link la riaprono.
const PARAM = "c";

export function getValuationIdFromUrl() {
  return new URLSearchParams(window.location.search).get(PARAM);
}

export function setValuationIdInUrl(id) {
  const url = new URL(window.location.href);
  if (id) url.searchParams.set(PARAM, id);
  else url.searchParams.delete(PARAM);
  window.history.replaceState(null, "", url);
}
