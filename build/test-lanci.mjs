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

try {
  for (const id of [A, B, C]) await get("io?id=" + id);
  sql.prepare("UPDATE giocatori SET punti = 5000").run();
  assert.equal((await api("lanci", { id: A, tipo: "missile", da: "USA", a: "FRA" }))[0], 400);
  assert.equal((await api("lanci/scudo", { id: C, o: "FRA" }))[0], 404);

  const attacco = { id: A, tipo: "nucleare", da: "USA", a: "FRA" };
  const volo = await get("lanci", attacco);
  assert.equal(volo.aereo, true);
  assert.equal(volo.stato, "in volo");
  assert.equal(volo.arriva - volo.parte, 300000);
  assert.equal((await get("lanci", attacco)).n, volo.n);
  assert.equal(punti(A), 5000 - INT.ATTACCHI.nucleare.costo);
  assert.equal((await get("lanci")).lanci[0].n, volo.n, "volo visibile anche pubblicamente");
  assert.equal((await api("lanci/difendi", { id: B, n: volo.n, punti: 10 }))[0], 409);
  ora += 90_000;
  const contraerea = { id: B, n: volo.n };
  const due = await Promise.all([api("lanci/contraerea", contraerea), api("lanci/contraerea", { id: C, n: volo.n })]);
  assert.equal(due.filter(([s]) => s === 200).length, 1);
  assert.equal(10000 - punti(B) - punti(C), INT.CONTRAEREA);
  const x = (await get("lanci")).lanci[0];
  assert.equal(x.esito, "intercettato");
  assert.equal(x.abbattuto, ora);
  assert.equal(punti(A), 5000 - INT.ATTACCHI.nucleare.costo / 2);
  assert.deepEqual(LANCI.applicaAlTurno(G, [x], INT).map((e) => e.type), ["difesa"]);
  assert.equal(G.state.owner.FRA, "FRA");
  console.log("Lancio pubblico di 5 minuti, una sola contraerea addebitata, aereo abbattuto senza effetti sulla mappa.");

  const rimasto = await get("lanci", { id: C, tipo: "nucleare", da: "USA", a: "DEU" });
  ora = rimasto.arriva - 1;
  assert.equal((await get("lanci")).lanci.find((l) => l.n === rimasto.n).stato, "in volo");
  ora++;
  assert.equal((await api("lanci/contraerea", { id: A, n: rimasto.n }))[0], 409);
  const y = (await get("lanci")).lanci.find((l) => l.n === rimasto.n);
  assert.equal(y.esito, "colpito");
  const lampo = await get("diretta");
  assert.equal(lampo.presi.DEU, "USA");
  assert.equal(lampo.zoneNucleari.DEU.o, "DEU");
  const contaminata = await api("lanci", { id: A, tipo: "nucleare", da: "DEU", a: "ITA" });
  assert.equal(contaminata[1].codice, "contaminata");
  assert.equal((await api("lanci", { id: A, tipo: "nucleare", da: "USA", a: "DEU" }))[1].codice, "contaminata");
  const z = lampo.zoneNucleari.DEU;
  const primo = DIR.inizio(DIR.prossimoK(DIR.slotDi(y.arriva), { classica: U.diretta.classica }));
  assert.equal((z.fino - primo) / DIR.CADENZA_LIVE, 40);
  assert.equal((z.dannoFino - primo) / DIR.CADENZA_LIVE, 10);
  const scelta = await get("diretta/guerra?o=USA&ta=DEU");
  assert.ok(scelta.vicini.every((v) => v.ta !== "DEU" && v.td !== "DEU"));
  const atterra = LANCI.applicaAlTurno(G, [y], INT);
  assert.equal(atterra[0].type, "nucleare");
  assert.equal(G.state.owner.DEU, "USA");
  assert.equal(G.ostilitaTra("USA", "FRA"), 100);
  assert.deepEqual(G.state.zoneNucleari.DEU, z);
  assert.deepEqual(LANCI.applicaAlTurno(G, [y], INT), []);
  const mondo = { mappa: U.mappa, ...U.diretta };
  for (let k = DIR.slotDi(primo); k < DIR.slotDi(z.fino); k += DIR.PASSO_LIVE) {
    const preview = DIR.anteprimaClassica({ turno: U.id, k, mondo, effetti: { zoneNucleari: { DEU: z }, cambiNucleari: { DEU: "USA" } }, pressioni: [] });
    assert.ok(!preview || ![preview.fronte.ta, preview.fronte.td].includes("DEU"));
  }
  console.log("Scadenza esatta, impatto e conquista, ostilità dei vicini, 10 round di penalità e 40 senza battaglie sulla regione.");

  await get("intervento", { id: A, tipo: "potenziamento", a: "FRA", monete: 300 });
  await get("intervento", { id: B, tipo: "crisi", a: "FRA" });
  assert.equal((await get("diretta")).modifiche.FRA, undefined);
  ora = primo;
  const spinte = (await get("diretta")).modifiche.FRA;
  assert.deepEqual(spinte.map((x) => x.m), [1 + INT.bonusSostegno(300), INT.TIPI.crisi.m]);
  ora = primo + 4 * DIR.CADENZA_LIVE;
  for (let n = 0; n < 3; n++) await get("diretta");
  assert.equal((await get("diretta")).modifiche.FRA.length, 2);
  ora += DIR.CADENZA_LIVE;
  assert.equal((await get("diretta")).modifiche.FRA, undefined);
  console.log("Sostegno e Disordini attivi per cinque battaglie dal prossimo sorteggio.");
} finally {
  Date.now = originale;
}
