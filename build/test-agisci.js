// Genera dati Live con node server/episodio.js --live15, poi esegui node build/web-build.js.
// Accendi node build/live-serve.mjs 8380. Uso: node build/test-agisci.js [larghezza=1600] [altezza=900].
const assert = require("node:assert/strict");
const puppeteer = require("puppeteer-core");
const width = Number(process.argv[2] || 1600), height = Number(process.argv[3] || 900);
const url = process.env.URL || "http://127.0.0.1:8380/";

(async () => {
  const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
  try {
    const pagina = await browser.newPage();
    const errori = [], invii = [];
    pagina.on("pageerror", (e) => errori.push(e.message));
    pagina.on("request", (r) => {
      if (r.method() === "POST" && new URL(r.url()).pathname === "/api/diretta/fronti") invii.push(r.url());
    });
    await pagina.setViewport({ width, height, isMobile: width < 700, hasTouch: width < 700 });
    await pagina.goto(url, { waitUntil: "load" });
    await pagina.waitForFunction(() => window.GD_SITO?.liveQuindici?.() && !document.querySelector("#bMap").disabled);
    await pagina.click("#bMap");
    // Profilo di prova. Confini e probabilità vengono dall'API locale.
    await pagina.evaluate(() => {
      AM_UTENTE.pronto = () => true;
      AM_UTENTE.io = { ...AM_UTENTE.io, punti: 5000 };
    });
    for (const [azione, titolo] of [["incidente", "Incidente di confine"], ["negoziati", "Negoziati"]]) {
      await pagina.click("#bAgisci");
      await pagina.click(`#agBox [data-azione="${azione}"]`);
      const selettore = "#agBox .agfronte:not(:disabled):not([hidden])";
      await pagina.waitForSelector(selettore, { visible: true });
      const fronti = await pagina.$$eval(selettore, (righe) => righe.map((riga) => ({
        nomi: riga.querySelector("b").textContent,
        probabilita: riga.querySelector("small").textContent.split(" · ")[0],
      })));
      const fronte = fronti.find(({ probabilita }) => {
        const [prima, dopo] = probabilita.split(" → ").map((p) => parseFloat(p.replace(",", ".")));
        return azione === "incidente" ? dopo > prima : dopo < prima;
      });
      assert.ok(fronte, `Nessuna variazione di probabilità per ${titolo}`);
      await pagina.type("#agBox input[type=search]", fronte.nomi);
      assert.equal(await pagina.$$eval(selettore, (righe) => righe.length), 1);
      await pagina.click(selettore);
      await pagina.waitForSelector("#confermaAlea[open]", { visible: true });
      assert.equal(await pagina.$eval("#confermaAlea h2", (h) => h.textContent), titolo);
      assert.ok((await pagina.$eval("#confermaAlea p", (p) => p.textContent)).includes(fronte.nomi));
      assert.match(await pagina.$eval("#confermaAlea button.principale", (b) => b.textContent), /\d+ monete/);
      await pagina.click("#confermaAlea button:not(.principale)");
      await pagina.waitForSelector("#confermaAlea", { hidden: true });
      await pagina.click("#agBox .mex");
    }
    assert.deepEqual(invii, []);
    assert.deepEqual(errori, []);
    console.log(`Agisci a ${width} px: incidente e negoziati, ricerca del fronte e annullamento della conferma.`);
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
