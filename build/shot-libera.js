// Prova della modalità libera: Gioca tu → Continua da questo episodio → salta alla fine → Avanti → di nuovo.
// Serve web-serve acceso. Uso: node build/shot-libera.js [porta=8378] [larghezza=1600] [altezza=900]
const path = require("path"), puppeteer = require("puppeteer-core");
const PORT = process.argv[2] || 8378, Wd = +(process.argv[3] || 1600), Hd = +(process.argv[4] || 900);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = (p, n) => p.screenshot({ path: path.join(__dirname, "shots", `libera-${Wd}-${n}.png`) });
(async () => {
  const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new" });
  const p = await b.newPage();
  await p.setViewport({ width: Wd, height: Hd, isMobile: Wd < 700, hasTouch: Wd < 700 });
  const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  await p.goto(`http://localhost:${PORT}/`, { waitUntil: "networkidle0" });
  await p.evaluate(() => localStorage.removeItem("alea.libera"));
  await wait(1500);
  await shot(p, "0-intro");
  await p.click("#bFree"); await wait(400); await shot(p, "1-menu");
  await p.click("#fCont");
  const waitSummary = async () => { for (let t = 0; t < 200; t++) { await wait(200); if (await p.evaluate(() => !document.querySelector("#summary").classList.contains("hidden"))) return true; } return false; };
  await wait(5000); await shot(p, "2-gioco");
  await p.click("#bSkip");
  console.log("riepilogo 1:", await waitSummary(), await p.evaluate(() => document.querySelector("#epMeta").textContent));
  await shot(p, "3-riepilogo");
  for (let i = 0; i < 3; i++) {
    const t0 = Date.now();
    await p.click("#bFreeNext"); await wait(300); await p.click("#bSkip");
    const ok = await waitSummary();
    console.log(`avanti ${i + 1}:`, ok, Date.now() - t0, "ms ·", await p.evaluate(() => document.querySelector("#epMeta").textContent + " · " + document.querySelector("#sumK").textContent));
  }
  await shot(p, "4-dopo");
  console.log("salvata:", await p.evaluate(() => { const s = localStorage.getItem("alea.libera"); return s ? Math.round(s.length / 1024) + " KB" : "no"; }));
  await p.reload({ waitUntil: "networkidle0" }); await wait(1500);
  await p.click("#bFree"); await wait(400);
  console.log("menu dopo ricarica:", await p.evaluate(() => document.querySelector("#fResume").textContent));
  console.log("errori:", errs.length ? errs : "nessuno");
  await b.close();
})();
