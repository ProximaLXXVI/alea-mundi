// Uso: node build/test-agisci.js [larghezza=1280] [altezza=900], con live-serve in esecuzione.
// URL e ALEA_LANG permettono di scegliere l'istanza locale e la lingua.
const assert = require("node:assert/strict");
const puppeteer = require("puppeteer-core");
const width = Number(process.argv[2] || 1280), height = Number(process.argv[3] || 900);
const url = process.env.URL || "http://127.0.0.1:8380/";
const lingua = process.env.ALEA_LANG || "it";
const scheda = "#azPaese";
const azionePaese = "#azionePaese:not(.hidden)";
const conferma = "#confermaAlea[open]";

async function toccaPaese(pagina, territorio, potenza) {
  const punto = await pagina.evaluate(async ({ territorio, potenza }) => {
    const mappa = document.querySelector("#map");
    GD_GLOBO.set(false);
    await GD.map.focus([territorio], 0, { top: 160, bottom: 180 });
    const [x, y] = d3.zoomTransform(mappa).apply(GD.map.labelOf(territorio));
    for (const [dx, dy] of [[0, 0], [8, 0], [-8, 0], [0, 8], [0, -8], [16, 0], [-16, 0]]) {
      const px = x + dx, py = y + dy;
      if (document.elementFromPoint(px, py) === mappa && GD.game.state.owner[GD.map.pick(px, py)] === potenza) return [px, py];
    }
    return null;
  }, { territorio, potenza });
  assert.ok(punto, "Il territorio scelto dev'essere toccabile sulla mappa");
  if (width <= 760) await pagina.touchscreen.tap(...punto);
  else await pagina.mouse.click(...punto);
}

