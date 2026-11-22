// Prova dei punti di partenza (5000), del regalo una tantum ai giocatori già iscritti (+5000, una volta sola) e
// delle 3 azioni in attesa per episodio (Andrea 22/11). L'API gira in Node con SQLite al posto di D1.
// Uso: node build/test-regalo.mjs
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATI = fs.mkdtempSync(path.join(os.tmpdir(), "alea-regalo-"));
execFileSync(process.execPath, [path.join(ROOT, "server/episodio.js"), "--dati", DATI, "--live", "--round", "1", "--solo-ultimo"], { encoding: "utf8" });

const db = new DatabaseSync(":memory:");
const stmt = (sql, args = []) => ({
  bind: (...a) => stmt(sql, a),
  first: async () => db.prepare(sql).get(...args) ?? null,
  all: async () => ({ results: db.prepare(sql).all(...args) }),
  run: async () => { const r = db.prepare(sql).run(...args); return { meta: { changes: Number(r.changes) } }; },
});
const DB = { prepare: (sql) => stmt(sql), batch: async (l) => { for (const s of l) await s.run(); } };
const ASSETS = { fetch: async (req) => { const f = path.join(DATI, new URL(req.url).pathname.replace(/^\/dati\//, "")); return fs.existsSync(f) ? new Response(fs.readFileSync(f)) : new Response("no", { status: 404 }); } };
const api = async (q) => (await import(pathToFileURL(path.join(ROOT, "functions/api/[[path]].js")).href + q)).onRequest;
const call = async (on, via, body, qs = "") => {
  const request = new Request("http://x/api/" + via + qs, body ? { method: "POST", body: JSON.stringify(body) } : {});
  return (await on({ request, env: { DB, ASSETS }, params: { path: via.split("/") } })).json();
};
const rid = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
let errori = 0;
const ok = (c, t) => { console.log((c ? "ok   " : "NO   ") + t); if (!c) errori++; };
const punti = (id) => db.prepare("SELECT punti FROM giocatori WHERE id = ?").get(id).punti;

// archivio com'era prima: due giocatori già iscritti
db.prepare("CREATE TABLE giocatori (id TEXT PRIMARY KEY, punti INTEGER NOT NULL, giuste INTEGER NOT NULL DEFAULT 0, serie INTEGER NOT NULL DEFAULT 0, creato TEXT NOT NULL, ip TEXT)").run();
const A = rid(), B = rid(), C = rid();
db.prepare("INSERT INTO giocatori (id, punti, creato) VALUES (?, 20, '2026-11-18T10:00:00.000Z'), (?, 7620, '2026-11-17T10:00:00.000Z')").run(A, B);

const on1 = await api("?v=1");
await call(on1, "io", null, "?id=" + C); // primo accesso dopo il rilascio: nuovo giocatore
ok(punti(A) === 5020 && punti(B) === 12620, `regalo ai già iscritti: ${punti(A)} e ${punti(B)} (attesi 5020 e 12620)`);
ok(punti(C) === 5000, `nuovo giocatore parte con ${punti(C)} punti (attesi 5000)`);

const on2 = await api("?v=2"); // altra istanza del server: il regalo non si ripete
await call(on2, "io", null, "?id=" + rid());
ok(punti(A) === 5020 && punti(B) === 12620 && punti(C) === 5000, "il regalo non si ripete su un'altra istanza");

// 3 azioni in attesa per episodio, la quarta no
for (let i = 1; i <= 3; i++) { const r = await call(on2, "intervento", { id: C, tipo: "sabotaggio", a: "ITA" }); ok(r.ok, `azione ${i} accettata`); }
const r4 = await call(on2, "intervento", { id: C, tipo: "sabotaggio", a: "FRA" });
ok(!r4.ok && /3 interventi/.test(r4.errore || ""), `quarta azione rifiutata: ${r4.errore}`);

console.log(errori ? `${errori} ERRORI` : "tutto ok");
fs.rmSync(DATI, { recursive: true, force: true });
process.exit(errori ? 1 : 0);
