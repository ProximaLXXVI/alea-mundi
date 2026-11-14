// Rotta di contrabbando sulla mappa e nel pannello Tratte (Gioca tu: se ne apre una tra due imperi in guerra).
// Serve web-serve acceso. Uso: node build/shot-nero.js [porta=8378]
const path = require("path"), puppeteer = require("puppeteer-core");
const PORT = process.argv[2] || 8378, wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new" });
  const p = await b.newPage(); await p.setViewport({ width: 1600, height: 900 });
  const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(`http://localhost:${PORT}/`, { waitUntil: "networkidle0" });
  await p.evaluate(() => { localStorage.removeItem("alea.libera"); localStorage.setItem("alea.passo", "0"); localStorage.setItem("alea.pane", "trade"); });
  await p.reload({ waitUntil: "networkidle0" }); await wait(1500);
  await p.click("#bFree"); await wait(400); await p.click("#fCont"); await wait(1500); await p.click("#bSkip");
  for (let t = 0; t < 150; t++) { await wait(200); if (await p.evaluate(() => !document.querySelector("#summary").classList.contains("hidden"))) break; }
  await p.click("#bExplore"); await wait(500);
  const info = await p.evaluate(() => {
    const G = window.GD.game, st = G.state, out = [];
    for (const k in st.dip || {}) { const i = k.indexOf("|"), a = k.slice(0, i), c = k.slice(i + 1); if (G.ownedBy(a).length && G.ownedBy(c).length && G.atWar(a, c)) out.push([a, c]); }
    for (const [a, c] of out) { const t = G.blackOpen(a, c, 40, null, true); if (t) { window.GD.map.focus([t.a, t.h, t.b], 0, { maxZoom: 6 }); return `${G.routeName(t)} via ${G.name(t.hn)}`; } }
    // nessuna guerra adatta: ne apre una tra due imperi grandi confinanti
    const big = G.ranking("count").slice(0, 12).map((x) => x.o);
    for (const a of big) for (const c of big) if (a < c) { G.setRel(a, c, { t: "war", n: 0, s: {} }); const t = G.blackOpen(a, c, 40, null, true); if (t) { window.GD.map.focus([t.a, t.h, t.b], 0, { maxZoom: 6 }); return `${G.routeName(t)} via ${G.name(t.hn)} (guerra forzata)`; } }
    return "nessuna";
  });
  console.log("rotta nera:", info);
  await p.evaluate(() => document.querySelector('.tab[data-pane="trade"]').click()); await wait(200);
  await p.evaluate(() => document.querySelector('.tab[data-pane="trade"]').click()); await wait(3000);
  console.log("pannello:", await p.evaluate(() => [...document.querySelectorAll("#routes li")].filter((li) => li.querySelector(".k.nero")).map((li) => li.innerText.replace(/\n/g, " ")).join(" | ")));
  await p.screenshot({ path: path.join(__dirname, "shots", "nero.png") });
  console.log("errori:", errs.length ? errs : "nessuno");
  await b.close();
})();
