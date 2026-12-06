// Laboratorio del Live (Andrea 04/12): il sito vero (dist/) con l'API locale, ma con un orologio comandato a mano.
// Il tempo parte fermo: niente sorteggi né battaglie finché non lo fai avanzare dal pannello in basso a destra.
// Uso: ALEA_LAB=1 node build/web-build.js --dati <cartella dati> && node build/lab-serve.mjs [porta=8400]. Solo 127.0.0.1.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import crypto from "node:crypto";
import { execFile } from "node:child_process";

// ---- orologio virtuale, lo stesso per server e pagina ----
const DataVera = Date, adessoVero = () => DataVera.now();
const T = { base: adessoVero(), dal: adessoVero(), pausa: true };
const virtuale = () => (T.pausa ? T.base : T.base + (adessoVero() - T.dal));
function fissa(ms, pausa = T.pausa) { T.base = ms; T.dal = adessoVero(); T.pausa = pausa; }
class DataLab extends DataVera {
  constructor(...a) { if (a.length) super(...a); else super(virtuale()); }
  static now() { return virtuale(); }
}
globalThis.Date = DataLab;

const { onRequest } = await import("../functions/api/[[path]].js");
const DIR = (await import("../server/diretta.js")).default;

const QUI = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(QUI, "..", "dist");
const PORTA = +(process.argv[2] || 8400);
const CART = process.env.ALEA_LIVE_LOCAL_DIR || path.join(QUI, "lab-locale");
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
const TIPI = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".mp3": "audio/mpeg", ".mp4": "video/mp4" };
function file(p) {
  let f = path.join(DIST, decodeURIComponent(p));
  if (!f.startsWith(DIST)) return null;
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, "index.html");
  return fs.existsSync(f) ? f : null;
}
const ASSETS = { fetch: async (r) => { const f = file(new URL(r.url).pathname); return f ? new Response(fs.readFileSync(f)) : new Response("", { status: 404 }); } };
const fetch0 = globalThis.fetch;
globalThis.fetch = async (u, o) => (String(u).includes("api.github.com") ? new Response(null, { status: 204 }) : fetch0(u, o));
const env = { DB, ASSETS, GH_TOKEN: "locale", GOOGLE_CLIENT_ID: "laboratorio", GOOGLE_CLIENT_SECRET: "laboratorio" }; // Google finto: nel laboratorio si vede il pulsante (il clic porta a un errore di Google)

const stato = () => ({ ora: virtuale(), pausa: T.pausa, cadenza: DIR.CADENZA_LIVE });
const corpo = (req) => new Promise((ok) => { let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => ok(b)); });

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://127.0.0.1:${PORTA}`);
    if (url.pathname === "/__lab/tempo") {
      if (req.method === "POST") {
        const b = JSON.parse((await corpo(req)) || "{}"), ora = virtuale();
        if (b.azione === "pausa") fissa(ora, true);
        else if (b.azione === "riprendi") fissa(ora, false);
        else if (b.azione === "avanti") fissa(ora + Math.max(0, +b.ms || 0));
        else if (b.azione === "sorteggio") fissa((Math.floor(ora / DIR.CADENZA_LIVE) + 1) * DIR.CADENZA_LIVE + 1000);
        else if (b.azione === "adesso") fissa(adessoVero());
      }
      res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
      return res.end(JSON.stringify(stato()));
    }
    // voce del TG (Andrea 05/12: voci neurali Microsoft gratuite, come il sito): mp3 fatto con edge-tts, tenuto in cache
    if (url.pathname === "/__lab/voce") {
      const VOCI = { f: "it-IT-IsabellaNeural", m: "it-IT-GiuseppeMultilingualNeural" };
      const TONI = { negativo: ["-5%", "-4Hz"], positivo: ["+6%", "+2Hz"], neutro: ["+3%", "+0Hz"] };
      const testo = (url.searchParams.get("t") || "").slice(0, 600), voce = VOCI[url.searchParams.get("g")] || VOCI.f, [rate, pitch] = TONI[url.searchParams.get("tono")] || TONI.neutro;
      if (!testo) { res.writeHead(400); return res.end(); }
      const dir = path.join(CART, "voce"); fs.mkdirSync(dir, { recursive: true });
      const out = path.join(dir, crypto.createHash("sha1").update([voce, rate, pitch, testo].join("|")).digest("hex").slice(0, 16) + ".mp3");
      if (!fs.existsSync(out)) {
        const tmp = out + "." + process.pid + Math.random().toString(36).slice(2) + ".tmp";
        await new Promise((ok) => execFile(process.env.PYTHON || "python", ["-m", "edge_tts", "--voice", voce, "--rate=" + rate, "--pitch=" + pitch, "--text", testo, "--write-media", tmp], { timeout: 60000 }, () => ok()));
        if (fs.existsSync(tmp) && fs.statSync(tmp).size > 0) fs.renameSync(tmp, out);
      }
      if (!fs.existsSync(out)) { res.writeHead(502); return res.end(); }
      res.writeHead(200, { "content-type": "audio/mpeg", "cache-control": "max-age=86400" });
      return res.end(fs.readFileSync(out));
    }
    if (url.pathname.startsWith("/api/")) {
      const body = req.method === "POST" ? await corpo(req) : undefined;
      const request = new Request(url, { method: req.method, headers: { "content-type": "application/json", "CF-Connecting-IP": "127.0.0.1" }, body });
      const r = await onRequest({ request, env, params: { path: url.pathname.slice(5).split("/") } });
      res.writeHead(r.status, Object.fromEntries(r.headers));
      return res.end(Buffer.from(await r.arrayBuffer()));
    }
    const f = file(url.pathname);
    if (!f) { res.writeHead(404); return res.end("non trovato"); }
    res.writeHead(200, { "content-type": TIPI[path.extname(f)] || "application/octet-stream", "cache-control": "no-store" });
    let dati = fs.readFileSync(f);
    // pagina del sito: orologio del laboratorio prima di tutti gli script, pannello alla fine
    if (path.basename(f) === "index.html" || path.basename(f) === "zero.html") {
      dati = dati.toString("utf8")
        .replace("<head>", `<head>\n<script>window.LAB_TEMPO=${JSON.stringify(stato())};</script><script src="/__lab/tempo.js"></script>`)
        .replace("</body>", `<script src="/__lab/pannello.js"></script>\n</body>`);
    }
    res.end(dati);
  } catch (e) { console.error(e); if (!res.headersSent) res.writeHead(500); res.end(String(e.message)); }
}).listen(PORTA, "127.0.0.1", () => console.log(`Laboratorio Alea Mundi: http://127.0.0.1:${PORTA}  (tempo fermo, API locale in ${CART})`));
