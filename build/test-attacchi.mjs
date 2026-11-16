// Prova delle azioni a tempo (missili) senza Cloudflare: l'API (functions/api) gira in Node con un archivio SQLite
// al posto di D1 e i file del sito al posto di ASSETS; poi il server gioca i turni live leggendo gli attacchi arrivati.
// Uso: node build/test-attacchi.mjs   (crea una partita live di prova in una cartella temporanea)
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATI = fs.mkdtempSync(path.join(os.tmpdir(), "alea-attacchi-"));
const turno = (extra = []) => execFileSync(process.execPath, [path.join(ROOT, "server/episodio.js"), "--dati", DATI, "--live", "--round", "1", "--solo-ultimo", ...extra], { encoding: "utf8" }).trim().split("\n").pop();

// D1 finto: prepare → bind → first / all / run, batch
const db = new DatabaseSync(":memory:");
const stmt = (sql, args = []) => ({
  bind: (...a) => stmt(sql, a),
  first: async () => db.prepare(sql).get(...args) ?? null,
  all: async () => ({ results: db.prepare(sql).all(...args) }),
  run: async () => { const r = db.prepare(sql).run(...args); return { meta: { changes: Number(r.changes) } }; },
});
const DB = { prepare: (sql) => stmt(sql), batch: async (l) => { for (const s of l) await s.run(); } };
const ASSETS = { fetch: async (req) => { const f = path.join(DATI, new URL(req.url).pathname.replace(/^\/dati\//, "")); return fs.existsSync(f) ? new Response(fs.readFileSync(f)) : new Response("no", { status: 404 }); } };
const { onRequest } = await import(pathToFileURL(path.join(ROOT, "functions/api/[[path]].js")).href);
const call = async (via, body, qs = "") => {
  const request = new Request("http://x/api/" + via + qs, body ? { method: "POST", body: JSON.stringify(body) } : {});
  const r = await onRequest({ request, env: { DB, ASSETS }, params: { path: via.split("/") } });
  return r.json();
};
const rid = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
let errori = 0;
const ok = (c, t) => { console.log((c ? "ok   " : "NO   ") + t); if (!c) errori++; };

console.log("turno 1:", turno());
const A = rid(), B = rid(), C = rid();
for (const id of [A, B, C]) await call("io", null, "?id=" + id);
db.prepare("UPDATE giocatori SET punti = 200").run();
const u0 = JSON.parse(fs.readFileSync(path.join(DATI, "ultimo.json"), "utf8"));

let r = await call("attacco", { id: A, tipo: "missile", a: "BRA" });
ok(r.ok && r.punti === 160, "lancio del missile sul Brasile (40 punti)");
r = await call("attacco", { id: A, tipo: "missile", a: "ITA" });
ok(!r.ok && /in volo/.test(r.errore), "un solo missile alla volta per spettatore");
r = await call("attacco", { id: B, tipo: "nucleare", a: "ITA" });
ok(!r.ok, "tipo sconosciuto rifiutato");
let v = await call("attacchi");
const n = v.volo[0] && v.volo[0].n;
ok(v.volo.length === 1 && v.volo[0].a === "BRA" && v.volo[0].att === 40 && v.volo[0].dif === 20, "in volo: attacco 40, difesa di base 20");
const atteso = new Date(new Date(u0.prossimo).getTime() + 3 * 30 * 60e3).toISOString();
ok(v.volo[0].quando === atteso, `impatto previsto ${v.volo[0].quando} (tra 4 turni)`);
r = await call("rinforzo", { id: B, n, lato: "dif", punti: 100 });
r = await call("rinforzo", { id: C, n, lato: "dif", punti: 100 });
r = await call("rinforzo", { id: A, n, lato: "att", punti: 10 });
v = await call("attacchi");
ok(v.volo[0].att === 50 && v.volo[0].dif === 220 && v.volo[0].nd === 2 && v.volo[0].na === 1, "difese e rinforzi sommati (att 50, dif 220)");
r = await call("rinforzo", { id: B, n, lato: "dif", punti: 500 });
ok(!r.ok, "rinforzo oltre il massimo rifiutato");

// i turni passano: l'attacco non deve colpire prima del quarto
const coda = path.join(DATI, "attacchi.json");
for (let t = 2; t <= 5; t++) {
  const u = JSON.parse(fs.readFileSync(path.join(DATI, "ultimo.json"), "utf8"));
  const due = await call("attacchi", null, "?impatto=" + u.round);
  fs.writeFileSync(coda, JSON.stringify(due));
  const out = turno(["--attacchi-file", coda]);
  const u2 = JSON.parse(fs.readFileSync(path.join(DATI, "ultimo.json"), "utf8"));
  console.log(`turno ${t}:`, out, "· risolti:", JSON.stringify(u2.attacchi));
  if (t < 5) ok(!u2.attacchi.length, `turno ${t}: il missile è ancora in volo`);
  else {
    ok(u2.attacchi.length === 1 && ["colpito", "intercettato"].includes(u2.attacchi[0].esito), `turno ${t}: impatto risolto (${u2.attacchi[0] && u2.attacchi[0].esito}, probabilità ${u2.attacchi[0] && u2.attacchi[0].p}%)`);
    const ep = JSON.parse(fs.readFileSync(path.join(DATI, u2.file), "utf8"));
    const ev = ep.passi.find((p) => p.k === "spettatori");
    ok(ev && ev.eventi.some((e) => /^(Impatto|Intercettato)/.test(e.text)), "notizia in onda: " + (ev && ev.eventi.map((e) => e.text).join(" | ")));
  }
}
v = await call("attacchi");
ok(!v.volo.length && v.esiti.length === 1, "dopo l'impatto: niente in volo, esito nell'elenco");
r = await call("attacco", { id: A, tipo: "missile", a: "ITA" });
ok(r.ok, "dopo l'impatto si può lanciare di nuovo");
console.log(errori ? `${errori} ERRORI` : "tutto ok");
fs.rmSync(DATI, { recursive: true, force: true });
process.exit(errori ? 1 : 0);
