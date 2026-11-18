// Prova di nome + PIN (Andrea 18/11) sul server locale con D1: serve
//   npx wrangler@3 pages dev dist --port 8790 --d1 DB=alea-mundi --compatibility-date=2026-11-17
// 1) browser nuovo: compare la finestra, si sceglie nome + PIN; 2) altro browser: stesso nome → "già preso";
// 3) "Ho già un profilo" con PIN sbagliato 5 volte → blocco; 4) PIN giusto da un browser pulito dopo un nome nuovo.
// Uso: node build/test-pin.js [larghezza=1600] [altezza=900]
const path = require("path"), puppeteer = require("puppeteer-core");
const Wd = +(process.argv[2] || 1600), Hd = +(process.argv[3] || 900), URL = process.env.URL || "http://localhost:8790/";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const NOME = "Prova" + Math.floor(Math.random() * 1e6);
(async () => {
  const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new" });
  const errs = [];
  async function browser() {
    const ctx = await b.createBrowserContext(), p = await ctx.newPage();
    await p.setViewport({ width: Wd, height: Hd, isMobile: Wd < 700, hasTouch: Wd < 700, deviceScaleFactor: 1 });
    p.on("pageerror", (e) => errs.push("pageerror: " + e.message));
    await p.goto(URL, { waitUntil: "networkidle0" });
    await p.waitForSelector("#paBox:not(.hidden)", { timeout: 20000 });
    return p;
  }
  const scrivi = async (p, sel, v) => { await p.click(sel, { count: 3 }); await p.keyboard.type(v); };
  const msg = (p) => p.evaluate(() => document.querySelector("#paBox .spmsg").textContent);
  // 1) primo browser
  const a = await browser();
  await a.screenshot({ path: path.join(__dirname, "shots", `pin-${Wd}-1.png`) });
  const ins = await a.$$("#paBox input");
  await ins[0].click({ count: 3 }); await a.keyboard.type(NOME);
  await ins[1].type("1234"); await ins[2].type("1234");
  await a.click("#paBox .agok"); await wait(2500);
  const ok1 = await a.evaluate(() => ({ chiusa: document.querySelector("#paBox").classList.contains("hidden"), nome: window.AM_UTENTE.io && window.AM_UTENTE.io.nome, pin: window.AM_UTENTE.io && window.AM_UTENTE.io.pin, id: window.AM_UTENTE.id }));
  console.log("1) nuovo profilo:", JSON.stringify(ok1));
  // 2) secondo browser, stesso nome
  const c = await browser();
  const ic = await c.$$("#paBox input");
  await ic[0].click({ count: 3 }); await c.keyboard.type(NOME.toUpperCase());
  await ic[1].type("9999"); await ic[2].type("9999");
  await c.click("#paBox .agok"); await wait(2000);
  console.log("2) stesso nome da un altro browser:", await msg(c));
  // 3) "Ho già un profilo": PIN sbagliato
  await c.click("#paBox .lnk"); await wait(300);
  for (let i = 1; i <= 6; i++) {
    const x = await c.$$("#paBox .mepin input");
    await x[0].click({ count: 3 }); await c.keyboard.type(NOME);
    await x[1].click({ count: 3 }); await c.keyboard.type("0000");
    await c.click("#paBox .agok"); await wait(1500);
    console.log(`3) tentativo sbagliato ${i}:`, await msg(c));
  }
  // 4) PIN giusto ma profilo bloccato; poi sblocco dal database non si fa qui: si prova solo che il blocco tenga
  const x = await c.$$("#paBox .mepin input");
  await x[0].click({ count: 3 }); await c.keyboard.type(NOME);
  await x[1].click({ count: 3 }); await c.keyboard.type("1234");
  await c.click("#paBox .agok"); await wait(1500);
  console.log("4) PIN giusto durante il blocco:", await msg(c));
  await c.screenshot({ path: path.join(__dirname, "shots", `pin-${Wd}-2.png`) });
  console.log(errs.length ? errs.join("\n") : "nessun errore");
  console.log("NOME=" + NOME, "ID=" + ok1.id);
  await b.close();
})();
