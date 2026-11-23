import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { onRequest } from "../functions/api/[[path]].js";
import LANCI from "../server/lanci.js";
import INT from "../server/interventi.js";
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
function prossimoNumero(n) {
  const s = sql.prepare("UPDATE sqlite_sequence SET seq = ? WHERE name = 'lanci_live'").run(n - 1);
  if (!s.changes) sql.prepare("INSERT INTO sqlite_sequence (name, seq) VALUES ('lanci_live', ?)").run(n - 1);
}

try {
  for (const id of [A, B, C]) await get("io?id=" + id);
  sql.prepare("UPDATE giocatori SET punti = 5000").run();
  await get("lanci");
  const esempio = { tipo: "missile", capo: "conq", parte: ora0, arriva: ora0 + 180000, costo: 40, base: 20, bersaglio: "FRA" };
  const scudo = { o: "FRA", creato: ora0, fino: ora0 + 18000000 };
  const n = Array.from({ length: 100 }, (_, i) => i + 1).find((n) =>
    LANCI.partenza({ ...esempio, n }).stato === "attivo" &&
    LANCI.esitoAllaScadenza({ ...esempio, n }, [], []).esito === "colpito" &&
    LANCI.esitoAllaScadenza({ ...esempio, n }, [], [scudo]).esito === "intercettato");
  assert.ok(n);
  prossimoNumero(n);
  const preparato = await get("lanci/scudo", { id: C, o: "FRA" });
  assert.equal(preparato.fino, scudo.fino);
  const attacco = { id: A, tipo: "missile", da: "ITA", a: "FRA" };
  const l = await get("lanci", attacco);
  assert.equal(l.n, n);
  assert.equal(l.stato, "in volo");
  assert.equal(l.arriva - l.parte, 180000);
  assert.equal((await get("lanci", attacco)).n, n);
  assert.equal(punti(A), 4960);

  const difesa = { id: B, n, punti: 10 };
  await get("lanci/difendi", difesa);
  assert.ok((await get("lanci/difendi", difesa)).ripetuto);
  assert.equal(punti(B), 4990);

  // Nessuna richiesta né spettatori tra il lancio e la scadenza.
  ora += 180001;
  const [p, q] = await Promise.all([get("lanci?id=" + A), get("lanci?id=" + A)]);
  const x = p.lanci.find((i) => i.n === n);
  assert.deepEqual(x, q.lanci.find((i) => i.n === n));
  assert.equal(x.esito, "intercettato");
  assert.equal(x.dif, 415); // base ridotta a un quarto (5) + scudo 400 + difesa 10
  assert.equal(punti(B), 5010);
  await get("lanci");
  assert.equal(punti(B), 5010);
  assert.equal((await api("lanci/difendi", { id: C, n, punti: 10 }))[0], 409);
  assert.equal(punti(C), 4200);

  const speciali = Array.from({ length: 250 }, (_, i) => i + n + 1).map((n) =>
    ({ n, ...LANCI.partenza({ n, tipo: "nucleare", capo: "paci", parte: ora }) }));
  const ok = speciali.find((l) => l.stato === "attivo");
  prossimoNumero(ok.n);
  const sp = await get("lanci", { id: A, tipo: "nucleare", da: "USA", a: "DEU" });
  assert.equal(sp.stato, "in volo");
  assert.ok(sp.arriva - sp.parte >= 360000 && sp.arriva - sp.parte <= 480000);
  const no = speciali.find((l) => l.n > ok.n && l.stato === "rifiutato");
  prossimoNumero(no.n);
  const prima = punti(B);
  const rifiuto = await get("lanci", { id: B, tipo: "nucleare", da: "USA", a: "FRA" });
  assert.equal(rifiuto.stato, "rifiutato");
  assert.equal(punti(B), prima);
  await get("lanci");
  assert.equal(punti(B), prima);

  const G = caricaMotore();
  G.newGame("storia");
  assert.equal(LANCI.applicaAlTurno(G, [x], INT)[0].type, "difesa");
  assert.ok(G.atWar("ITA", "FRA"));
  assert.equal(LANCI.applicaAlTurno(G, [x], INT).length, 0);
  console.log("Lanci brevi D1: 3 minuti, browser chiusi, scudo, esito e premi idempotenti, rinforzo scaduto, testata e rifiuto verificati.");
} finally {
  Date.now = originale;
  sql.close();
}
