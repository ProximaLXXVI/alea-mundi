// Scheda della battaglia con il leader e la data (Gioca tu, motore nuovo). Serve web-serve acceso.
// Uso: node build/shot-leader.js [porta=8378]
const path = require("path"), puppeteer = require("puppeteer-core");
const PORT = process.argv[2] || 8378, wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new" });
  const p = await b.newPage(); await p.setViewport({ width: 1600, height: 900 });
  const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(`http://localhost:${PORT}/`, { waitUntil: "networkidle0" }); await wait(1500);
  await p.evaluate(() => { localStorage.removeItem("alea.libera"); localStorage.setItem("alea.passo", "0"); });
  await p.reload({ waitUntil: "networkidle0" }); await wait(1500);
  await p.click("#bFree"); await wait(400); await p.click("#fCont");
  // primo round saltato: i leader nascono a fine round sulle partite iniziate prima delle regole nuove
  await wait(1500); await p.click("#bSkip");
  for (let t = 0; t < 150; t++) { await wait(200); if (await p.evaluate(() => !document.querySelector("#summary").classList.contains("hidden"))) break; }
  await p.click("#bFreeNext");
  for (let t = 0; t < 150; t++) { await wait(200); if (await p.evaluate(() => document.querySelector("#fight").dataset.stage === "2")) break; }
  console.log("meta:", await p.evaluate(() => document.querySelector("#epMeta").textContent));
  console.log("leader:", await p.evaluate(() => [...document.querySelectorAll(".card .st.ld")].map((e) => e.textContent)));
  await p.screenshot({ path: path.join(__dirname, "shots", "leader-battaglia.png") });
  console.log("errori:", errs.length ? errs : "nessuno");
  await b.close();
})();
