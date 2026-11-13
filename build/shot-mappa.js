// Screenshot della mappa a fine episodio (Vai alla mappa) con il pannello Imperi aperto. Serve web-serve acceso.
// Uso: node build/shot-mappa.js [porta=8378] [larghezza=1600] [altezza=900]
const path = require("path"), puppeteer = require("puppeteer-core");
const PORT = process.argv[2] || 8378, Wd = +(process.argv[3] || 1600), Hd = +(process.argv[4] || 900);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new" });
  const p = await b.newPage(); await p.setViewport({ width: Wd, height: Hd });
  const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  await p.goto(`http://localhost:${PORT}/`, { waitUntil: "networkidle0" }); await wait(1500);
  await p.click("#bMap"); await wait(800); await p.click("#tabBoard"); await wait(2500);
  console.log("bandiere composte in uso:", await p.evaluate(() => GD.game.owners().map((o) => GD.game.flagSrc(o)).filter((s) => /dati\/bandiere/.test(s)).length));
  await p.screenshot({ path: path.join(__dirname, "shots", `mappa-${Wd}.png`) });
  console.log("errori:", errs.length ? errs : "nessuno"); await b.close();
})();
