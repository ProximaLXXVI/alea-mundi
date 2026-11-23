// Prova delle funzioni degli spettatori (functions/api) senza Cloudflare: un D1 finto sopra SQLite di Node (node:sqlite,
// Node 22+), ultimo.json finto e GitHub finto. Copre il giro completo di un turno: profilo e bonus, pronostico e sua
// valutazione, interventi eseguiti, piano coordinato, acceleratore, paese adottato (dividendo e missioni), influenza e
// classifica (Andrea 23/11: "procedi con tutto"; le funzioni col database prima si provavano solo dal vivo).
// Uso: node build/test-api-locale.mjs
import { DatabaseSync } from "node:sqlite";
import { onRequest } from "../functions/api/[[path]].js";
import INT from "../server/interventi.js";
import { caricaMotore } from "../server/motore.js";

const sql = new DatabaseSync(":memory:");
function stmt(q, args = []) {
  const norm = (v) => (v === undefined ? null : typeof v === "boolean" ? Number(v) : v);
  return {
    bind: (...a) => stmt(q, a.map(norm)),
    first: async () => sql.prepare(q).get(...args) || null,
    all: async () => ({ results: sql.prepare(q).all(...args) }),
    run: async () => { const r = sql.prepare(q).run(...args); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; },
  };
}
const DB = { prepare: (q) => stmt(q), batch: async (l) => Promise.all(l.map((s) => s.run())) };

// turno finto: due imperi, crescite degli ultimi turni, mappa
let U = { id: "S1E010", stagione: 1, round: 10, live: true, at: new Date(Date.now() - 20 * 60e3).toISOString(), prossimo: new Date(Date.now() + 10 * 60e3).toISOString(),
  crescita: {}, crescite: {}, quote: { FRA: { t: 30 }, DEU: { t: 20 } }, mappa: { FRA: "FRA", ITA: "FRA", DEU: "DEU" }, interventi: [], scartati: [], attacchi: [] };
const ASSETS = { fetch: async (r) => (new URL(r.url).pathname === "/dati/ultimo.json" ? new Response(JSON.stringify(U)) : new Response("", { status: 404 })) };
let dispatch = 0;
const fetch0 = globalThis.fetch;
globalThis.fetch = async (url, o) => { if (String(url).includes("api.github.com")) { dispatch++; return new Response(null, { status: 204 }); } return fetch0(url, o); };
const env = { DB, ASSETS, GH_TOKEN: "finto" };

let ip = 0;
async function api(path, body) {
  const url = "https://aleamundi.test/api/" + path;
  const request = new Request(url, body ? { method: "POST", headers: { "content-type": "application/json", "CF-Connecting-IP": "10.0.0." + (++ip % 250) }, body: JSON.stringify(body) } : { headers: { "CF-Connecting-IP": "10.0.0." + (++ip % 250) } });
  const r = await onRequest({ request, env, params: { path: path.split("?")[0].split("/") } });
  return [r.status, await r.json()];
}
let errori = 0;
const ok = (c, m) => { console.log((c ? "ok   " : "NO   ") + m); if (!c) errori++; };
const rid = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");

const A = rid(), Bb = rid(), C = rid();
let [s, io] = await api("io?id=" + A);
ok(s === 200 && io.punti >= 1000, `profilo nuovo: ${io.punti} punti, influenza ${io.influenza}`);
await api("io?id=" + Bb); await api("io?id=" + C);

