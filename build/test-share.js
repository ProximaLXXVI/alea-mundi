// Prova dell'immagine da condividere: salta alla fine dell'episodio, preme Condividi e salva il PNG in build/shots.
// Serve web-serve acceso. Uso: node build/test-share.js [porta=8378]
const path = require("path"), fs = require("fs"), puppeteer = require("puppeteer-core");
const PORT = process.argv[2] || 8378, wait = (ms) => new Promise((r) => setTimeout(r, ms)), OUT = path.join(__dirname, "shots");
(async () => {
  const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new" });
  const p = await b.newPage(); await p.setViewport({ width: 1600, height: 900 });
  const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  const cdp = await p.target().createCDPSession(); await cdp.send("Page.setDownloadBehavior", { behavior: "allow", downloadPath: OUT });
  await p.goto(`http://localhost:${PORT}/`, { waitUntil: "load" });
  await p.waitForFunction(() => !document.querySelector("#bWatch").disabled, { timeout: 30000 });
  await p.evaluate(() => { localStorage.setItem("alea.mio", "MMR"); navigator.canShare = undefined; });
  await p.click("#bWatch"); await wait(800); await p.click("#bSkip");
  await p.waitForFunction(() => !document.querySelector("#summary").classList.contains("hidden"), { timeout: 60000 }); await wait(1200);
  const before = new Set(fs.readdirSync(OUT));
  await p.click("#bShare");
  let f = null; for (let i = 0; i < 40 && !f; i++) { await wait(250); f = fs.readdirSync(OUT).find((x) => !before.has(x) && x.endsWith(".png")); }
  console.log("immagine:", f || "nessuna");
  console.log("errori:", errs.length ? errs : "nessuno"); await b.close();
})();
