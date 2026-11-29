// Prova locale del mondo live completo: sito (dist/) + API degli spettatori (functions/api) con un D1 finto su SQLite.
// Il database resta in un file (build/live-locale/d1.sqlite): profili, voti, sostegni e diretta sopravvivono al riavvio.
// Uso: node build/web-build.js --dati dati && node build/live-serve.mjs [porta=8380]
// Node 22+ (node:sqlite). Solo 127.0.0.1.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { onRequest } from "../functions/api/[[path]].js";

const QUI = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(QUI, "..", "dist");
const PORTA = +(process.argv[2] || 8380);
const CART = process.env.ALEA_LIVE_LOCAL_DIR || path.join(QUI, "live-locale");
fs.mkdirSync(CART, { recursive: true });
const sql = new DatabaseSync(path.join(CART, "d1.sqlite"));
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
const TIPI = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".mp3": "audio/mpeg", ".ico": "image/x-icon", ".woff2": "font/woff2" };
function file(p) {
  let f = path.join(DIST, decodeURIComponent(p));
  if (!f.startsWith(DIST)) return null;
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, "index.html");
  return fs.existsSync(f) ? f : null;
}
const ASSETS = { fetch: async (r) => { const f = file(new URL(r.url).pathname); return f ? new Response(fs.readFileSync(f)) : new Response("", { status: 404 }); } };
// GitHub finto (acceleratore): nessun turno parte davvero in locale
const fetch0 = globalThis.fetch;
globalThis.fetch = async (u, o) => (String(u).includes("api.github.com") ? new Response(null, { status: 204 }) : fetch0(u, o));
const env = { DB, ASSETS, GH_TOKEN: "locale" };

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://127.0.0.1:${PORTA}`);
    if (url.pathname.startsWith("/api/")) {
      const body = req.method === "POST" ? await new Promise((ok) => { let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => ok(b)); }) : undefined;
      const request = new Request(url, { method: req.method, headers: { "content-type": "application/json", "CF-Connecting-IP": "127.0.0.1" }, body });
      const r = await onRequest({ request, env, params: { path: url.pathname.slice(5).split("/") } });
      res.writeHead(r.status, Object.fromEntries(r.headers));
      return res.end(Buffer.from(await r.arrayBuffer()));
    }
    const f = file(url.pathname);
    if (!f) { res.writeHead(404); return res.end("non trovato"); }
    res.writeHead(200, { "content-type": TIPI[path.extname(f)] || "application/octet-stream", "cache-control": "no-store" });
    res.end(fs.readFileSync(f));
  } catch (e) { console.error(e); res.writeHead(500); res.end(String(e.message)); }
}).listen(PORTA, "127.0.0.1", () => console.log(`Alea Mundi live in locale: http://127.0.0.1:${PORTA}  (API con D1 finto in ${CART})`));
