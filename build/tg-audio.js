// TG con voci neurali (Andrea 23/11: "rendere la voce più realistica", scelta 1: voci Microsoft Edge, gratis).
// Dopo ogni turno, nel workflow: apre il sito appena preparato (dist/) in Chrome senza schermo, legge il copione del TG
// (window.GD_TG.copione(), lo stesso codice che usa il sito) in italiano e in inglese e fa un mp3 per notizia con
// edge-tts (pip install edge-tts; il pacchetto segue i cambi di Microsoft). Scrive dist/tg/edizione-it.json e -en.json.
// Se qualcosa va storto non blocca la pubblicazione: il sito usa la voce del dispositivo.
// Ogni 4 turni (2 ore: i minuti di GitHub Actions sono contati, il TG racconta gli ultimi 4 turni): l'edizione resta nel
// ramo dati (dati/tg) e web-build.js la rimette online a ogni turno.
// Uso: node build/tg-audio.js --dati dati [--scaduto]   (dopo node build/web-build.js; CHROME=percorso di Chrome)
//   --scaduto: non fa niente, esce con 0 se serve un'edizione nuova (mancante o di 4+ turni fa), altrimenti con 1
const http = require("http"), fs = require("fs"), path = require("path"), crypto = require("crypto");
const { execFile } = require("child_process");
const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : d; };
const DIST = path.join(__dirname, "..", "dist"), DATI = path.resolve(arg("dati", path.join(__dirname, "..", "server", "dati")));
const OUT = path.join(DATI, "tg"), OGNI = 4;
if (process.argv.includes("--scaduto")) {
  let r = null, e = null;
  try { r = JSON.parse(fs.readFileSync(path.join(DATI, "ultimo.json"), "utf8")).round; } catch (x) { /* niente */ }
  let lingue = true; // un'edizione nella lingua sbagliata (23/11) si rifà subito
  try { e = JSON.parse(fs.readFileSync(path.join(OUT, "edizione-it.json"), "utf8")).round; } catch (x) { /* niente */ }
  for (const l of ["it", "en"]) try { if (JSON.parse(fs.readFileSync(path.join(OUT, `edizione-${l}.json`), "utf8")).lang !== l) lingue = false; } catch (x) { /* niente */ }
  const serve = r == null || e == null || r - e >= OGNI || r < e || !lingue;
  console.log(`tg-audio: turno ${r}, ultima edizione ${e}: ${serve ? "nuova edizione" : "va bene quella che c'è"}`);
  process.exit(serve ? 0 : 1);
}
const VOCI = { it: { f: "it-IT-IsabellaNeural", m: "it-IT-DiegoNeural" }, en: { f: "en-GB-SoniaNeural", m: "en-GB-RyanNeural" } };
const TIPI = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2" };
const CHROME = process.env.CHROME || [
  "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium-browser", "/usr/bin/chromium",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
].find((p) => fs.existsSync(p));

function servi() {
  return new Promise((ok) => {
    const s = http.createServer((req, res) => {
      let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
      if (p.endsWith("/")) p += "index.html";
      const f = path.normalize(path.join(DIST, p));
      if (!f.startsWith(DIST + path.sep)) { res.writeHead(403); return res.end(); }
      fs.readFile(f, (err, buf) => {
        if (err) { res.writeHead(404); return res.end("404"); }
        res.writeHead(200, { "Content-Type": TIPI[path.extname(f)] || "application/octet-stream" });
        res.end(buf);
      });
    }).listen(0, "127.0.0.1", () => ok(s));
  });
}

