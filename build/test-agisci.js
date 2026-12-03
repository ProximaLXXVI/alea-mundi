// Uso: node build/test-agisci.js [larghezza=1280] [altezza=900], con live-serve in esecuzione.
// URL e ALEA_LANG permettono di scegliere l'istanza locale e la lingua.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const puppeteer = require("puppeteer-core");
const width = Number(process.argv[2] || 1280), height = Number(process.argv[3] || 900);
const url = process.env.URL || "http://127.0.0.1:8380/";
const prima = process.env.ALEA_PRIMA === "1";
const cartella = process.env.ALEA_SCREEN_DIR;
const fase = process.env.ALEA_SCREEN_PHASE || (prima ? "prima" : "dopo");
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
    if (cartella) fs.mkdirSync(cartella, { recursive: true });
    const scatto = async (stato) => {
      if (!cartella) return;
      const fuori = await pagina.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      assert.equal(fuori, false, "Scorrimento orizzontale in " + stato);
      await pagina.screenshot({ path: path.join(cartella, `${fase}-${lingua}-${width}-${stato}.png`) });
    };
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
    let fronti;
    for (let tentativo = 0; tentativo < 6 && !fronti?.length; tentativo++) {
      ({ fronti } = await (await fetch(new URL("api/diretta/fronti", url))).json());
    }
    assert.ok(fronti?.length, "Servono fronti nel mondo di prova");
    const potenza = fronti.find((f) => f.a === "BRA" || f.a === "USA")?.a ?? fronti[0].a;
    const territorio = await pagina.evaluate((o) => GD.game.capital(o), potenza);
    await toccaPaese(pagina, territorio, potenza);
    await pagina.waitForSelector(scheda, { visible: true });
    const schedaAzioni = await pagina.$$eval(scheda + " [data-azione]", (bottoni) => bottoni.map((b) => ({
      id: b.dataset.azione, informazioni: [...b.querySelectorAll("small")].filter((s) => getComputedStyle(s).display !== "none").map((s) => s.textContent),
    })));
    if (!prima) {
      assert.deepEqual(schedaAzioni.map(({ id }) => id).filter((id) => id !== "contraerea").sort(),
        ["crisi", "guerra", "interrompi-alleanza", "nucleare", "potenziamento", "proposta-alleanza"]);
      const inAttesa = await pagina.evaluate(() => {
        AM_UTENTE.io.timeout = { potenziamento: { pronta: false, prontaTra: 3 } };
        const b = document.createElement("button");
        AM_AZIONI.applicaAttesa(b, "potenziamento");
        delete AM_UTENTE.io.timeout;
        return [b.disabled, b.textContent];
      });
      assert.equal(inAttesa[0], true);
      assert.match(inAttesa[1], /3 round/);
    }
    await scatto("scheda");
    for (const id of ["potenziamento", "crisi", "guerra", "nucleare"]) {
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
    await clickAzione("potenziamento");
    await pagina.click(azionePaese + " .agok");
    await pagina.waitForSelector(conferma, { visible: true });
    await scatto("conferma");
    await annulla();
    await clickAzione("guerra");
    await pagina.waitForSelector(azionePaese + " .agrow:not(:disabled)", { visible: true });
    await scatto("confinanti");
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
    for (const id of ["nucleare"]) {
      await clickAzione(id);
      await pagina.waitForSelector(".agmira:not(.hidden)", { visible: true });
      await scatto("bersaglio");
      await toccaPaese(pagina, capBersaglio, bersaglio);
      await pagina.waitForSelector(azionePaese + " .agok", { visible: true });
      if (!prima) await scatto("anteprima-nucleare");
      const titolo = lingua === "it" ? /Missile|Nucleare/ : /Missile|Nuclear/;
      assert.match(await pagina.$eval(azionePaese + " h2", (h) => h.textContent), titolo);
      await pagina.click(azionePaese + " .agmb");
      await pagina.waitForSelector(scheda, { visible: true });
    }
    if (!prima) {
      await clickAzione("proposta-alleanza");
      const vicini = azionePaese + " .agalleato";
      await pagina.waitForSelector(vicini, { visible: true });
      const righe = await pagina.$$(vicini);
      await righe[0].click();
      const prezzo = () => pagina.$eval(azionePaese + " .agok", (b) => Number(b.textContent.match(/\d+/)[0]));
      assert.equal(await prezzo(), 50);
      if (righe.length >= 2) { await righe[1].click(); assert.equal(await prezzo(), 60); }
      await scatto("inviti");
      await pagina.click(azionePaese + " .agok");
      await pagina.waitForSelector(azionePaese + " .aghead .coin", { visible: true });
      await pagina.click(azionePaese + " .agmb");
      await pagina.waitForSelector(scheda, { visible: true });
    }
    assert.deepEqual(invii, []);
    assert.deepEqual(errori, []);
    console.log("Scheda paese a " + width + " px (" + lingua + "). Costi, effetti, selezione, conferma e annullamento verificati.");
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
