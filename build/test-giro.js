// Prova del giro delle novità all'ingresso (Andrea 18/11) e della mira di Agisci: serve node build/web-serve.js acceso.
// Finge una visita di qualche anno fa (alea.visto), entra nel mondo e fotografa il giro; poi prova la mira sulla mappa.
// Uso: node build/test-giro.js [larghezza=1600] [altezza=900]
const path = require("path"), puppeteer = require("puppeteer-core");
const Wd = +(process.argv[2] || 1600), Hd = +(process.argv[3] || 900);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new" });
  const p = await b.newPage();
  await p.setViewport({ width: Wd, height: Hd, isMobile: Wd < 700, hasTouch: Wd < 700, deviceScaleFactor: 1 });
  const errs = [];
  p.on("pageerror", (e) => errs.push("pageerror: " + e.message));
  p.on("console", (m) => { if (m.type() === "error") errs.push("error: " + m.text()); });
  const shot = (n) => p.screenshot({ path: path.join(__dirname, "shots", `giro-${Wd}-${n}.png`) });
  await p.goto(process.env.URL || "http://localhost:8377/", { waitUntil: "networkidle0" });
  await p.waitForFunction(() => !document.querySelector("#bMap").disabled, { timeout: 20000 });
  // visita finta: 6 anni fa, stessa stagione
  const info = await p.evaluate(() => {
    const G = window.GD.game, st = G.state, s = window.GD_SITO.stagione();
    localStorage.setItem("alea.gia", "1");
    localStorage.setItem("alea.visto", JSON.stringify({ s, r: Math.max(0, st.round - 6) }));
    return { round: st.round, chron: (st.chron || []).filter((c) => c.r > st.round - 6).length };
  });
  console.log("round", info.round, "notizie negli ultimi 6 anni", info.chron);
  await p.click("#bMap");
  for (let i = 1; i <= 4; i++) {
    await wait(i === 1 ? 2500 : 1200);
    const k = await p.evaluate(() => (document.querySelector("#news").classList.contains("hidden") ? "(nessuna)" : document.querySelector("#newsK").textContent + " | " + document.querySelector("#newsT").textContent));
    console.log("giro", i, k);
    await shot(i);
    await p.keyboard.press("Enter");
  }
  await p.keyboard.press("Escape"); // salta il resto
  await wait(800);
  const ancora = await p.evaluate(() => !document.querySelector("#news").classList.contains("hidden"));
  console.log("dopo Esc la notizia è ancora aperta:", ancora, ancora ? await p.evaluate(() => document.querySelector("#newsK").textContent) : "");
  // mira: un tocco sulla mappa durante la mira non apre la scheda ma chiama la funzione
  const mira = await p.evaluate(() => new Promise((res) => {
    let preso = null;
    window.GD_SITO.mira((id) => { preso = id; });
    const c = document.querySelector("#map canvas") || document.querySelector("canvas");
    const r = c.getBoundingClientRect();
    const o = { bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, pointerId: 1, isPrimary: true, button: 0 };
    c.dispatchEvent(new PointerEvent("pointerdown", o)); c.dispatchEvent(new MouseEvent("mousedown", o));
    c.dispatchEvent(new PointerEvent("pointerup", o)); c.dispatchEvent(new MouseEvent("mouseup", o)); c.dispatchEvent(new MouseEvent("click", o));
    setTimeout(() => { window.GD_SITO.mira(null); res({ preso, scheda: !document.querySelector("#scheda").classList.contains("hidden") }); }, 400);
  }));
  console.log("mira:", JSON.stringify(mira));
  // da vicino (Europa occidentale): porti e stazioni piccoli, niente monumenti, navi e treni sulle curve
  await p.evaluate(() => { const G = window.GD.game, o = G.state.owner; const ids = ["FRA", "ITA", "ESP", "DEU", "GBR"].filter((x) => o[x] != null); return window.GD.map.focus(ids, 0, { maxZoom: 10 }); });
  await wait(2500); await shot("europa");
  console.log(errs.length ? errs.join("\n") : "nessun errore");
  await b.close();
})();
