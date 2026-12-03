// Prova il sito con API locale. Uso: node build/test-potenza-ui.js [porta=8380]
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { mkdirSync } = require("node:fs");
const path = require("node:path");
const puppeteer = require("puppeteer-core");
const url = `http://127.0.0.1:${process.argv[2] || 8380}/potenza.html`;

async function apri(browser, gioco, ruolo, viewport) {
  const contesto = await browser.createBrowserContext();
  const pagina = await contesto.newPage();
  const errori = [];
  pagina.on("pageerror", (errore) => errori.push(errore.message));
  const id = createHash("sha256").update(`test-potenza-ui-${ruolo}`).digest("hex").slice(0, 32);
  await pagina.evaluateOnNewDocument((profilo, origine) => {
    if (location.origin === origine) localStorage.setItem("alea.id", profilo);
  }, id, new URL(url).origin);
  await pagina.setViewport(viewport);
  await pagina.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await pagina.goto(`${url}?gioco=${gioco}`, { waitUntil: "load" });
  await pagina.waitForFunction(() => document.querySelector("#fCasa").options.length === 43);
  return { pagina, errori };
}

async function azione(pagina, pulsante, operazione) {
  const [risposta] = await Promise.all([
    pagina.waitForResponse((r) => r.url().endsWith(`/api/potenza/${operazione}`) && r.request().method() === "POST"),
    pagina.click(pulsante),
  ]);
  if (!risposta.ok()) assert.fail(`Risposta ${risposta.status()} (${operazione}): ${await risposta.text()}`);
}

async function verificaPartita(pagina, posto, casa, turno = 1) {
  await pagina.waitForFunction((t) => window.GD_POTUI.stato()?.turno === t && !document.querySelector("#hud").hidden &&
    document.querySelector("#controlliTurno").hidden, {}, turno);
  const visibile = await pagina.evaluate((p) => ({
    capitale: GD_POTUI.stato().pl[p].casa,
    territori: Object.keys(GD_POTUI.stato().own),
    geometrie: GEO_DATA.topology.objects.countries.geometries.map((g) => g.id),
    carte: document.querySelectorAll("#carte button").length,
    overflow: document.documentElement.scrollWidth - innerWidth,
  }), posto);
  assert.equal(visibile.capitale, casa);
  assert.equal(visibile.territori.length, 42);
  assert.deepEqual(visibile.geometrie.sort(), visibile.territori.sort());
  assert.equal(visibile.carte, 8);
  assert.equal(visibile.overflow, 0);
}

const pronto = (pagina) => pagina.$eval("#bPronto", (b) => b.click());
const aspetto = (pagina) => pagina.evaluate(() => GD_POTUI.stato().pl.map(({ bandiera, colore, bot }) => ({ bandiera, colore, bot })));
const foto = process.env.ALEA_RISIKO_TEST_FOTO;
if (foto) mkdirSync(foto, { recursive: true });
const fotoVista = (pagina, nome) => foto && pagina.screenshot({ path: path.join(foto, nome + ".png") });

