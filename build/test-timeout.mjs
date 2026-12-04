// Prova dei timeout per giocatore del Live (Andrea 03/12): 1 round = 1 battaglia (3 minuti).
// Uso: node build/test-timeout.mjs (nessun server da accendere: D1 finto su SQLite di Node)
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { onRequest } from "../functions/api/[[path]].js";
import LANCI from "../server/lanci.js";
import INT from "../server/interventi.js";
import DIR from "../server/diretta.js";
import { caricaMotore } from "../server/motore.js";

const sql = new DatabaseSync(":memory:");
function stmt(q, args = []) {
  const esegui = () => {
    const r = sql.prepare(q).run(...args);
    return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
  };
  return {
    bind: (...v) => stmt(q, v.map((a) => a ?? null)),
    first: async () => sql.prepare(q).get(...args) || null,
    all: async () => ({ results: sql.prepare(q).all(...args) }),
    run: async () => esegui(),
    esegui,
  };
}
const DB = { prepare: (q) => stmt(q), batch: async (l) => {
  sql.exec("BEGIN");
  try { const r = l.map((p) => p.esegui()); sql.exec("COMMIT"); return r; }
  catch (e) { sql.exec("ROLLBACK"); throw e; }
} };
const ora0 = Date.parse("2026-11-23T18:00:00Z");
let ora = ora0;
const originale = Date.now;
Date.now = () => ora;
const U = { id: "S01E010", file: "episodi/S01E010.json", stagione: 1, round: 10, live: true, prossimo: new Date(ora0 + 1800000).toISOString(),
  mappa: { ITA: "ITA", FRA: "FRA", USA: "USA", DEU: "DEU" }, interventi: [], scartati: [], attacchi: [] };
