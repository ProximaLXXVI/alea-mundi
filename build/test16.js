// Raccolta bandiere per nome: carica, formato 3:2, persiste dopo il riavvio e nelle nuove partite, import multiplo, migrazione
const puppeteer = require("puppeteer-core");
const path = require("path");
const { pathToFileURL } = require("url");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--allow-file-access-from-files"], defaultViewport: { width: 1600, height: 900 } });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const url = pathToFileURL(path.join(__dirname, "..", "index.html")).href;
  await page.goto(url);
  await page.evaluate(async () => { localStorage.clear(); await new Promise((r) => { const q = indexedDB.deleteDatabase("aleamundi"); q.onsuccess = q.onerror = q.onblocked = () => r(); }); });
  await page.reload();
  await sleep(1500);
  // immagine finta 2:1 (fasce verde/giallo/rosso)
  const mk = `(w, h, name) => { const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d"); ["#0a0","#fd0","#d00"].forEach((col, i) => { x.fillStyle = col; x.fillRect(0, i * h / 3, w, h / 3); }); x.fillStyle = "#00f"; x.fillRect(0, 0, w / 4, h); return new Promise((r) => c.toBlob((b) => r(new File([b], name, { type: "image/png" })), "image/png")); }`;
  const born = await page.evaluate(() => { const G = GD.game; G.newGame(); G.simulate(25); const o = G.owners().find((x) => !GD.META[x] || !G.isOrigName(G.name(x))); return { id: o, name: G.name(o) }; });
  console.log("1. stato nato in partita:", born.id, "|", born.name);
  const r1 = await page.evaluate(async (id, mk) => {
    const make = eval(mk); const f = await make(1600, 800, "x.png");
    GD.debug.openEntity(id);
    const inp = document.querySelector("#fileFlag"); const dt = new DataTransfer(); dt.items.add(f); inp.files = dt.files; inp.dispatchEvent(new Event("change"));
    await new Promise((r) => setTimeout(r, 1500));
    const src = GD.game.flagSrc(id); const img = new Image(); await new Promise((r) => { img.onload = r; img.src = src; });
    return { lib: GD.flagLib.size(), fromLib: src === GD.flagLib.get(GD.game.name(id)), custom: !!(GD.game.custom[id] && GD.game.custom[id].flag), w: img.naturalWidth, h: img.naturalHeight, toast: document.querySelector("#toast").textContent };
  }, born.id, mk);
  console.log("2. caricata:", JSON.stringify(r1), "| 3:2:", Math.abs(r1.w / r1.h - 1.5) < 0.01);
  await page.reload();
  await sleep(2000);
  const r2 = await page.evaluate((nm) => { const G = GD.game; G.newGame(); const o = "ITA"; G.setCustom(o, { name: nm }); return { lib: GD.flagLib.size(), libUsed: G.flagSrc(o) === GD.flagLib.get(nm), italiaNormale: (G.setCustom(o, { name: null }), G.flagSrc(o) !== GD.flagLib.get(nm)) }; }, born.name);
  console.log("3. dopo riavvio + nuova partita:", JSON.stringify(r2));
  const r3 = await page.evaluate(async (mk) => {
    const make = eval(mk); const a = await make(1717, 916, "Regno d'Oman e Iran.png"), b = await make(900, 600, "Italia.png"), c = await make(1000, 1000, "Bandiera della Grande Prova (1).png");
    const inp = document.querySelector("#fileFlags"); const dt = new DataTransfer(); [a, b, c].forEach((f) => dt.items.add(f)); inp.files = dt.files; inp.dispatchEvent(new Event("change"));
    await new Promise((r) => setTimeout(r, 2000));
    return { lib: GD.flagLib.names(), toast: document.querySelector("#toast").textContent };
  }, mk);
  console.log("4. import multiplo:", JSON.stringify(r3));
  // migrazione: bandiera personalizzata 2:1 di uno stato nato in partita → raccolta 3:2
  const mid = await page.evaluate(async (mk) => {
    const G = GD.game; G.simulate(15); const o = G.owners().find((x) => !GD.META[x] && !GD.flagLib.get(G.name(x))) || G.owners().find((x) => !G.isOrigName(G.name(x)) && !GD.flagLib.get(G.name(x)));
    if (!o) return null;
    const make = eval(mk); const f = await make(1774, 887, "y.png"); const src = await new Promise((r) => { const rd = new FileReader(); rd.onload = () => r(rd.result); rd.readAsDataURL(f); });
    G.setCustom(o, { flag: src }); G.save(); return { o, n: G.name(o) };
  }, mk);
  await page.reload();
  await sleep(2500);
  const r4 = mid && await page.evaluate(async (m) => { const G = GD.game; const s = GD.flagLib.get(m.n); if (!s) return { migrata: false }; const img = new Image(); await new Promise((r) => { img.onload = r; img.src = s; }); return { migrata: true, customTolto: !(G.custom[m.o] && G.custom[m.o].flag), ratio: +(img.naturalWidth / img.naturalHeight).toFixed(3) }; }, mid);
  console.log("5. migrazione:", mid ? mid.n : "nessuno stato adatto", JSON.stringify(r4));
  await page.evaluate(() => GD.debug.openEntity(GD.game.owners()[0]));
  await page.evaluate(() => document.querySelector("#btnMenu").click());
  await sleep(500);
  console.log("6. menu:", await page.evaluate(() => [...document.querySelectorAll("#menu .note")].map((n) => n.textContent).find((t) => t.includes("Raccolta"))));
  console.log("errori:", errors.length ? errors : "nessuno");
  await browser.close();
})();
