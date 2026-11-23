// Prova dell'invito multiplo (Andrea 23/11): tocco l'Italia, invito Germania, Francia, Svizzera e Austria, confermo una volta.
// Un addebito anche ripetendo la richiesta (errore di rete), risposte al turno dopo (motore vero sullo stato della partita),
// almeno un sì e un no, risposte ritrovate dopo "uscita e rientro" (nuova lettura dall'API).
// Uso: node build/test-proposte.mjs [cartella dati=dati]
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import { onRequest } from "../functions/api/[[path]].js";
import { caricaMotore } from "../server/motore.js";
import PROP from "../server/proposte.js";

const DATI = process.argv[2] || "dati";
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
const DB = { prepare: (q) => stmt(q), batch: async (l) => { for (const s of l) await s.run(); } };
const G = caricaMotore();
const partita = JSON.parse(fs.readFileSync(`${DATI}/stato.json`, "utf8"));
G.state = partita.state; G.buildAdj();
let U = { id: "S01E900", stagione: 1, round: G.state.round, live: true, at: new Date().toISOString(), mappa: G.state.owner, interventi: [], scartati: [], attacchi: [] };
const ASSETS = { fetch: async (r) => (new URL(r.url).pathname === "/dati/ultimo.json" ? new Response(JSON.stringify(U)) : new Response("", { status: 404 })) };
const env = { DB, ASSETS };
async function api(path, body) {
  const request = new Request("https://aleamundi.test/api/" + path, body ? { method: "POST", headers: { "content-type": "application/json", "CF-Connecting-IP": "10.0.0.9" }, body: JSON.stringify(body) } : {});
  const r = await onRequest({ request, env, params: { path: path.split("?")[0].split("/") } });
  return [r.status, await r.json()];
}
let errori = 0;
const ok = (c, m) => { console.log((c ? "ok   " : "NO   ") + m); if (!c) errori++; };

const id = "c".repeat(32);
const [, io0] = await api("io?id=" + id);
const p0 = io0.punti;
const own = G.state.owner;
const invitati = ["DEU", "FRA", "CHE", "AUT"];
console.log("chi possiede i territori:", ["ITA", ...invitati].map((t) => `${t}→${G.name(own[t])}`).join(", "));
const corpo = { id, chiave: "prova-italia-0001", tipo: "coalizione", da: "ITA", invitati };
const [s1, r1] = await api("proposta", corpo);
const [s2, r2] = await api("proposta", corpo); // la stessa richiesta ripetuta (errore di rete)
const [, io1] = await api("io?id=" + id);
const nInv = r1.proposta ? r1.proposta.invitati.length : 0;
ok(s1 === 200 && r1.ok && nInv >= 1, `proposta accettata con ${nInv} invitati (imperi distinti da chi propone)`);
ok(s2 === 200 && r2.ripetuta && r2.proposta.n === r1.proposta.n, "richiesta ripetuta: stessa proposta, niente doppione");
ok(p0 - io1.punti === PROP.costo("coalizione", nInv), `un solo addebito (${p0 - io1.punti} punti)`);
ok(r1.proposta.invitati.every((x) => x.stato === "attesa"), "tutti gli invitati in attesa");

// turno: il server legge la coda e il motore fa rispondere ogni governo; si cerca un turno con almeno un sì e un no
const [, coda] = await api("proposte/coda");
ok(coda.coda.length === 1, "la proposta è in coda per il turno");
let esito = null;
const salvo = JSON.stringify(G.state);
for (let tent = 0; tent < 60 && !esito; tent++) {
  G.state = JSON.parse(salvo); G.buildAdj();
  const r = PROP.risolvi(G, coda.coda);
  const st = r.esiti[0].invitati.map((x) => x.stato);
  if (st.includes("si") && st.includes("no")) esito = r;
}
ok(!!esito, "almeno un sì e un no tra gli invitati");
if (esito) {
  const e = esito.esiti[0];
  console.log("risposte:", e.invitati.map((x) => `${G.name(x.o)}: ${x.stato}${x.motivo ? " (" + x.motivo + ")" : ""}`).join(" · "), "→", e.stato);
  const membri = [e.da, ...e.invitati.filter((x) => x.stato === "si").map((x) => x.o)];
  ok(e.stato === "partita" && membri.slice(1).every((o) => G.allies(e.da).includes(o)), "la coalizione parte con chi ha accettato (alleati di chi propone)");
  ok(esito.eventi.length === 1, "notizia della coalizione per il turno: " + (esito.eventi[0] && esito.eventi[0].text));
  U = { ...U, id: "S01E901", proposte: esito.esiti };
}
// uscita e rientro: lo spettatore rilegge le sue proposte
const [, mie] = await api("proposte?id=" + id);
const p = mie.proposte[0];
ok(p && p.stato === "partita" && p.invitati.some((x) => x.stato === "si") && p.invitati.some((x) => x.stato === "no"), "dopo il rientro: stato di ogni invitato visibile");
const [, mie2] = await api("proposte?id=" + id);
ok(JSON.stringify(mie2.proposte[0]) === JSON.stringify(p), "seconda lettura identica (esito registrato una volta)");
console.log(errori ? `\n${errori} prove fallite` : "\ntutto ok");
process.exit(errori ? 1 : 0);