const stato = { owner: U.mappa, lead: { ITA: { c: "conq" }, USA: { c: "paci" }, DEU: { c: "paci" } } };
const ASSETS = { fetch: async (r) => {
  const p = new URL(r.url).pathname;
  if (p === "/dati/ultimo.json") return Response.json(U);
  return p === "/dati/" + U.file ? Response.json({ inizio: stato, passi: [] }) : new Response(null, { status: 404 });
} };
const env = { DB, ASSETS };
const A = "a".repeat(32), B = "b".repeat(32), C = "c".repeat(32);
let ip = 0;
async function api(path, body) {
  const request = new Request("https://alea.test/api/" + path, {
    method: body ? "POST" : "GET",
    headers: { "content-type": "application/json", "CF-Connecting-IP": "10.0.0." + (++ip) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const response = await onRequest({ request, env, params: { path: path.split("?")[0].split("/") } });
  return [response.status, await response.json()];
}
async function get(path, body) {
  const [status, data] = await api(path, body);
  assert.equal(status, 200, JSON.stringify(data));
  return data;
}
const punti = (id) => sql.prepare("SELECT punti FROM giocatori WHERE id = ?").get(id).punti;
const G = caricaMotore();
G.newGame("storia");
U.at = new Date(ora0).toISOString();
U.diretta = {
  cadenza: DIR.CADENZA_LIVE, cap: {},
  adj: { USA: ["FRA"], FRA: ["USA", "DEU"], DEU: ["FRA", "ITA"], ITA: ["DEU"] },
  classica: { passo: DIR.PASSO_LIVE, stagione: "S01", patti: ["FRA|USA", "DEU|FRA", "DEU|ITA"],
    potenze: Object.fromEntries(Object.keys(U.mappa).map((o) => [o, { n: o, ma: 1, md: 1, stab: 65 }])) },
};

const R = DIR.CADENZA_LIVE;
const T = async (id) => (await get("io?id=" + id)).timeout;
try {
  for (const id of [A, B, C]) await get("io?id=" + id);
  await get("diretta");
  sql.prepare("UPDATE giocatori SET punti = 50000").run();
  const t0 = await T(A);
  for (const k of ["sostegno", "disordini", "guerra", "nucleare", "contraerea", "alleanza", "interrompi"]) assert.equal(t0[k].pronta, true, k);

  // Sostegno: 10 round per giocatore, non tocca gli altri giocatori né le altre azioni
  await get("intervento", { id: A, tipo: "potenziamento", a: "FRA", monete: 300 });
  const prima = punti(A);
  const [s, no] = await api("intervento", { id: A, tipo: "potenziamento", a: "FRA", monete: 300 });
  assert.equal(s, 409); assert.equal(no.codice, "attesa"); assert.equal(punti(A), prima, "niente addebito se in attesa");
  let t = await T(A);
  assert.equal(t.sostegno.pronta, false); assert.ok(t.sostegno.prontaTra >= 9 && t.sostegno.prontaTra <= 10, JSON.stringify(t.sostegno));
  assert.equal(t.disordini.pronta, true);
  await get("intervento", { id: B, tipo: "potenziamento", a: "FRA", monete: 300 });
  await get("intervento", { id: A, tipo: "crisi", a: "FRA" });
  assert.equal((await api("intervento", { id: A, tipo: "crisi", a: "FRA" }))[0], 409);
  ora += 11 * R;
  t = await T(A);
  assert.equal(t.sostegno.pronta, true); assert.equal(t.disordini.pronta, true);
  await get("intervento", { id: A, tipo: "potenziamento", a: "FRA", monete: 300 });
  console.log("Sostegno e Disordini: 10 round per giocatore, nessun addebito se in attesa, gli altri giocatori liberi.");

  // Nucleare: uno al giorno (giorno italiano), al massimo 7 a stagione
  const volo = await get("lanci", { id: C, tipo: "nucleare", da: "USA", a: "FRA" });
  const [sn, nn] = await api("lanci", { id: C, tipo: "nucleare", da: "USA", a: "DEU" });
  assert.equal(sn, 409, JSON.stringify(nn)); assert.equal(nn.codice, "attesa");
  t = await T(C);
  assert.equal(t.nucleare.pronta, false); assert.equal(t.nucleare.motivo, "giorno"); assert.ok(t.nucleare.prontaTra >= 1);
  // Contraerea: 20 round
  await get("lanci/contraerea", { id: B, n: volo.n });
  assert.deepEqual(await get("lanci/contraerea", { id: B, n: volo.n }), { ok: true, n: volo.n, ripetuto: true });
  t = await T(B);
  assert.equal(t.contraerea.pronta, false); assert.ok(t.contraerea.prontaTra >= 19 && t.contraerea.prontaTra <= 20);
  // giorno dopo: il nucleare torna disponibile; 7 a stagione
  sql.prepare("INSERT INTO lanci_live (id,tipo,da,a,bersaglio,stagione,capo,parte,stato,costo,base,scudoFino,att,dif,premio,inflR,inflC,fonte) SELECT id,tipo,da,a,bersaglio,stagione,capo,parte - ?,stato,costo,base,scudoFino,att,dif,premio,inflR,inflC,fonte FROM lanci_live WHERE n = ?").run(86400e3, volo.n);
  ora += 86400e3;
  t = await T(C);
  assert.equal(t.nucleare.pronta, true, JSON.stringify(t.nucleare)); assert.equal(t.nucleare.usati, 2);
  for (let i = 0; i < 5; i++) sql.prepare("INSERT INTO lanci_live (id,tipo,da,a,bersaglio,stagione,capo,parte,stato,costo,base,scudoFino,att,dif,premio,inflR,inflC,fonte) SELECT id,tipo,da,a,bersaglio,stagione,capo,parte - ?,'colpito',costo,base,scudoFino,att,dif,premio,inflR,inflC,fonte FROM lanci_live WHERE n = ?").run((i + 2) * 86400e3, volo.n);
  t = await T(C);
  assert.equal(t.nucleare.pronta, false); assert.equal(t.nucleare.motivo, "stagione"); assert.equal(t.nucleare.usati, 7);
  assert.equal((await api("lanci", { id: C, tipo: "nucleare", da: "USA", a: "DEU" }))[1].codice, "attesa");
  console.log("Nucleare: uno al giorno e 7 a stagione. Contraerea: 20 round, ripetizione della stessa richiesta accettata.");

  // Guerra, alleanza e interrompi: letti dalle loro tabelle
  const adesso = new Date(ora).toISOString();
  sql.prepare("INSERT INTO interventi (id, ep, tipo, a, b, stato, creato) VALUES (?, ?, 'guerra', 'USA', 'FRA', 'coda', ?)").run(A, U.id, adesso);
  sql.prepare("CREATE TABLE IF NOT EXISTS proposte (n INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL, chiave TEXT NOT NULL UNIQUE, tipo TEXT NOT NULL, da TEXT NOT NULL, invitati TEXT NOT NULL, costo INTEGER NOT NULL, stato TEXT NOT NULL, ep TEXT NOT NULL, creato TEXT NOT NULL, applicata INTEGER NOT NULL DEFAULT 0)").run();
  sql.prepare("INSERT INTO proposte (id, chiave, tipo, da, invitati, costo, stato, ep, creato) VALUES (?, 'k1234567', 'alleanza', 'FRA', '[]', 50, 'attesa', ?, ?)").run(A, U.id, adesso);
  t = await T(A);
  assert.equal(t.guerra.prontaTra, 5); assert.equal(t.alleanza.prontaTra, 5); assert.equal(t.interrompi.pronta, true);
  ora += 5 * R;
  t = await T(A);
  assert.equal(t.guerra.pronta, true); assert.equal(t.alleanza.pronta, true);
  console.log("Guerra immediata e Proponi alleanza: 5 round.");

  // Stagione nuova: tutto disponibile
  Object.assign(U, { id: "S02E001", stagione: 2 }); U.diretta.classica.stagione = "S02";
  for (const id of [A, B, C]) { t = await T(id); assert.ok(Object.values(t).every((x) => x.pronta), id + " " + JSON.stringify(t)); }
  console.log("A inizio stagione tutti i timeout ripartono da zero.");
} finally {
  Date.now = originale;
}