(async () => {
  const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
  try {
    const pagina = await browser.newPage();
    const errori = [], invii = [];
    pagina.on("pageerror", (e) => errori.push(e.message));
    pagina.on("request", (r) => {
      if (r.method() === "POST" && /\/api\/(?:diretta\/(?:fronti|guerra)|intervento|attacco|lanci)/.test(new URL(r.url()).pathname)) invii.push(r.url());
    });
    await pagina.setViewport({ width, height, isMobile: width <= 760, hasTouch: width <= 760 });
    await pagina.evaluateOnNewDocument((lingua) => {
      localStorage.setItem("alea.lang", lingua);
      localStorage.setItem("alea.guida", "4");
      localStorage.setItem("alea.suono", "0");
      // I fronti e il mondo arrivano dall'API locale. La battaglia in onda è coperta da test-diretta.
      const originale = window.fetch;
      window.fetch = async (via, ...resto) => {
        const r = await originale(via, ...resto);
        if (!r.ok || typeof via !== "string" || !/^api\/diretta(?:\?|$)/.test(via)) return r;
        const dati = await r.json();
        return new Response(JSON.stringify({ ...dati, scontri: [], prossimo: null }), { headers: r.headers });
      };
    }, lingua);
    await pagina.goto(url, { waitUntil: "load" });
    await pagina.waitForFunction(() => window.GD_SITO?.liveQuindici?.() && !document.querySelector("#bMap").disabled);
    await pagina.$eval("#bMap", (b) => b.click());
    await pagina.evaluate(async () => {
      await AM_UTENTE.load();
      AM_UTENTE.pronto = () => true;
      AM_UTENTE.io = { ...AM_UTENTE.io, punti: 5000 };
    });
    assert.equal(await pagina.$("#bAgisci"), null);
    const { fronti } = await (await fetch(new URL("api/diretta/fronti", url))).json();
    const potenza = fronti.find((f) => f.incidente > f.attuale && f.negoziati < f.attuale).a;
    const territorio = await pagina.evaluate((o) => GD.game.capital(o), potenza);
    await toccaPaese(pagina, territorio, potenza);
    await pagina.waitForSelector(scheda, { visible: true });
    const schedaAzioni = await pagina.$$eval(scheda + " [data-azione]", (bottoni) => bottoni.map((b) => ({
      id: b.dataset.azione, informazioni: [...b.querySelectorAll("small")].filter((s) => getComputedStyle(s).display !== "none").map((s) => s.textContent),
    })));
    for (const id of ["potenziamento", "crisi", "incidente", "negoziati", "guerra", "missile", "nucleare"]) {
      const voce = schedaAzioni.find((a) => a.id === id);
      assert.equal(voce?.informazioni.length, 2, id + " mostra costo ed effetto");
      assert.match(voce.informazioni[1], lingua === "it" ? /monete/ : /coins/);
    }

    const clickAzione = (id) => pagina.click(scheda + ' [data-azione="' + id + '"]');
    const annulla = async () => {
      await pagina.waitForSelector(conferma, { visible: true });
      assert.match(await pagina.$eval(conferma + " button.principale", (b) => b.textContent), lingua === "it" ? /monete/ : /coins/);
      await pagina.click(conferma + " button:not(.principale)");
      await pagina.waitForSelector("#confermaAlea", { hidden: true });
      await pagina.click(azionePaese + " .agback");
      await pagina.waitForSelector(scheda, { visible: true });
    };
    const titoli = lingua === "it" ? ["Incidente di confine", "Negoziati"] : ["Border incident", "Negotiations"];
    for (const [i, id] of ["incidente", "negoziati"].entries()) {
      await clickAzione(id);
      const selettore = azionePaese + " .agfronte:not(:disabled):not([hidden])";
      await pagina.waitForSelector(selettore, { visible: true });
      const esiti = await pagina.$$eval(selettore, (righe) => righe.map((riga) => ({
        nomi: riga.querySelector("b").textContent,
        probabilita: riga.querySelector("small").textContent.split(" · ")[0],
      })));
      const fronte = esiti.find(({ probabilita }) => {
        const [prima, dopo] = probabilita.split(" → ").map((p) => parseFloat(p.replace(",", ".")));
        return id === "incidente" ? dopo > prima : dopo < prima;
      });
      assert.ok(fronte, "Variazione di probabilità per " + titoli[i]);
      await pagina.type(azionePaese + " input[type=search]", fronte.nomi);
      assert.equal(await pagina.$$eval(selettore, (righe) => righe.length), 1);
      await pagina.click(selettore);
      await pagina.waitForSelector(conferma, { visible: true });
      assert.equal(await pagina.$eval(conferma + " h2", (h) => h.textContent), titoli[i]);
      assert.ok((await pagina.$eval(conferma + " p", (p) => p.textContent)).includes(fronte.nomi));
      await annulla();
    }
    await clickAzione("potenziamento");
    await pagina.click(azionePaese + " .agok");
    await annulla();
    await clickAzione("guerra");
    await pagina.waitForSelector(azionePaese + " .agrow:not(:disabled)", { visible: true });
    await pagina.click(azionePaese + " .agrow:not(:disabled)");
    await pagina.waitForSelector(conferma, { visible: true });
    assert.match(await pagina.$eval(conferma + " p", (p) => p.textContent), /→.*5 round/);
    await annulla();
    await clickAzione("crisi");
    await pagina.waitForSelector(azionePaese + " .agok", { visible: true });
    await pagina.click(azionePaese + " .agmb");
    await pagina.waitForSelector(scheda, { visible: true });
    const secondo = fronti.find((f) => f.a === potenza || f.d === potenza);
    const bersaglio = secondo.a === potenza ? secondo.d : secondo.a;
    const capBersaglio = await pagina.evaluate((o) => GD.game.capital(o), bersaglio);
    for (const id of ["missile", "nucleare"]) {
      await clickAzione(id);
      await pagina.waitForSelector(".agmira:not(.hidden)", { visible: true });
      await toccaPaese(pagina, capBersaglio, bersaglio);
      await pagina.waitForSelector(azionePaese + " .agok", { visible: true });
      const titolo = lingua === "it" ? /Missile|Nucleare/ : /Missile|Nuclear/;
      assert.match(await pagina.$eval(azionePaese + " h2", (h) => h.textContent), titolo);
      await pagina.click(azionePaese + " .agmb");
      await pagina.waitForSelector(scheda, { visible: true });
    }
    assert.deepEqual(invii, []);
    assert.deepEqual(errori, []);
    console.log("Scheda paese a " + width + " px (" + lingua + "). Costi, effetti, ricerca, conferma e annullamento verificati.");
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
