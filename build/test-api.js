// Prova delle funzioni degli spettatori (functions/api) contro "wrangler pages dev" in locale con un D1 locale.
// Uso: node build/test-api.js [indirizzo=http://localhost:8790]
const BASE = process.argv[2] || "http://localhost:8790";
const rid = () => [...require("crypto").randomBytes(16)].map((b) => b.toString(16).padStart(2, "0")).join("");
const get = async (p) => { const r = await fetch(BASE + "/api/" + p); return [r.status, await r.json()]; };
const post = async (p, b) => { const r = await fetch(BASE + "/api/" + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }); return [r.status, await r.json()]; };
let errori = 0;
const ok = (cond, msg) => { console.log((cond ? "ok   " : "NO   ") + msg); if (!cond) errori++; };
(async () => {
  const id = rid();
  let [s, io] = await get("io?id=" + id);
  ok(s === 200 && io.punti === 20, `nuovo spettatore: ${s} · ${io.nome} · ${io.punti} punti`);
  ok((await get("io?id=XYZ"))[0] === 400, "codice non valido rifiutato");
  [s] = await post("pronostico", { id, o: "CHN", n: "Cina" });
  ok(s === 200, "pronostico salvato");
  [s, io] = await get("io?id=" + id);
  ok(io.attesa && io.attesa.o === "CHN", "pronostico in attesa: " + JSON.stringify(io.attesa));
  let r;
  [s, r] = await post("intervento", { id, tipo: "sostegno", a: "ITA" });
  ok(s === 400 && /insufficienti/.test(r.errore), "sostegno (30) con 20 punti rifiutato: " + r.errore);
  [s, r] = await post("intervento", { id, tipo: "sabotaggio", a: "3" });
  ok(s === 200 && r.punti === 0, "sabotaggio (20) accettato, punti rimasti " + r.punti);
  [s, r] = await post("intervento", { id, tipo: "sabotaggio", a: "4" });
  ok(s === 400, "secondo intervento rifiutato: " + r.errore);
  [s, r] = await post("intervento", { id, tipo: "boh", a: "ITA" });
  ok(s === 400, "tipo inventato rifiutato");
  [s, r] = await post("intervento", { id, tipo: "sostegno", a: "<script>" });
  ok(s === 400, "bersaglio strano rifiutato");
  [s, r] = await get("coda");
  ok(s === 200 && r.coda.some((x) => x.tipo === "sabotaggio" && x.a === "3"), "coda per l'episodio: " + JSON.stringify(r.coda.slice(-2)));
  [s, r] = await get("classifica");
  ok(s === 200 && Array.isArray(r.classifica), "classifica: " + r.classifica.length + " spettatori");
  // limite di codici nuovi dalla stessa rete
  let rifiutati = 0;
  for (let i = 0; i < 6; i++) { const [st] = await get("io?id=" + rid()); if (st === 429) rifiutati++; }
  ok(rifiutati > 0, `codici nuovi oltre il limite rifiutati: ${rifiutati}`);
  console.log(errori ? `${errori} prove fallite` : "tutte le prove superate");
})();
