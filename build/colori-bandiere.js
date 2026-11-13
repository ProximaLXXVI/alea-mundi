// Estrae i colori principali delle bandiere reali (per le fonti del progetto ChatGPT)
const puppeteer = require("puppeteer-core");
const path = require("path"), fs = require("fs");
const { pathToFileURL } = require("url");
(async () => {
  const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--allow-file-access-from-files"] });
  const page = await browser.newPage();
  await page.goto(pathToFileURL(path.join(__dirname, "..", "index.html")).href);
  await new Promise((r) => setTimeout(r, 1500));
  const rows = await page.evaluate(async () => {
    const M = GD.META, out = [];
    const load = (src) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
    const c = document.createElement("canvas"); c.width = 90; c.height = 60; const x = c.getContext("2d", { willReadFrequently: true });
    const name = (r, g, b) => {
      const mx = Math.max(r, g, b) / 255, mn = Math.min(r, g, b) / 255, l = (mx + mn) / 2, d = mx - mn;
      const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
      let h = 0;
      if (d) { if (mx === r / 255) h = ((g - b) / 255 / d) % 6; else if (mx === g / 255) h = (b - r) / 255 / d + 2; else h = (r - g) / 255 / d + 4; h *= 60; if (h < 0) h += 360; }
      if (l > 0.9 || (s < 0.12 && l > 0.75)) return "bianco";
      if (l < 0.12) return "nero";
      if (s < 0.15) return "grigio";
      if (h < 15 || h >= 340) return l < 0.35 ? "bordeaux" : "rosso";
      if (h < 40) return l < 0.35 ? "marrone" : "arancione";
      if (h < 70) return "giallo";
      if (h < 165) return "verde";
      if (h < 200) return "azzurro";
      if (h < 255) return l > 0.55 ? "azzurro" : "blu";
      if (h < 300) return "viola";
      return "rosa";
    };
    for (const [id, m] of Object.entries(M)) {
      const src = GD.game.flagSrc(id);
      const img = await load(src);
      if (!img) continue;
      x.clearRect(0, 0, 90, 60); x.drawImage(img, 0, 0, 90, 60);
      const d = x.getImageData(0, 0, 90, 60).data, cl = [];
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 200) continue;
        const r = d[i], g = d[i + 1], b = d[i + 2];
        let best = null, bd = 1e9;
        for (const k of cl) { const dd = (k.r - r) ** 2 + (k.g - g) ** 2 + (k.b - b) ** 2; if (dd < bd) { bd = dd; best = k; } }
        if (best && bd < 55 * 55) { best.n++; best.sr += r; best.sg += g; best.sb += b; }
        else cl.push({ r, g, b, n: 1, sr: r, sg: g, sb: b });
      }
      const tot = cl.reduce((a, k) => a + k.n, 0);
      const top = cl.filter((k) => k.n / tot >= 0.05).sort((a, b) => b.n - a.n).slice(0, 5).map((k) => {
        const r = Math.round(k.sr / k.n), g = Math.round(k.sg / k.n), b = Math.round(k.sb / k.n);
        return `${name(r, g, b)} #${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")} (${Math.round((k.n / tot) * 100)}%)`;
      });
      out.push([m.n, m.en || "", m.cont || "", m.sub || "", top.join(" · ")]);
    }
    return out.sort((a, b) => a[0].localeCompare(b[0], "it"));
  });
  const esc = (s) => (/[",;]/.test(s) ? `"${String(s).replace(/"/g, '""')}"` : s);
  const csv = "paese;nome inglese;continente;area;colori principali della bandiera reale (nome, codice, quota)\n" + rows.map((r) => r.map(esc).join(";")).join("\n") + "\n";
  fs.writeFileSync(path.join(__dirname, "..", "chatgpt-bandiere", "04-colori-bandiere-reali.csv"), "\ufeff" + csv);
  console.log("paesi:", rows.length); console.log(rows.filter((r) => ["Italia", "Romania", "Ucraina", "Kenya", "Brasile"].includes(r[0])).map((r) => r[0] + ": " + r[4]).join("\n"));
  await browser.close();
})();
