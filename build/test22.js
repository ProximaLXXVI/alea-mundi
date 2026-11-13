// Roulette del difensore con tanti confinanti: deve restare breve (max 14 passi)
const puppeteer = require("puppeteer-core"), path = require("path"), { pathToFileURL } = require("url");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--allow-file-access-from-files"], defaultViewport: { width: 1600, height: 900 } });
  const p = await b.newPage(); const err = [];
  p.on("pageerror", (e) => err.push(e.message));
  await p.goto(pathToFileURL(path.join(__dirname, "..", "index.html")).href);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await sleep(2500);
  const n = await p.evaluate(() => { const g = GD.game; g.newGame("classica"); g.settings.speed = 1; g.settings.camera = false;
    for (const id in g.state.owner) if (GD.META ? false : true) {} // niente
    const M = window.GEO_DATA.meta; for (const id in g.state.owner) if (M[id].cont === "Asia" && id !== "IND") g.state.owner[id] = "RUS";
    const nb = new Set(g.frontier("RUS").map(([, d]) => g.state.owner[d])); return nb.size; });
  console.log("imperi confinanti con la Russia:", n);
  await p.click("#sNew").catch(() => {});
  await p.evaluate(() => { document.querySelector("#start").classList.add("hidden"); });
  const t0 = Date.now();
  await p.evaluate(() => { const g = GD.game; const fr = g.frontier("RUS"); const [a, d] = fr[0]; GD.ui && GD.ui.force ? GD.ui.force(a, d) : null; });
  // avvio: forza uno scontro dalla Russia e premi il round
  await p.evaluate(() => { const g = GD.game, fr = g.frontier("RUS"); const orig = g.pickFight.bind(g); g.pickFight = () => { g.pickFight = orig; window._used = 1; const [a, d] = fr[Math.floor(fr.length / 2)]; return { a, d, ao: "RUS", do: g.state.owner[d] }; }; });
  await p.evaluate(() => { window._pd = 0; window._pa = 0; const o = GD.map.pulse; GD.map.pulse = (id, c) => { (window._pt = window._pt || []).push((c === "#62d9e0" ? "D" : "A") + Math.round(performance.now() - window._t0)); if (c === "#62d9e0") window._pd++; else window._pa++; return o.call(GD.map, id, c); }; });
  await p.evaluate(() => { window._t0 = performance.now(); });
  await p.keyboard.press("Space");
  for (let i = 0; i < 300; i++) { await sleep(100); if (await p.evaluate(() => window._used && document.querySelector("#cardD .role") && !document.querySelector("#cardD").classList.contains("spin") && !document.querySelector("#cardD").classList.contains("empty"))) break; }
  console.log("scontro forzato usato:", await p.evaluate(() => !!window._used), "| difensore:", await p.$eval("#cardD .nm", (e) => e.textContent));
  console.log("passi roulette attaccante/difensore:", await p.evaluate(() => window._pa + "/" + window._pd));
  console.log(await p.evaluate(() => window._pt.join(" ")));
  console.log("secondi fino ai dadi (velocità 1x, senza camera):", ((Date.now() - t0) / 1000).toFixed(1));
  console.log("errori:", err.length ? err : "nessuno");
  await b.close();
})();