// pronostico su FRA, poi il turno dopo FRA cresce di più
[s] = await api("pronostico", { id: A, o: "FRA", n: "Francia" });
ok(s === 200, "pronostico salvato");
// intervento singolo
let r;
[s, r] = await api("intervento", { id: Bb, tipo: "sostegno", a: "DEU" });
ok(s === 200, "intervento accettato: " + (r.errore || r.punti));
[s, r] = await api("intervento", { id: A, tipo: "spedizione", a: "MLI" });
const puntiSped = r.punti;
ok(s === 200, "spedizione in coda: " + (r.errore || r.punti));
// piano coordinato aperto da C, completato da A
[s, r] = await api("piano", { id: C, a: "DEU", tipi: ["crisi", "golpe"], quota: 300 });
ok(s === 200 && r.ok, "piano aperto: " + JSON.stringify(r).slice(0, 120));
let [, pj] = await api("piani");
const piano = pj.piani && pj.piani[0];
ok(piano && piano.stato === "aperto", "piano da finanziare: " + (piano && `${piano.raccolti}/${piano.costo}`));
[s, r] = await api("quota", { id: A, n: piano.n, punti: piano.costo - piano.raccolti });
ok(s === 200, "quota che completa il piano: " + (r.errore || "ok"));
[, pj] = await api("piani");
ok(pj.piani.some((p) => p.n === piano.n && p.stato !== "aperto"), "piano partito");
let [, coda] = await api("coda");
ok(coda.coda.filter((x) => x.piano === piano.n).length === 2 && coda.coda.some((x) => x.tipo === "sostegno"), "coda: " + coda.coda.map((x) => x.tipo + (x.piano ? "*" : "")).join(", "));

// acceleratore: 300 punti da due spettatori, poi parte (GitHub finto)
let [, acc] = await api("accelera");
ok(acc.attivo, "acceleratore attivo");
[s, r] = await api("accelera", { id: Bb, punti: 100 });
ok(s === 200 && r.messi === 100, "100 punti nel salvadanaio");
[s, r] = await api("accelera", { id: C, punti: 500 });
ok(s === 200 && r.messi === 200 && r.acc.stato === "avviato" && dispatch === 1, `riempito e avviato (dispatch ${dispatch}): ${r.acc.stato}`);

// paese adottato
[s, r] = await api("paese", { id: Bb, paese: "ITA" });
ok(s === 200, "paese adottato");
[s, r] = await api("paese", { id: Bb, paese: "DEU" });
ok(s === 400 && r.attesa, "cambio di paese troppo presto rifiutato");

