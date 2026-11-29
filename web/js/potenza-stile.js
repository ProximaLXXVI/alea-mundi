// Aspetto della partita, condiviso dal browser e dal server delle stanze.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("../../js/flaggen.js"), require("./potenza-motore.js"));
  else root.GD_POT_STILE = factory(root.GD, root.GD_POT);
})(typeof self !== "undefined" ? self : this, function (bandiere, POT) {
  "use strict";

  const rgb = (hex) => [1, 3, 5].map((n) => parseInt(hex.slice(n, n + 2), 16));
  const hex = (rgb) => "#" + rgb.map((n) => Math.round(n).toString(16).padStart(2, "0")).join("");
  const cromatico = (rgb) => Math.max(...rgb) - Math.min(...rgb) >= 30 && Math.max(...rgb) >= 45;
  const valida = (lista) => Array.isArray(lista) && lista.length <= 6 && lista.every((c) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c))
    ? [...new Set(lista.map((c) => c.toLowerCase()))].filter((c) => cromatico(rgb(c))) : null;

  function tavolozza(pixels) {
    const gruppi = new Map();
    for (let i = 0; i < pixels.length; i += 4) {
      const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
      if (pixels[i + 3] < 192 || !cromatico([r, g, b])) continue;
      const chiave = (r >> 5) * 64 + (g >> 5) * 8 + (b >> 5);
      const gruppo = gruppi.get(chiave) || [0, 0, 0, 0];
      gruppo[0]++; gruppo[1] += r; gruppo[2] += g; gruppo[3] += b;
      gruppi.set(chiave, gruppo);
    }
    return [...gruppi.values()].sort((a, b) => b[0] - a[0]).slice(0, 6)
      .map(([n, ...somma]) => hex(somma.map((x) => x / n)));
  }

  const hsv = ([r, g, b]) => {
    const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
    const h = d === 0 ? 0 : max === r ? (g - b) / d : max === g ? 2 + (b - r) / d : 4 + (r - g) / d;
    return [(h + 6) % 6 * 60, max ? d / max : 0, max / 255];
  };
  function daHSV(h, s, v) {
    const f = (n) => { const k = (n + h / 60) % 6; return 255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))); };
    return hex([f(5), f(3), f(1)]);
  }
  const leggibile = (c) => {
    const [h, s, v] = hsv(rgb(c));
    return daHSV(h, Math.max(0.43, Math.min(0.8, s)), Math.max(0.68, Math.min(0.91, v)));
  };
  const distanza = (a, b) => {
    const d = Math.abs(hsv(rgb(a))[0] - hsv(rgb(b))[0]);
    return Math.min(d, 360 - d);
  };

  function assegnaColori(pl, liste) {
    const usati = [];
    for (const [i, p] of pl.entries()) {
      const palette = valida(liste[i]) || [];
      const h = palette.length ? hsv(rgb(palette[0]))[0] : (i * 137 + 36) % 360;
      const alternative = [0, 45, -45, 90, -90, 135, -135, 180].map((d) => daHSV((h + d + 360) % 360, 0.65, 0.82));
      const colori = [...palette.map(leggibile), ...alternative];
      const scelto = colori.find((c) => usati.every((precedente) => distanza(c, precedente) >= 34))
        || colori.reduce((a, b) => Math.min(...usati.map((c) => distanza(b, c))) > Math.min(...usati.map((c) => distanza(a, c))) ? b : a);
      p.colore = scelto;
      usati.push(scelto);
    }
  }

  function conAspetto(s) {
    return s.pl.every((p) => p.colore && (!p.bot || p.bandiera));
  }

  function generaBandiere(s) {
    const R = POT.rng((s.seed ?? s.opz.seed ?? 1) ^ 0x5a18d09e), usate = new Set();
    for (const p of s.pl) {
      if (!p.bot) continue;
      do {
        p.bandiera = bandiere.flagSVG(bandiere.randomFlag(null, R));
      } while (usate.has(p.bandiera));
      usate.add(p.bandiera);
    }
  }

  return { tavolozza, valida, assegnaColori, conAspetto, generaBandiere };
});
