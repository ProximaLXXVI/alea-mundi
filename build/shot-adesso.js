// Screenshot della striscia "Adesso" (web/js/adesso.js) con due missili finti in volo (risposte dell'API simulate).
// Serve node build/web-serve.js acceso su dati live. Uso: node build/shot-adesso.js [porta=8377] → build/shots/adesso-*.png
const path = require("path"), puppeteer = require("puppeteer-core");
const PORT = process.argv[2] || 8377;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new" });
  for (const [W, H, nome] of [[1600, 900, "pc"], [390, 844, "tel"]]) {
    const p = await b.newPage();
    await p.setViewport({ width: W, height: H, deviceScaleFactor: 1, isMobile: W < 700, hasTouch: W < 700 });
    const errs = [];
    p.on("pageerror", (e) => errs.push("pageerror: " + e.message));
    await p.setRequestInterception(true);
    const q = (min) => new Date(Date.now() + min * 60e3).toISOString();
    p.on("request", (r) => {
      const u = r.url();
      if (u.includes("/api/attacchi")) return r.respond({ contentType: "application/json", body: JSON.stringify({ volo: [{ n: 1, tipo: "missile", a: "BRA", nome: "Stratega 4821", quando: q(83), att: 50, dif: 120, na: 1, nd: 4 }, { n: 2, tipo: "missile", a: "ITA", nome: "Console 1307", quando: q(3), att: 140, dif: 30, na: 5, nd: 1 }], esiti: [], tipi: { missile: { costo: 40 } }, rinforzo: [5, 100] }) });
      if (u.includes("/api/")) return r.respond({ status: 503, contentType: "application/json", body: "{}" });
      r.continue();
    });
    await p.goto(`http://localhost:${PORT}/`, { waitUntil: "networkidle0" });
    await p.evaluate(() => { try { localStorage.setItem("alea.id", "0123456789abcdef0123456789abcdef"); } catch (e) {} });
    await p.reload({ waitUntil: "networkidle0" });
    await p.waitForFunction(() => !document.querySelector("#bWatch").disabled, { timeout: 20000 });
    await p.click("#bWatch"); await wait(800); await p.click("#bSkip");
    await p.waitForSelector("#summary:not(.hidden)", { timeout: 60000 });
    await p.click("#bExplore"); await wait(1500);
    await p.screenshot({ path: path.join(__dirname, "shots", `adesso-${nome}.png`) });
    console.log(nome, errs.length ? errs.join(" | ") : "nessun errore");
    await p.close();
  }
  await b.close();
})().catch((e) => { console.error("TEST FALLITO:", e.message); process.exit(1); });
