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
G.settings.frontiSimultanei = true;
let U = { id: "S01E900", stagione: 1, round: G.state.round, live: true, at: new Date().toISOString(), mappa: G.state.owner, interventi: [], scartati: [], attacchi: [], dip: PROP.datiDiplomazia(G) };
let ora = Date.now();
Date.now = () => ora; // orologio finto: le risposte rapide arrivano allo scontro dopo la conferma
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

// risposte rapide: allo scontro dopo (30 s) ogni governo risponde, senza aspettare il turno
ora += 31000;
const [, dopo] = await api("proposte?id=" + id);
const e0 = dopo.proposte[0];
console.log("risposte:", e0.invitati.map((x) => `${G.name(x.o)}: ${x.stato}${x.motivo ? " (" + x.motivo + ")" : ""}`).join(" · "), "→", e0.stato);
ok(e0.invitati.every((x) => x.stato !== "attesa"), "dopo 30 secondi hanno risposto tutti (niente attesa del turno)");
// altre proposte (altri spettatori) finché una ha almeno un sì e un no: dadi diversi per ogni proposta
let mista = [e0.invitati.some((x) => x.stato === "si") && e0.invitati.some((x) => x.stato === "no") ? e0 : null][0];
for (let i = 0; i < 12 && !mista; i++) {
  const idx = (i + 1).toString(16).padStart(32, "e");
  await api("io?id=" + idx);
  await api("proposta", { ...corpo, id: idx, chiave: "prova-italia-" + (100 + i) });
  ora += 31000;
  const [, l] = await api("proposte?id=" + idx);
  const q = l.proposte[0];
  if (q.invitati.some((x) => x.stato === "si") && q.invitati.some((x) => x.stato === "no")) mista = q;
}
ok(!!mista, "almeno un sì e un no tra gli invitati" + (mista ? ": " + mista.invitati.map((x) => `${G.name(x.o)} ${x.stato}`).join(", ") : ""));
// turno: il motore applica solo le risposte già date (non chiede di nuovo)
const [, coda] = await api("proposte/coda");
const voce = coda.coda.find((x) => mista && x.n === mista.n);
ok(voce && Array.isArray(voce.risposte), "la proposta con risposte è in coda per il turno (da applicare)");
if (voce) {
  const r = PROP.risolvi(G, [voce]);
  const e = r.esiti[0];
  const si = e.invitati.filter((x) => x.stato === "si").map((x) => x.o);
  ok(e.stato === "partita" && si.every((o) => G.allies(e.da).includes(o)), "la coalizione parte con chi ha accettato (alleati di chi propone)");
  ok(r.eventi.length === 1, "notizia della coalizione per il turno: " + (r.eventi[0] && r.eventi[0].text));
  U = { ...U, id: "S01E901", proposte: r.esiti };
}
// uscita e rientro: lo spettatore rilegge le sue proposte
const idM = mista ? (await api("proposte"))[1].proposte.find((x) => x.n === mista.n) : null;
const [, mie] = await api("proposte");
const p = mie.proposte.find((x) => mista && x.n === mista.n);
ok(p && p.stato === "partita" && p.invitati.some((x) => x.stato === "si") && p.invitati.some((x) => x.stato === "no"), "dopo il rientro: stato di ogni invitato visibile");
const [, mie2] = await api("proposte");
ok(JSON.stringify(mie2.proposte.find((x) => x.n === p.n)) === JSON.stringify(p), "seconda lettura identica (esito registrato una volta)");
console.log(errori ? `\n${errori} prove fallite` : "\ntutto ok");
process.exit(errori ? 1 : 0);
