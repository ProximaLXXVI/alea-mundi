// TG con voci neurali (Andrea 23/11: "rendere la voce più realistica", scelta 1: voci Microsoft Edge, gratis).
// Dopo ogni turno, nel workflow: apre il sito appena preparato (dist/) in Chrome senza schermo, legge il copione del TG
// (window.GD_TG.copione(), lo stesso codice che usa il sito) in italiano e in inglese e fa un mp3 per notizia con
// edge-tts (pip install edge-tts; il pacchetto segue i cambi di Microsoft). Scrive dist/tg/edizione-it.json e -en.json.
// Se qualcosa va storto non blocca la pubblicazione: il sito usa la voce del dispositivo.
// Uso: node build/tg-audio.js   (dopo node build/web-build.js; CHROME=percorso di Chrome se non è quello standard)
const http = require("http"), fs = require("fs"), path = require("path"), crypto = require("crypto");
const { execFileSync } = require("child_process");
const DIST = path.join(__dirname, "..", "dist"), OUT = path.join(DIST, "tg");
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
  const p = await browser.newPage();
  await p.evaluateOnNewDocument((l) => { try { localStorage.setItem("alea.lang", l); } catch (e) { /* niente */ } }, lang);
  await p.goto(`http://127.0.0.1:${porta}/`, { waitUntil: "networkidle2", timeout: 90000 });
  await p.waitForFunction(() => window.GD_TG && window.GD && window.GD.game && window.GD.game.state && window.GD.game.state.owner, { timeout: 90000 });
  await new Promise((r) => setTimeout(r, 3000)); // tratte, voli e tecnologie si preparano dopo l'avvio
  const c = await p.evaluate(() => window.GD_TG.copione());
  await p.close();
  return c;
}

function audio(testo, voce, file) {
  execFileSync(process.env.PYTHON || "python3", ["-m", "edge_tts", "--voice", voce, "--rate", "+4%", "--text", testo, "--write-media", file], { stdio: "pipe", timeout: 60000 });
  if (!fs.existsSync(file) || fs.statSync(file).size < 2000) throw new Error("audio vuoto");
}

(async () => {
  if (!fs.existsSync(path.join(DIST, "index.html"))) { console.log("tg-audio: manca dist/, niente TG"); return; }
  if (!CHROME) { console.log("tg-audio: Chrome non trovato, niente TG"); return; }
  const puppeteer = require("puppeteer-core");
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await servi(), porta = srv.address().port;
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"] });
  try {
    for (const lang of ["it", "en"]) {
      try {
        const c = await copione(browser, porta, lang), voce = VOCI[lang][c.genere === "m" ? "m" : "f"];
        let n = 0;
        for (const v of c.voci) {
          if (!v.voce) continue;
          const h = crypto.createHash("sha1").update(voce + "|" + v.voce).digest("hex").slice(0, 16);
          const f = path.join(OUT, h + ".mp3");
          try { if (!fs.existsSync(f)) audio(v.voce, voce, f); v.mp3 = "tg/" + h + ".mp3"; n++; } catch (e) { console.log(`tg-audio ${lang}: audio non riuscito (${e.message.slice(0, 120)})`); }
        }
        if (!n) { console.log(`tg-audio ${lang}: nessun audio, resta la voce del dispositivo`); continue; }
        c.voceNeurale = voce; c.fatto = new Date().toISOString();
        fs.writeFileSync(path.join(OUT, `edizione-${lang}.json`), JSON.stringify(c));
        console.log(`tg-audio ${lang}: round ${c.round}, ${n} audio con ${voce}`);
      } catch (e) { console.log(`tg-audio ${lang}: ${e.message}`); }
    }
  } finally { await browser.close(); srv.close(); }
})().catch((e) => { console.log("tg-audio:", e.message); });
