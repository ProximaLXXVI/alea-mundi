// Scheda dell'impero: clic su un territorio a mappa ferma → scheda completa e resto del mondo in ombra; Esc la chiude.
// Serve web-serve acceso. Uso: node build/shot-scheda.js [porta=8378] [larghezza=1600] [altezza=900]
const path = require("path"), puppeteer = require("puppeteer-core");
const PORT = process.argv[2] || 8378, Wd = +(process.argv[3] || 1600), Hd = +(process.argv[4] || 900);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new" });
  const p = await b.newPage(); await p.setViewport({ width: Wd, height: Hd, isMobile: Wd < 700, hasTouch: Wd < 700 });
  const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(`http://localhost:${PORT}/`, { waitUntil: "networkidle0" }); await wait(1500);
  await p.click("#bMap"); await wait(1200);
  // clic su un territorio dell'impero più grande che non sia il primo della lista: il secondo
  const pt = await p.evaluate(() => {
    const G = window.GD.game, M = window.GD.map, r = G.ranking("count"), o = (r[1] || r[0]).o;
    const ids = G.ownedBy(o).sort((a, b) => window.GD.META[b].pop - window.GD.META[a].pop);
    M.focus(ids.slice(0, 1), 0, { maxZoom: 3 });
    return { o: G.name(o), id: ids[0] };
  });
  await wait(600);
  const xy = await p.evaluate((id) => { const M = window.GD.map, s = M.state(), l = M.labelOf(id); return l ? [s.k * l[0] + (M.state().T ? 0 : 0), 0] : null; }, pt.id);
  // il punto sullo schermo: uso pick sul centro della finestra (il territorio è stato centrato)
  await p.mouse.click(Wd / 2, Hd / 2); await wait(1200);
  const aperta = await p.evaluate(() => !document.querySelector("#scheda").classList.contains("hidden"));
  console.log("impero:", pt.o, "· scheda aperta:", aperta);
  if (aperta) console.log(await p.evaluate(() => document.querySelector("#scheda").innerText.replace(/\n+/g, " | ").slice(0, 900)));
  await p.screenshot({ path: path.join(__dirname, "shots", `scheda-${Wd}.png`) });
  await p.keyboard.press("Escape"); await wait(400);
  console.log("chiusa con Esc:", await p.evaluate(() => document.querySelector("#scheda").classList.contains("hidden")));
  console.log("errori:", errs.length ? errs : "nessuno");
  await b.close();
})();
