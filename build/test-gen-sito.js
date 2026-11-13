// Prova: il sito scarica il generatore delle bandiere composte e nella modalità libera disegna quelle degli stati nati.
// Serve web-serve acceso. Uso: node build/test-gen-sito.js [porta=8378]
const path = require("path"), puppeteer = require("puppeteer-core");
const PORT = process.argv[2] || 8378, wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new" });
  const p = await b.newPage(); await p.setViewport({ width: 1600, height: 900 });
  const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  const t0 = Date.now();
  await p.goto(`http://localhost:${PORT}/`, { waitUntil: "load" });
  await p.waitForFunction(() => !document.querySelector("#bWatch").disabled, { timeout: 30000 });
  console.log("intro pronta in", Date.now() - t0, "ms · generatore già caricato:", await p.evaluate(() => !!GD.flagComp.render));
  await p.evaluate(() => localStorage.removeItem("alea.libera"));
  await p.click("#bFree"); await wait(300); await p.click("#fNew");
  const done = async () => { for (let i = 0; i < 300; i++) { await wait(200); if (await p.evaluate(() => !document.querySelector("#summary").classList.contains("hidden"))) return; } };
  for (let k = 0; k < 4; k++) { await wait(500); await p.click("#bSkip"); await done(); await p.evaluate(() => document.querySelector("#summary").classList.add("hidden")); if (k < 3) await p.evaluate(() => document.querySelector("#bFreeNext").click()); }
  const r = await p.evaluate(() => { const o = GD.game.owners(); return { imperi: o.length, composte: o.filter((x) => { const c = GD.game.compFlag(x); return c && GD.game.flagSrc(x) === c; }).length, round: GD.game.state.round }; });
  console.log("dopo 12 round:", r);
  await p.screenshot({ path: path.join(__dirname, "shots", "libera-composte.png") });
  console.log("errori:", errs.length ? errs : "nessuno"); await b.close();
})();
