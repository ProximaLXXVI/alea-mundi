// Alea Mundi — generatore di bandiere (SVG) con schemi vessillologici realistici
(function (root, factory) {
  if (typeof module === "object" && module.exports) factory(module.exports);
  else factory(root.GD = root.GD || {});
})(typeof self !== "undefined" ? self : this, function (GD) {

  const PALETTE = {
    rosso: ["#ce1126", "#da291c", "#c8102e", "#bf0a30"],
    blu: ["#002868", "#0038a8", "#003f87", "#0055a4"],
    azzurro: ["#75aadb", "#4189dd", "#00a3dd"],
    verde: ["#007a3d", "#009639", "#006a4e", "#00843d"],
    giallo: ["#fcd116", "#ffce00", "#f7d618"],
    bianco: ["#ffffff"],
    nero: ["#141414"],
    arancio: ["#ff8200", "#f77f00"],
    granata: ["#8d1b3d", "#7b1e2b"],
  };
  const LAYOUTS = ["h3", "v3", "h2", "v2", "h3w", "nordic", "canton", "triangle", "diag", "border", "disc", "cross", "saltire"];
  const EMBLEMS = ["none", "star", "stars", "crescent", "sun", "circle"];
  GD.FLAG_LAYOUTS = {
    h3: "Tricolore orizzontale", v3: "Tricolore verticale", h2: "Bicolore orizzontale", v2: "Bicolore verticale",
    h3w: "Banda centrale larga", nordic: "Croce nordica", canton: "Strisce e cantone", triangle: "Triangolo all'asta",
    diag: "Banda diagonale", border: "Bordo", disc: "Disco centrale", cross: "Croce", saltire: "Croce di Sant'Andrea",
  };
  GD.FLAG_EMBLEMS = { none: "Nessuno", star: "Stella", stars: "Stelle", crescent: "Mezzaluna", sun: "Sole", circle: "Cerchio" };

  const W = 640, H = 480;
  function star(cx, cy, R, rot = -90) {
    const r = R * 0.382;
    let d = "";
    for (let i = 0; i < 10; i++) {
      const a = ((rot + i * 36) * Math.PI) / 180;
      const rr = i % 2 ? r : R;
      d += (i ? "L" : "M") + (cx + rr * Math.cos(a)).toFixed(1) + " " + (cy + rr * Math.sin(a)).toFixed(1);
    }
    return d + "Z";
  }
  function emblemSVG(kind, cx, cy, s, col, bg, n) {
    switch (kind) {
      case "star": return `<path fill="${col}" d="${star(cx, cy, s)}"/>`;
      case "stars": {
        let out = "";
        const k = Math.max(2, Math.min(12, n || 5));
        if (k <= 4) for (let i = 0; i < k; i++) out += `<path fill="${col}" d="${star(cx + (i - (k - 1) / 2) * s * 0.95, cy, s * 0.42)}"/>`;
        else for (let i = 0; i < k; i++) { const a = (i / k) * Math.PI * 2 - Math.PI / 2; out += `<path fill="${col}" d="${star(cx + Math.cos(a) * s * 0.8, cy + Math.sin(a) * s * 0.8, s * 0.2)}"/>`; }
        return out;
      }
      case "crescent":
        return `<circle cx="${cx - s * 0.15}" cy="${cy}" r="${s * 0.75}" fill="${col}"/><circle cx="${cx + s * 0.08}" cy="${cy}" r="${s * 0.62}" fill="${bg}"/><path fill="${col}" d="${star(cx + s * 0.55, cy, s * 0.28, -54)}"/>`;
      case "sun": {
        let rays = "";
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2, b = a + Math.PI / 16;
          rays += `M${(cx + Math.cos(a - 0.12) * s * 0.55).toFixed(1)} ${(cy + Math.sin(a - 0.12) * s * 0.55).toFixed(1)}L${(cx + Math.cos(b - Math.PI / 16) * s).toFixed(1)} ${(cy + Math.sin(b - Math.PI / 16) * s).toFixed(1)}L${(cx + Math.cos(a + 0.12) * s * 0.55).toFixed(1)} ${(cy + Math.sin(a + 0.12) * s * 0.55).toFixed(1)}Z`;
        }
        return `<path fill="${col}" d="${rays}"/><circle cx="${cx}" cy="${cy}" r="${s * 0.5}" fill="${col}"/>`;
      }
      case "circle": return `<circle cx="${cx}" cy="${cy}" r="${s * 0.62}" fill="${col}"/>`;
      default: return "";
    }
  }

  // p = { layout, colors:[c1,c2,c3], emblem, emblemColor, stars }
  GD.flagSVG = function (p) {
    const [a, b, c] = p.colors;
    let body = "", ex = W / 2, ey = H / 2, es = 120, ebg = b;
    switch (p.layout) {
      case "h3": body = `<rect width="640" height="160" fill="${a}"/><rect y="160" width="640" height="160" fill="${b}"/><rect y="320" width="640" height="160" fill="${c}"/>`; es = 70; break;
      case "v3": body = `<rect width="214" height="480" fill="${a}"/><rect x="213" width="214" height="480" fill="${b}"/><rect x="426" width="214" height="480" fill="${c}"/>`; es = 85; break;
      case "h2": body = `<rect width="640" height="240" fill="${a}"/><rect y="240" width="640" height="240" fill="${b}"/>`; ex = 120; ey = 120; es = 70; ebg = a; break;
      case "v2": body = `<rect width="320" height="480" fill="${a}"/><rect x="320" width="320" height="480" fill="${b}"/>`; ex = 160; es = 80; ebg = a; break;
      case "h3w": body = `<rect width="640" height="480" fill="${a}"/><rect y="120" width="640" height="240" fill="${b}"/>`; ex = 200; es = 90; break;
      case "nordic": body = `<rect width="640" height="480" fill="${a}"/><rect x="180" width="110" height="480" fill="${b}"/><rect y="185" width="640" height="110" fill="${b}"/><rect x="210" width="50" height="480" fill="${c}"/><rect y="215" width="640" height="50" fill="${c}"/>`; ex = 90; ey = 92; es = 45; ebg = a; break;
      case "canton": {
        for (let i = 0; i < 7; i++) body += `<rect y="${(i * 480) / 7}" width="640" height="${480 / 7 + 1}" fill="${i % 2 ? b : a}"/>`;
        body += `<rect width="290" height="${(480 * 4) / 7}" fill="${c}"/>`;
        ex = 145; ey = 137; es = 80; ebg = c; break;
      }
      case "triangle": body = `<rect width="640" height="240" fill="${a}"/><rect y="240" width="640" height="240" fill="${b}"/><path fill="${c}" d="M0 0L300 240L0 480Z"/>`; ex = 100; es = 55; ebg = c; break;
      case "diag": body = `<path fill="${a}" d="M0 0H640L0 480Z"/><path fill="${b}" d="M640 0V480H0Z"/><path fill="${c}" d="M0 400L533 0H640V80L107 480H0Z"/>`; ex = 110; ey = 110; es = 55; ebg = a; break;
      case "border": body = `<rect width="640" height="480" fill="${b}"/><rect x="48" y="48" width="544" height="384" fill="${a}"/>`; ebg = a; break;
      case "disc": body = `<rect width="640" height="480" fill="${a}"/>`; ebg = a; es = 140; break;
      case "cross": body = `<rect width="640" height="480" fill="${a}"/><rect x="270" width="100" height="480" fill="${b}"/><rect y="190" width="640" height="100" fill="${b}"/>`; es = 60; ebg = b; break;
      case "saltire": body = `<rect width="640" height="480" fill="${a}"/><path stroke="${b}" stroke-width="80" d="M0 0L640 480M640 0L0 480"/>`; es = 60; ebg = b; break;
    }
    let emb = p.emblem || "none";
    if (p.layout === "disc" && emb === "none") emb = "circle";
    const ecol = p.emblemColor || (p.layout === "disc" ? b : c);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480">${body}${emblemSVG(emb, ex, ey, es, ecol, ebg, p.stars)}</svg>`;
    return "data:image/svg+xml;utf8," + encodeURIComponent(svg);
  };

  const lum = (hex) => { const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };

  // Parametri casuali ma "credibili"; hint = colore (hex) da tenere se possibile
  GD.randomFlag = function (hint, R = Math.random) {
    const pick = (arr) => arr[Math.floor(R() * arr.length)];
    const fams = Object.keys(PALETTE);
    const chosen = [];
    if (hint && /^#[0-9a-f]{6}$/i.test(hint)) chosen.push(hint);
    const useWhite = R() < 0.45;
    if (useWhite) chosen.push("#ffffff");
    const pool = fams.filter((f) => f !== "bianco");
    while (chosen.length < 3) {
      const col = pick(PALETTE[pick(pool)]);
      if (!chosen.includes(col)) chosen.push(col);
    }
    const colors = chosen.slice(0, 3);
    for (let k = colors.length - 1; k > 0; k--) {
      const j = Math.floor(R() * (k + 1));
      [colors[k], colors[j]] = [colors[j], colors[k]];
    }
    const layout = pick(LAYOUTS);
    const emblem = R() < 0.55 ? pick(EMBLEMS.slice(1)) : "none";
    const ec = lum(colors[1]) > 0.6 ? pick(["#ce1126", "#002868", "#141414", "#007a3d"]) : pick(["#ffffff", "#fcd116"]);
    return { layout, colors, emblem, emblemColor: ec, stars: 2 + Math.floor(R() * 9) };
  };
});
