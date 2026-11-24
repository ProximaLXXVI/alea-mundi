// La diretta veloce va avanti anche con tutti i browser chiusi (Andrea 23/11): nessuna richiesta per 10 minuti, poi il
// server del turno chiede /api/diretta/turno e gli scontri mancanti si risolvono con lo stesso esito che avrebbero avuto
// in diretta (stessa catena ricalcolata qui da zero), compreso un sostegno arrivato mentre il sito era aperto.
// Uso: node build/test-diretta-chiusa.mjs [cartella dati=dati]
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import { onRequest } from "../functions/api/[[path]].js";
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
const DB = { prepare: (q) => stmt(q), batch: async (l) => { for (const s of l) await s.run(); } };
const U = JSON.parse(fs.readFileSync(`${DATI}/ultimo.json`, "utf8"));
U.stagioneFinita = false;
const ASSETS = { fetch: async (r) => (new URL(r.url).pathname === "/dati/ultimo.json" ? new Response(JSON.stringify(U)) : new Response("", { status: 404 })) };
let ora = Math.floor(Date.now() / DIR.SLOT) * DIR.SLOT + 500;
Date.now = () => ora; // orologio finto
async function api(path, body) {
  const request = new Request("https://aleamundi.test/api/" + path, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {});
  const r = await onRequest({ request, env: { DB, ASSETS }, params: { path: path.split("?")[0].split("/") } });
  return r.json();
}
let errori = 0;
const ok = (c, m) => { console.log((c ? "ok   " : "NO   ") + m); if (!c) errori++; };

const id = "d".repeat(32);
await api("io?id=" + id);
const a = await api("diretta?id=" + id);
const k0 = a.scontri.at(-1).k;
const f = a.prossimi[0].k;
const s = await api("diretta/sostegno", { id, f, lato: "a" });
ok(s.ok, "sostegno inviato prima di chiudere il sito");
// tutti i browser chiusi per 10 minuti
ora += 10 * 60e3;
const t = await api("diretta/turno");
const k1 = DIR.slotDi(ora);
ok(t.fino === k1, `il server del turno trova la diretta risolta fino ad adesso (${k1 - k0} scontri recuperati)`);
const righe = sql.prepare("SELECT k, riga FROM diretta ORDER BY k").all().map((x) => JSON.parse(x.riga));
ok(righe.length === k1 - k0 + 1 && righe.every((r, i) => r.k === k0 + i), "nessuno scontro saltato");
// stessa catena ricalcolata da zero: identica
const sost = sql.prepare("SELECT n, f, lato, creato, k FROM diretta_sostegni").all();
const mondo = U.diretta.adj ? { mappa: U.mappa, adj: U.diretta.adj, cap: U.diretta.cap } : null;
let prev = null, uguali = true;
for (const r of righe) {
  const ss = sost.filter((x) => x.creato < DIR.inizio(r.k) && (x.k == null || x.k >= r.k)).map((x) => ({ n: x.n, k: x.f, lato: x.lato }));
  const r2 = DIR.risolvi({ turno: U.id, F: U.diretta.fronti, prev, k: r.k, voti: {}, sostegni: ss, mondo });
  if (JSON.stringify(r2) !== JSON.stringify(r)) uguali = false;
  prev = r2;
}
ok(uguali, "esiti identici a quelli ricalcolati da zero (stesso risultato che in diretta)");
const usato = sost.find((x) => x.n === s.n);
ok(usato && usato.k > k0, `il sostegno è entrato nello scontro ${usato && usato.k} anche a sito chiuso`);
ok(Array.isArray(t.presi) && typeof t.press === "object", `sfondamenti per il turno: ${t.presi.length}`);
const t2 = await api("diretta/turno");
ok(JSON.stringify(t2.presi) === JSON.stringify(t.presi), "seconda richiesta: stesso risultato");
console.log(errori ? `\n${errori} prove fallite` : "\ntutto ok");
process.exit(errori ? 1 : 0);
