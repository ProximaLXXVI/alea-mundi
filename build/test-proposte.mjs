// Prova API delle alleanze del Live con dati locali e orologio controllato.
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import { onRequest } from "../functions/api/[[path]].js";
import { caricaMotore } from "../server/motore.js";
import PROP from "../server/proposte.js";
import DIR from "../server/diretta.js";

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
const DB = { prepare: (q) => stmt(q), batch: async (l) => { const out = []; for (const s of l) out.push(await s.run()); return out; } };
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
const id = "c".repeat(32);
await api("io?id=" + id);
sql.prepare("UPDATE giocatori SET punti = 500 WHERE id = ?").run(id);
const da = Object.keys(U.dip.o).find((o) => U.dip.o[o].v.filter((q) => !U.dip.o[o].a.includes(q)).length >= 3);
const invitati = U.dip.o[da].v.filter((o) => !U.dip.o[da].a.includes(o)).slice(0, 3);
for (const o of invitati.slice(0, 2)) {
  delete G.state.dip[G.rkey(da, o)];
  U.dip.o[o].i = U.dip.o[da].i;
  U.dip.o[o].w = [];
  U.dip.o[o].c = "conq";
}
U.dip.o[da].w = [invitati[2]];
G.setRel(da, invitati[2], { t: "war", n: 0, s: {} });
U.diretta = { classica: { passo: DIR.CADENZA_LIVE / DIR.SLOT } };

const corpo = { id, chiave: "prova-inviti-0001", tipo: "alleanza", da: G.capital(da), invitati: invitati.map((o) => G.capital(o)) };
const [s1, r1] = await api("proposta", corpo);
assert.equal(s1, 200, r1.errore);
assert.deepEqual(r1.proposta.invitati.map((x) => x.stato), ["attesa", "attesa", "attesa"]);
const [, r2] = await api("proposta", corpo);
assert.equal(r2.ripetuta, true);
assert.equal(r2.proposta.n, r1.proposta.n);
assert.equal(sql.prepare("SELECT punti FROM giocatori WHERE id = ?").get(id).punti, 500 - PROP.costo("alleanza", 3));
assert.equal((await api("proposta", { ...corpo, tipo: "coalizione", chiave: "prova-chiusa-001" }))[0], 400);
const lontano = Object.keys(U.dip.o).find((o) => o !== da && !U.dip.o[da].v.includes(o));
assert.equal((await api("proposta", { ...corpo, chiave: "prova-lontano-01", invitati: [G.capital(lontano)] }))[0], 409);
console.log("Tre inviti in attesa, costo crescente, un solo addebito e rifiuto dei paesi non confinanti.");

ora += DIR.CADENZA_LIVE;
const [, dopo] = await api("proposte?id=" + id);
const risposta = dopo.proposte[0];
assert.ok(risposta.invitati.every((x) => x.stato !== "attesa" && x.motivo));
assert.equal(risposta.invitati[2].motivo, "Guerra con il proponente");
const alleato = risposta.invitati.find((x) => x.stato === "si")?.o;
assert.ok(alleato, JSON.stringify(risposta));
const [st, fine] = await api("proposta", { id, chiave: "prova-rompi-0001", tipo: "interrompi", da: corpo.da, invitati: [G.capital(alleato)] });
assert.equal(st, 200, fine.errore);
const [, opzioni] = await api("proposte/vicini?o=" + da);
assert.ok(!opzioni.alleati.includes(alleato), "rottura visibile subito via API");
const [, coda] = await api("proposte/coda");
const risolto = PROP.risolvi(G, coda.coda);
assert.ok(!G.allies(da).includes(alleato), "alleanza sciolta nel motore");
assert.ok(risolto.eventi.some((x) => x.text.includes("Alleanza interrotta")));
assert.ok(!G.allies(invitati[0]).includes(invitati[1]), "gli invitati non si alleano tra loro");
console.log("Risposte e motivi per tutti, rifiuto del paese in guerra, rottura immediata e applicazione al mondo.");