// turno dopo: FRA +3, eseguiti gli interventi della coda
const ns = coda.coda.map((x) => x.n);
// Andrea 23/11: il nome arriva al motore e l'esito ritorna al profilo.
const sostegno = coda.coda.find((x) => x.tipo === "sostegno");
ok(typeof sostegno.nome === "string" && sostegno.nome.length > 0, "nome dello spettatore in coda");
const esitoSpettatore = "Reazione all'azione di Prova: il governo della Francia ringrazia: stabilità +5";
U = Object.assign({}, U, { id: "S1E011", round: 11, at: new Date().toISOString(), crescita: { FRA: 3, DEU: -1 }, crescite: { S1E011: { FRA: 3, DEU: -1 } }, interventi: ns, esiti: [{ n: sostegno.n, it: esitoSpettatore }], premi: [{ n: coda.coda.find((x) => x.tipo === "spedizione").n, punti: 250 }] });
const pA0 = (await api("io?id=" + A))[1]; // prima lettura: paga pronostico, interventi e premio
ok(pA0.punti >= 250 + 100, "spedizione trovata: +250 (punti " + pA0.punti + ")");
ok(pA0.esito && pA0.esito.giusto, "pronostico giusto: " + JSON.stringify(pA0.esito));
[s, io] = await api("io?id=" + A);
ok(io.punti === pA0.punti, "premi pagati una volta sola");
const [, ioB] = await api("io?id=" + Bb), [, ioC] = await api("io?id=" + C);
const iv = ioB.interventi.find((x) => x.n === sostegno.n);
ok(iv && iv.stato === "eseguito" && iv.esito === esitoSpettatore, "esito salvato e restituito da /io");
ok(ioB.adozione && ioB.adozione.dividendo === 45, "dividendo del paese adottato (ITA nell'impero FRA, +3): " + (ioB.adozione && ioB.adozione.dividendo));
ok(ioB.adozione && ioB.adozione.nuove.includes("conquiste"), "missione conquiste fatta: " + (ioB.adozione && ioB.adozione.nuove));
console.log(`     influenza: A ${io.influenza} · B ${ioB.influenza} · C ${ioC.influenza}`);
ok(io.influenza === 10 + 4 + 5 + 8, "A: pronostico 10 + piano 4 + spedizione eseguita 5 e trovata 8 = " + io.influenza);
ok(ioB.influenza === 5 + 3 + 3 * ioB.adozione.nuove.length, "B: intervento 5 + acceleratore 3 + missioni = " + ioB.influenza);
ok(ioC.influenza === 4 + 3, "C: piano 4 + acceleratore 3 = " + ioC.influenza);
[, r] = await api("classifica");
ok(r.classifica[0].influenza >= r.classifica[1].influenza && r.classifica.length === 3, "classifica per influenza: " + r.classifica.map((x) => `${x.nome} ${x.influenza}`).join(" · "));
ok(io.posto >= 1 && io.posto <= 3, "posto in classifica: " + io.posto);
// la seconda lettura non paga due volte
const [, ioB2] = await api("io?id=" + Bb);
ok(ioB2.punti === ioB.punti && ioB2.influenza === ioB.influenza, "niente doppio incasso");
// Andrea 23/11: convalida delle mosse, addebito unico e risoluzione del volo con due spettatori.
const volo = { r: U.round, da: "FRA", a: "DEU", o: "FRA", alternative: ["ITA", "FRA"], arriva: new Date(Date.now() + 60e3).toISOString() };
U.viaggi = [volo];
const chiave = INT.idVolo(volo);
const mosse = ["prudente", "bilanciata", "audace"];
const devia = { id: A, tipo: "deviazione", volo: chiave, b: "ITA", mosse };
const protegge = { id: Bb, tipo: "protezione", volo: chiave, mosse };
[s, r] = await api("intervento", { ...devia, b: "USA" });
ok(s === 400 && r.codice === "mosse", "destinazione estranea rifiutata");
[s, r] = await api("intervento", { ...devia, mosse: ["audace"] });
ok(s === 400 && r.codice === "mosse", "tre mosse verificate dal server");
const tentativi = await Promise.all([api("intervento", devia), api("intervento", devia)]);
ok(tentativi.map(([stato]) => stato).sort().join() === "200,409", "doppio invio: una sola azione in coda");
[s, r] = await api("intervento", protegge);
ok(s === 200 && r.ok, "protezione dello stesso volo accettata per un altro profilo");
const profiloVolo = (await api("io?id=" + A))[1];
ok(profiloVolo.punti === io.punti - INT.TIPI.deviazione.costo, "addebito della deviazione una sola volta");
ok(profiloVolo.interventi.find((x) => x.volo === chiave)?.stato === "coda", "il profilo distingue il volo in coda");
const codaVolo = (await api("coda"))[1].coda.filter((x) => x.volo?.id === chiave);
ok(codaVolo.length === 2 && codaVolo.every((x) => x.volo.mosse.join() === mosse.join()), "mosse della scheda trasmesse al motore");
const G = caricaMotore();
G.newGame("storia");
G.state.round = U.round;
G.state.viaggi = [{ ...volo }];
let esitiVolo, attacchiVolo;
const casuale = Math.random;
try {
  Math.random = () => 0;
  esitiVolo = INT.applica(G, codaVolo);
  attacchiVolo = INT.risolviAttacchi(G, [{ n: 999, tipo: "attentato", a: volo.a, da: volo.da, att: 1000 }]);
} finally { Math.random = casuale; }
ok(esitiVolo.esiti[0]?.it.includes("scorta rinforzata"), "la protezione si risolve prima della deviazione");
ok(attacchiVolo.risolti[0]?.esito === "fermo", "la deviazione rende inutilizzabile il bersaglio originale");
G.state.round++;
const rotta = INT.pianificaViaggi(G, new Date())[0];
ok(rotta?.scopo === "deviazione" && rotta.a === "ITA" && rotta.da === "FRA", "rotta aggiornata per il globo del turno successivo");
U = { ...U, id: "S1E012", round: G.state.round, viaggi: [rotta], interventi: esitiVolo.eseguiti, esiti: esitiVolo.esiti };
const dopoVolo = (await api("io?id=" + A))[1];
ok(dopoVolo.interventi.find((x) => x.volo === chiave)?.esito?.includes("deviato"), "l'esito del volo ritorna al profilo");
[s, r] = await api("intervento", { ...devia, volo: INT.idVolo(rotta) });
ok(s === 400 && r.codice === "volo_chiuso", "rotta deviata già conclusa per gli interventi");

console.log(errori ? `\n${errori} prove non riuscite` : "\ntutto ok");
process.exit(errori ? 1 : 0);
