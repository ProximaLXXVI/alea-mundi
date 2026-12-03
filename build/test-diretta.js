// Genera dati Live con node server/episodio.js --live15, poi esegui node build/web-build.js.
// Accendi node build/live-serve.mjs 8380. Uso: node build/test-diretta.js [porta=8380].
const assert = require("node:assert/strict");
const puppeteer = require("puppeteer-core");
const { CADENZA_LIVE } = require("../server/diretta");
const url = `http://127.0.0.1:${process.argv[2] || 8380}/`;
const opzioni = { executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true };

async function apri(browser, width, height) {
  const pagina = await browser.newPage();
  const errori = [];
  pagina.on("pageerror", (e) => errori.push(e.message));
  await pagina.setViewport({ width, height, isMobile: width < 700, hasTouch: width < 700 });
  await pagina.evaluateOnNewDocument(() => localStorage.setItem("alea.suono", "0"));
  await pagina.goto(url, { waitUntil: "load" });
  await pagina.waitForFunction(() => window.GD_SITO?.direttaClassica() && !document.querySelector("#bMap").disabled);
  await pagina.click("#bMap");
  return { pagina, errori };
}

async function verificaScontro(pagina, { k, id }, timeout) {
  const risposta = await pagina.waitForResponse(async (r) => {
    if (new URL(r.url()).pathname !== "/api/diretta" || !r.ok()) return false;
    return (await r.json()).scontri.some((s) => s.k === k && s.id === id);
  }, { timeout });
  const { tiro } = (await risposta.json()).scontri.find((s) => s.k === k && s.id === id);
  await pagina.waitForFunction(({ A, D, vince }) => {
    const fight = document.querySelector("#fight");
    if (!fight.matches(".lampo[data-stage='3']:not(.hidden)")) return false;
    const dadi = (lato) => [...fight.querySelectorAll(`#duels .die.${lato}`)].map((d) => Number(d.textContent));
    const uguali = (attesi, visti) => visti.length === 3 && attesi.every((n, i) => n === visti[i]);
    const vincitore = fight.querySelector(".card.win")?.id;
    return uguali(A, dadi("a")) && uguali(D, dadi("d")) && vincitore === ({ a: "cardA", d: "cardD" }[vince]);
  }, { timeout: 25_000 }, tiro);
  return tiro;
}

(async () => {
  const desktop = await puppeteer.launch(opzioni);
  let mobile;
  try {
    // Processi separati: una scheda in background non riproduce il Live.
    mobile = await puppeteer.launch(opzioni);
    const [pc, tel] = await Promise.all([apri(desktop, 1600, 900), apri(mobile, 390, 844)]);
    const dati = await (await fetch(new URL("api/diretta", url))).json();
    assert.ok(dati.classica && dati.quindici && dati.prossimo, "Serve un episodio Live attivo con un prossimo sorteggio");
    assert.equal(dati.ritmo, CADENZA_LIVE);
    assert.equal(dati.prossimo.k % (dati.ritmo / dati.slot), 0);
    const tempo = Math.max(0, dati.prossimo.at - dati.ora) + 35_000;
    const [a, b] = await Promise.all([verificaScontro(pc.pagina, dati.prossimo, tempo), verificaScontro(tel.pagina, dati.prossimo, tempo)]);
    assert.deepEqual(a, b);
    assert.deepEqual([...pc.errori, ...tel.errori], []);
    console.log(`Stesso sorteggio, sei dadi e stesso esito su PC e telefono. Cadenza API: ${dati.ritmo / 60000} minuti.`);
  } finally {
    await Promise.all([desktop.close(), mobile?.close()]);
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
