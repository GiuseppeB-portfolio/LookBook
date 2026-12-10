/**
 * Parser incrementale di Server-Sent Events: riceve pezzi di testo arbitrari
 * (anche a metà evento) e chiama onEvent(event, data) per ogni evento completo.
 */
export function createSseParser(onEvent) {
  let buffer = "";
  return function push(chunk) {
    buffer += chunk.replace(/\r\n/g, "\n");
    let boundary;
    while ((boundary = buffer.indexOf("\n\n")) !== -1) {
      const raw = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      let event = "message";
      const dataLines = [];
      for (const line of raw.split("\n")) {
        if (line.startsWith("event:")) event = line.slice(6).trim();
        else if (line.startsWith("data:")) dataLines.push(line.slice(5).trimStart());
      }
      if (dataLines.length) onEvent(event, JSON.parse(dataLines.join("\n")));
    }
  };
}