async function verificaViste(pagina, casa, larghezza) {
  await pagina.waitForFunction(() => GD_POTUI.vista().globo && GD_POTUI.vista().bandierineGlobo.length > 0);
  const { gettoniGlobo, bandierineGlobo } = await pagina.evaluate(() => GD_POTUI.vista());
  assert.equal(new Set(bandierineGlobo.map((b) => b.id)).size, bandierineGlobo.length);
  for (const flag of bandierineGlobo) {
    const gettone = gettoniGlobo.find((g) => g.id === flag.id);
    assert.ok(gettone && flag.box[0] > gettone.box[2]);
    assert.ok(!gettoniGlobo.some((g) => flag.box[0] < g.box[2] && flag.box[2] > g.box[0] && flag.box[1] < g.box[3] && flag.box[3] > g.box[1]));
  }
  await fotoVista(pagina, "globo-" + larghezza);
  const prima = await pagina.evaluate(() => GD_POTUI.piano());
  await pagina.click("#bVista");
  await pagina.waitForFunction(() => !GD_POTUI.vista().globo && GD_POTUI.vista().gettoniPiatti.length === 42);
  assert.deepEqual(await pagina.evaluate(() => GD_POTUI.piano()), prima);
  await fotoVista(pagina, "piatta-" + larghezza);
  const p = await pagina.evaluate((id) => {
    const { gettoniPiatti, cameraPiatta: { x, y, k } } = GD_POTUI.vista();
    const g = gettoniPiatti.find((t) => t.id === id);
    return [(g.x - x) * k, (g.y - y) * k];
  }, casa);
  if (larghezza === 360) await pagina.touchscreen.tap(...p);
  else await pagina.mouse.click(...p);
  const rinforzo = await pagina.evaluate((id) => GD_POTUI.piano().metti[id], casa);
  assert.equal(rinforzo, (prima.metti[casa] || 0) + 1);
  const zoom = await pagina.evaluate(() => GD_POTUI.vista().cameraPiatta.k);
  await pagina.click(".zoomb button:first-child");
  await pagina.waitForFunction((k) => GD_POTUI.vista().cameraPiatta.k > k * 1.2, {}, zoom);
  if (larghezza === 1280) {
    const x = await pagina.evaluate(() => GD_POTUI.vista().cameraPiatta.x);
    await pagina.mouse.move(640, 430);
    await pagina.mouse.down();
    await pagina.mouse.move(707, 441, { steps: 6 });
    await pagina.mouse.up();
    await pagina.waitForFunction((prima) => Math.abs(GD_POTUI.vista().cameraPiatta.x - prima) > 5, {}, x);
  }
  await pagina.click("#bVista");
  await pagina.waitForFunction(() => GD_POTUI.vista().globo);
  assert.equal(await pagina.evaluate((id) => GD_POTUI.piano().metti[id], casa), rinforzo);
}

function salvaConFormatoPrecedente(codice) {
  const cartella = process.env.ALEA_RISIKO_TEST_SQLITE;
  if (!cartella) return;
  const { DatabaseSync } = require("node:sqlite");
  const db = new DatabaseSync(path.join(cartella, "d1.sqlite"));
  try {
    const { partita } = db.prepare("SELECT partita FROM pot_stanze WHERE codice = ?").get(codice);
    const s = JSON.parse(partita);
    for (const p of s.pl) { delete p.colore; if (p.bot) delete p.bandiera; }
    db.prepare("UPDATE pot_stanze SET partita = ?, versione = versione + 1 WHERE codice = ?").run(JSON.stringify(s), codice);
  } finally { db.close(); }
}

