// Modalità Storia: niente roulette, motivo della guerra nella fascia dello scontro
const puppeteer = require("puppeteer-core"), path = require("path"), { pathToFileURL } = require("url");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--allow-file-access-from-files"], defaultViewport: { width: 1600, height: 900 } });
  const p = await b.newPage(); const err = [];
  p.on("pageerror", (e) => err.push(e.message)); p.on("console", (m) => { if (m.type() === "error") err.push(m.text()); });
  await p.goto(pathToFileURL(path.join(__dirname, "..", "index.html")).href);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await sleep(2500);
  // motivi in una partita simulata
  console.log(await p.evaluate(() => { const g = GD.game; g.newGame("storia"); g.simulate(40); const c = {}; for (let i = 0; i < 300; i++) { const f = g.pickFight(); const k = f.why.replace(/[:].*| con .*| su .*| di .*| verso .*|.* è molto/, (m) => m.startsWith(" è") || m.includes("molto") ? "X è molto" : ""); c[k] = (c[k] || 0) + 1; } return JSON.stringify(c, null, 1); }));
  await p.evaluate(() => { localStorage.clear(); }); await p.reload(); await sleep(2500);
  await p.evaluate(() => { GD.game.settings.speed = 4; });
  await p.click("#sStoria");
  let seen = "";
  for (let i = 0; i < 60 && !seen; i++) { await sleep(250); seen = await p.$eval("#banner", (e) => (e.classList.contains("hidden") ? "" : e.textContent)); }
  console.log("banner:", seen);
  await p.screenshot({ path: path.join(__dirname, "shots", "41-perche.png") });
  console.log("errori:", err.length ? err : "nessuno");
  await b.close();
})();
