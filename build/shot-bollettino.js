// Bollettino di guerra (ogni 105 round) e pannello Leader. Serve web-serve acceso con un episodio che arriva al round 105
// (per esempio 21 episodi di prova: node server/episodio.js --dati <cartella>, poi web-build --dati <cartella>).
// Uso: node build/shot-bollettino.js [porta=8378] [larghezza=1600] [altezza=900]
const path = require("path"), puppeteer = require("puppeteer-core");
const PORT = process.argv[2] || 8378, Wd = +(process.argv[3] || 1600), Hd = +(process.argv[4] || 900);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new" });
  const p = await b.newPage(); await p.setViewport({ width: Wd, height: Hd, isMobile: Wd < 700, hasTouch: Wd < 700 });
  const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => { if (m.type() === "error" && !/404/.test(m.text())) errs.push(m.text()); });
  await p.goto(`http://localhost:${PORT}/`, { waitUntil: "networkidle0" });
  await p.evaluate(() => { localStorage.setItem("alea.passo", "0"); localStorage.setItem("alea.pane", "lead"); });
  await p.reload({ waitUntil: "networkidle0" }); await wait(1500);
  await p.click("#bWatch"); await wait(4000);
  await p.screenshot({ path: path.join(__dirname, "shots", `leader-pannello-${Wd}.png`) });
  await p.click("#bSkip");
  let ok = false;
  for (let t = 0; t < 100; t++) { await wait(200); if (await p.evaluate(() => !document.querySelector("#bollettino").classList.contains("hidden"))) { ok = true; break; } }
  console.log("bollettino:", ok, ok ? await p.evaluate(() => document.querySelector("#bollettino .box").innerText.replace(/\n+/g, " | ")) : "");
  await p.screenshot({ path: path.join(__dirname, "shots", `bollettino-${Wd}.png`) });
  await p.keyboard.press("Enter"); await wait(600);
  console.log("riepilogo dopo:", await p.evaluate(() => !document.querySelector("#summary").classList.contains("hidden")));
  console.log("errori:", errs.length ? errs : "nessuno");
  await b.close();
})();