async function copione(browser, porta, lang) {
  // un profilo separato per lingua (Andrea 23/11: "il TG è un po' in inglese e un po' in italiano"): le due pagine
  // partono insieme e con la stessa memoria del sito l'inglese sovrascriveva la lingua dell'italiano
  const ctx = await browser.createBrowserContext();
  let c;
  try {
    const p = await ctx.newPage();
    await p.evaluateOnNewDocument((l) => { try { localStorage.setItem("alea.lang", l); } catch (e) { /* niente */ } }, lang);
    await p.goto(`http://127.0.0.1:${porta}/`, { waitUntil: "domcontentloaded", timeout: 120000 });
    await p.waitForFunction(() => window.GD_TG && window.GD && window.GD.game && window.GD.game.state && window.GD.game.state.owner, { timeout: 150000 });
    await new Promise((r) => setTimeout(r, 3000)); // tratte, voli e tecnologie si preparano dopo l'avvio
    c = await p.evaluate(() => window.GD_TG.copione());
  } finally { await ctx.close().catch(() => {}); }
  if (c && c.lang && c.lang !== lang) throw new Error(`copione in ${c.lang} invece di ${lang}`);
  return c;
}

function audio(testo, voce, file) {
  return new Promise((ok, ko) => execFile(process.env.PYTHON || "python3", ["-m", "edge_tts", "--voice", voce, "--rate", "+4%", "--text", testo, "--write-media", file], { timeout: 60000 }, (err) => {
    if (err) return ko(err);
    if (!fs.existsSync(file) || fs.statSync(file).size < 2000) return ko(new Error("audio vuoto"));
    ok();
  }));
}

(async () => {
  if (!fs.existsSync(path.join(DIST, "index.html"))) { console.log("tg-audio: manca dist/, niente TG"); return; }
  if (!CHROME) { console.log("tg-audio: Chrome non trovato, niente TG"); return; }
  const puppeteer = require("puppeteer-core");
  const NUOVA = OUT + ".nuova";
  fs.rmSync(NUOVA, { recursive: true, force: true }); fs.mkdirSync(NUOVA, { recursive: true });
  const srv = await servi(), porta = srv.address().port;
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"] });
  let fatte = 0;
  try {
    // una lingua alla volta (23/11: due copie del sito insieme andavano in timeout su GitHub), un secondo tentativo se non riesce
    const copioni = [];
    for (const lang of ["it", "en"]) {
      let x = null;
      for (let t = 0; t < 2 && !x; t++) x = await copione(browser, porta, lang).then((c) => ({ lang, c })).catch((e) => { console.log(`tg-audio ${lang}: ${e.message}`); return null; });
      copioni.push(x);
    }
    for (const x of copioni) {
      if (!x) continue;
      const { lang, c } = x, voce = VOCI[lang][c.genere === "m" ? "m" : "f"];
      // tutte le notizie in parallelo (pochi secondi invece di un minuto)
      const esiti = await Promise.all(c.voci.map(async (v) => {
        if (!v.voce) return 0;
        const h = crypto.createHash("sha1").update(voce + "|" + v.voce).digest("hex").slice(0, 16);
        try { await audio(v.voce, voce, path.join(NUOVA, h + ".mp3")); v.mp3 = "tg/" + h + ".mp3"; return 1; } catch (e) { console.log(`tg-audio ${lang}: audio non riuscito (${String(e.message).slice(0, 120)})`); return 0; }
      }));
      const n = esiti.reduce((a, b) => a + b, 0);
      if (!n) { console.log(`tg-audio ${lang}: nessun audio, resta la voce del dispositivo`); continue; }
      c.voceNeurale = voce; c.fatto = new Date().toISOString();
      fs.writeFileSync(path.join(NUOVA, `edizione-${lang}.json`), JSON.stringify(c));
      console.log(`tg-audio ${lang}: round ${c.round}, ${n} audio con ${voce}`);
      fatte++;
    }
  } finally { await browser.close(); srv.close(); }
  if (!fatte) { fs.rmSync(NUOVA, { recursive: true, force: true }); return; }
  // l'edizione nuova sostituisce la vecchia nel ramo dati e va subito nel sito
  fs.rmSync(OUT, { recursive: true, force: true }); fs.renameSync(NUOVA, OUT);
  fs.rmSync(path.join(DIST, "tg"), { recursive: true, force: true }); fs.mkdirSync(path.join(DIST, "tg"), { recursive: true });
  for (const f of fs.readdirSync(OUT)) fs.copyFileSync(path.join(OUT, f), path.join(DIST, "tg", f));
})().catch((e) => { console.log("tg-audio:", e.message); });