(async () => {
  const opzioni = {
    executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
    headless: true,
  };
  const browser = await puppeteer.launch(opzioni);
  let secondoBrowser;
  try {
    const solo = await apri(browser, "solo", "solista", { width: 360, height: 800, isMobile: true, hasTouch: true });
    await solo.pagina.click("#bMazzo");
    await solo.pagina.waitForFunction(() => document.querySelectorAll("#mazzoCarte button").length === 32);
    assert.equal(await solo.pagina.$$eval("#mazzoCarte button:disabled", (b) => b.length), 24);
    await solo.pagina.click("#mazzoChiudi");
    await solo.pagina.select("#fCasa", "AM19");
    await azione(solo.pagina, "#bInizia", "crea");
    await verificaPartita(solo.pagina, 0, "AM19");
    await verificaViste(solo.pagina, "AM19", 360);
    await solo.pagina.click("#hPotenze");
    assert.equal(await solo.pagina.$eval("#hPotenze", (n) => n.getAttribute("aria-expanded")), "true");
    await solo.pagina.click("#hPotenze");
    await solo.pagina.evaluate(() => GD_POTUI.clic("AM19"));
    assert.match(await solo.pagina.$eval("#selBox", (e) => e.textContent), /Italia/);
    await pronto(solo.pagina);
    await solo.pagina.waitForSelector("#bSalta", { visible: true });
    await solo.pagina.click("#bSalta");
    await verificaPartita(solo.pagina, 0, "AM19", 2);
    const stiliSolo = await aspetto(solo.pagina);
    salvaConFormatoPrecedente(new URL(solo.pagina.url()).searchParams.get("stanza"));
    await solo.pagina.click("#bVista");
    await solo.pagina.reload({ waitUntil: "load" });
    await verificaPartita(solo.pagina, 0, "AM19", 2);
    assert.equal(await solo.pagina.evaluate(() => GD_POTUI.vista().globo), false);
    const dopo = await aspetto(solo.pagina);
    assert.deepEqual(dopo.map((p) => p.bandiera), stiliSolo.map((p) => p.bandiera));
    assert.ok(dopo.every((p) => /^#[0-9a-f]{6}$/.test(p.colore)));

    secondoBrowser = await puppeteer.launch(opzioni);
    const capo = await apri(browser, "multi", "capo", { width: 1280, height: 800 });
    const ospite = await apri(secondoBrowser, "multi", "ospite", { width: 1280, height: 800 });
    await capo.pagina.select("#fCasa", "AM19");
    await capo.pagina.select("#fModo", "classica");
    await capo.pagina.click("#fTutte");
    await azione(capo.pagina, "#bInizia", "crea");
    await capo.pagina.waitForSelector("#pStanza:not(.hidden)");
    const codice = await capo.pagina.$eval("#stCodice", (e) => e.textContent);
    await ospite.pagina.select("#fCasa", "AM22");
    await ospite.pagina.type("#fCodice", codice);
    await azione(ospite.pagina, "#bEntra", "entra");
    await capo.pagina.click("#stMazzo");
    await capo.pagina.waitForFunction(() => document.querySelectorAll("#mazzoCarte button").length === 32);
    assert.equal(await capo.pagina.$$eval("#mazzoCarte button:disabled", (b) => b.length), 0);
    await capo.pagina.$eval("#mazzoCarte button:nth-child(1)", (b) => b.click());
    await capo.pagina.$eval("#mazzoCarte button:nth-child(32)", (b) => b.click());
    await azione(capo.pagina, "#mazzoSalva", "mazzo");
    await capo.pagina.waitForFunction(() => !document.querySelector("#mazzo").open);
    await capo.pagina.waitForFunction(() => !document.querySelector("#stAvvia").disabled);
    await azione(capo.pagina, "#stAvvia", "avvia");
    await Promise.all([verificaPartita(capo.pagina, 0, "AM19"), verificaPartita(ospite.pagina, 1, "AM22")]);
    const condiviso = await aspetto(capo.pagina);
    assert.deepEqual(condiviso, await aspetto(ospite.pagina));
    assert.equal(new Set(condiviso.map((p) => p.colore)).size, condiviso.length);
    const finte = condiviso.filter((p) => p.bot).map((p) => p.bandiera);
    assert.ok(finte.length >= 2 && finte.every((b) => b.startsWith("data:image/svg+xml;utf8,")));
    assert.equal(new Set(finte).size, finte.length);
    await verificaViste(capo.pagina, "AM19", 1280);
    assert.ok(await capo.pagina.evaluate(() => GD_POTUI.stato().pl[0].carte.includes("reduci") && !GD_POTUI.stato().pl[1].carte));
    assert.ok(await ospite.pagina.evaluate(() => GD_POTUI.stato().pl[1].obiettivo && !GD_POTUI.stato().pl[0].obiettivo));
    await capo.pagina.click("#hObiettivo");
    assert.ok(await capo.pagina.$eval("#obiettivoPassi", (n) => n.textContent.includes("/")));
    await capo.pagina.click("#obiettivoChiudi");
    for (const { pagina } of [capo, ospite]) await pagina.evaluate(() => {
      const q = document.querySelector("#quadroTurno");
      window.fasiTurno = [];
      new MutationObserver(() => {
        const f = q.dataset.fase;
        if (f && f !== fasiTurno.at(-1)) fasiTurno.push(f);
      }).observe(q, { attributes: true, attributeFilter: ["data-fase"] });
    });
    await Promise.all([pronto(capo.pagina), pronto(ospite.pagina)]);
    await Promise.all([capo, ospite].map(async ({ pagina }) => {
      await pagina.waitForSelector("#bVeloce", { visible: true });
      await pagina.click("#bVeloce");
    }));
    await Promise.all([verificaPartita(capo.pagina, 0, "AM19", 2), verificaPartita(ospite.pagina, 1, "AM22", 2)]);
    const fasi = await capo.pagina.evaluate(() => fasiTurno);
    assert.deepEqual(fasi, await ospite.pagina.evaluate(() => fasiTurno));
    assert.ok(fasi.includes("classifica") && fasi.includes("fine"));
    assert.deepEqual([...solo.errori, ...capo.errori, ...ospite.errori], []);
    console.log("Chrome a 360 e 1280 px: globo e piatta, bandierine singole, tocco, zoom, ripresa e due browser con lo stesso aspetto.");
  } finally {
    await browser.close();
    await secondoBrowser?.close();
  }
})().catch((errore) => { console.error(errore); process.exitCode = 1; });
