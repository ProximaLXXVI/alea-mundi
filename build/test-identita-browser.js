// node build/test-identita-browser.js galleria.html http://127.0.0.1:8413
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const puppeteer = require("puppeteer-core");
const gallery = process.argv[2], live = process.argv[3];
assert.ok(gallery && live, "Servono la galleria e l'indirizzo del Live locale");

async function main() {
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe",
    headless: true,
    args: ["--enable-unsafe-swiftshader"],
  });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await page.goto(pathToFileURL(path.resolve(gallery)).href);
    const galleryResult = await page.evaluate(async () => {
      const canvas = document.createElement("canvas");
      canvas.width = 36;
      canvas.height = 24;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      const seen = new Map(), errors = [];
      async function read(src) {
        const img = new Image();
        img.src = src;
        await img.decode();
        ctx.clearRect(0, 0, 36, 24);
        ctx.drawImage(img, 0, 0, 36, 24);
        return ctx.getImageData(0, 0, 36, 24).data;
      }
      for (const card of document.querySelectorAll("details article")) {
        const name = card.querySelector("strong").textContent;
        const source = card.querySelector(".mini").src, pixels = await read(source);
        const hash = canvas.toDataURL();
        if (seen.has(hash)) errors.push("Miniature identiche: " + seen.get(hash) + " / " + name);
        seen.set(hash, name);
        if (pixels.some((component, i) => i % 4 === 3 && component !== 255)) errors.push("Trasparenza: " + name);
        const xml = new DOMParser().parseFromString(decodeURIComponent(source.slice(source.indexOf(",") + 1)), "image/svg+xml");
        const symbol = xml.querySelector('svg[viewBox="0 0 48 48"]');
        if (!symbol) continue; // croce a tutta bandiera
        symbol.remove();
        const clean = new XMLSerializer().serializeToString(xml);
        const ground = await read("data:image/svg+xml;utf8," + encodeURIComponent(clean));
        let visible = 0;
        for (let i = 0; i < pixels.length; i += 4) {
          if ([0,1,2].reduce((delta, j) => delta + Math.abs(pixels[i+j] - ground[i+j]), 0) >= 75) visible++;
        }
        if (visible < 6) errors.push("Simbolo minuto o a basso contrasto (" + visible + " pixel): " + name);
      }
      const examples = await Promise.all([...document.querySelectorAll(".front .mini")].map((img) => read(img.src)));
      let minDiff = 1;
      for (let i = 0; i < examples.length; i++) for (let j = i + 1; j < examples.length; j++) {
        const distance = examples[i].reduce((d, x, k) => d + (k % 4 === 3 ? 0 : Math.abs(x - examples[j][k])), 0);
        minDiff = Math.min(minDiff, distance / (36 * 24 * 3 * 255));
      }
      return { images:seen.size, errors, examples:examples.length, minDiff };
    });
    assert.equal(galleryResult.examples, 7);
    assert.ok(galleryResult.minDiff > 0.10, galleryResult.minDiff);
    assert.deepEqual(galleryResult.errors, []);
    console.log("Galleria", galleryResult);

    for (const [width, height, mobile] of [[1440, 900, false], [390, 844, true]]) {
      await page.setViewport({ width, height, isMobile:mobile, hasTouch:mobile });
      const faults = [];
      const error = (err) => faults.push(err.message);
      page.on("pageerror", error);
      await page.goto(live, { waitUntil:"domcontentloaded" });
      await page.waitForFunction(() => window.GD_SITO && window.GD.game.state?.owner.FJI != null);
      const countries = await page.evaluate(async () => {
        const result = [];
        for (const id of ["CHN","COD","FJI"]) {
          const G = GD.game, owner = G.state.owner[id];
          GD_SITO.openScheda(owner);
          const img = document.querySelector("#scBody .sch img");
          await img.decode();
          const res = await fetch(img.src);
          result.push({ id, name:G.name(owner), image:new URL(img.src).pathname, status:res.status,
            width:img.naturalWidth, modern: (await res.text()).includes('viewBox="0 0 90 60"') });
          GD_SITO.closeScheda();
        }
        return result;
      });
      for (const country of countries) {
        assert.match(country.image, /^\/dati\/bandiere\/[0-9a-f]{16}\.svg$/);
        assert.equal(country.status, 200);
        assert.equal(country.width, 900);
        assert.equal(country.modern, true);
      }
      assert.deepEqual(faults, []);
      console.log(width, height, countries.map(({name}) => name));
      page.off("pageerror", error);
    }
  } finally {
    await browser.close();
  }
}
main().catch((err) => { console.error(err); process.exitCode = 1; });
