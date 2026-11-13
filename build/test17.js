// Bandiere composte nel gioco: simula, controlla che gli stati nati abbiano la bandiera composta, salva la ricetta, screenshot
const puppeteer = require("puppeteer-core"); const path = require("path"); const { pathToFileURL } = require("url");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--allow-file-access-from-files"], defaultViewport: { width: 1600, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(pathToFileURL(path.join(__dirname, "..", "index.html")).href);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await sleep(1500);
  const t0 = Date.now();
  const r = await p.evaluate(() => { const G = GD.game; G.newGame(); G.simulate(30); const os = G.owners(); const comp = os.filter((o) => G._comp && Object.values(G._comp).includes(G.flagSrc(o))); return { owners: os.length, comp: comp.length, names: comp.slice(0, 8).map((o) => G.name(o)) }; });
  console.log("simulazione ms:", Date.now() - t0, JSON.stringify(r));
  await p.evaluate(() => { document.querySelector("#start").classList.add("hidden"); GD.game.save(); });
  await p.reload(); await sleep(2500);
  await p.evaluate(() => { document.querySelector("#start").classList.add("hidden"); const G = GD.game; const o = G.owners().filter((x) => !G.isOrigName(G.name(x))).sort((a, b) => G.ownedBy(b).length - G.ownedBy(a).length)[0]; GD.debug.openEntity(o); });
  await sleep(2500);
  await p.screenshot({ path: path.join(__dirname, "shots", "60-bandiere-composte-gioco.png") });
  const same = await p.evaluate(() => { const G = GD.game; return G.owners().filter((o) => !G.isOrigName(G.name(o))).every((o) => { const a = G.flagSrc(o); G._comp = {}; return G.flagSrc(o) === a; }); });
  console.log("stessa bandiera dopo riavvio:", same, "| errori:", errs.length ? errs : "nessuno"); await b.close();
})();
