// Alea Mundi — generatore di bandiere composte per gli stati nati in partita.
// Compone le bandiere VERE dei paesi che formano lo stato (scudi partiti, cantoni, quarti, triangoli) con ornamenti
// araldici secondo chi governa o come nasce lo stato. Le stelle rappresentano una federazione o un emblema politico.
// Nome, fondatori e istituzioni danno la stessa ricetta in tutte le modalità.
(function () {
  const GD = (window.GD = window.GD || {});
  const W = 900, H = 600;
  const GOLD = "#d4a52a", GOLD_D = "#6e5110", GOLD_L = "#f2d27a", SILVER = "#dfe3e8", INK = "#2a2118";

  // ---------- utilità ----------
  const hash = (s) => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const lum = (h) => { const [r, g, b] = rgb(h); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
  const dist = (a, b) => { const x = rgb(a), y = rgb(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
  const shade = (h, k) => "#" + rgb(h).map((v) => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k))).toString(16).padStart(2, "0")).join("");
  const f1 = (n) => +n.toFixed(1);
  const flagSrcOf = (iso) => { const M = GD.META && GD.META[iso]; return M && M.f && window.FLAG_DATA ? window.FLAG_DATA[M.f] || null : null; };
  const palette = (iso) => ((window.GD_FLAGCOLORS || {})[iso] || []).filter((x) => x[1] >= 4).map((x) => x[0]);

  // figura araldica (Armoria) di ogni paese: simbolo nazionale o storico
  const ARM = {
    lionRampant: "GBR NLD BEL LUX CZE FIN NOR DNK BGR LKA SGP ARM SEN MKD EST LVA SWE MWI BDI COD GAB BEN ZAF TZA PRY ISL CMR IRN ETH KEN FJI HRV",
    eagle: "DEU POL AUT USA ROU IRQ SYR YEM LBY PSE JOR NGA ZMB KAZ PHL PAN PER COL CHL NAM SDN SSD GHA ISR VEN MEX EGY ECU BOL MDA SVN",
    eagleTwoHeads: "RUS SRB ALB MNE", dragonRampant: "CHN BTN VNM WLS", heron: "JPN UGA KOR", tree: "LBN GNQ CYP HND BLZ",
    palmTree: "SAU ARE KWT QAT BHR OMN HTI MDV", mapleLeaf: "CAN", harp: "IRL", thistle: "SCO", falcon: "UKR AFG",
    swan: "AUS NZL", fleurDeLis: "FRA BIH QUE", crossPattee: "GRC CHE GEO TON MLT SVK", crescent: "TUR PAK DZA TUN MYS AZE MRT COM UZB TKM BRN",
    elephant: "THA CIV LAO IND MMR KHM", camel: "MLI NER TCD SAH SOL SOM DJI", wolfRampant: "ITA SMR", bearRampant: "GRL",
    horseRampant: "MNG KGZ", castle: "ESP PRT AND", crown: "LIE MCO", lionPassant: "LSO SWZ", griffinRampant: "GTM", tower: "DOM NIC",
  };
  const ARM_REG = (sub) => /Northern Africa/.test(sub) ? ["camel", "crescent", "falcon", "palmTree", "horseRampant", "lionPassant", "scorpion", "palace", "column", "lymphad"]
    : /Africa/.test(sub) ? ["lionRampant", "elephant", "heron", "tree", "lionPassant", "rhinoceros", "crocodile", "falcon", "palmTree", "spear", "bowWithArrow", "garb", "sun", "goat", "parrot"]
    : /Eastern Asia/.test(sub) ? ["dragonRampant", "dragonPassant", "heron", "pegasus", "sunInSplendour", "pineTree", "bell", "palace", "cock", "snake"]
    : /South-Eastern Asia/.test(sub) ? ["elephant", "dragonRampant", "heron", "palace", "peacock", "palmTree", "crocodile", "lymphad", "rhinoceros", "sun"]
    : /Southern Asia/.test(sub) ? ["elephant", "lionRampant", "tower", "peacock", "rhinoceros", "palace", "sunInSplendour", "serpent", "horseRampant", "column"]
    : /Western Asia|Central Asia/.test(sub) ? ["falcon", "lionRampant", "horseRampant", "eagle", "camel", "palace", "crescent", "lionPassant", "griffinRampant", "sabresCrossed", "bowWithArrow", "column"]
    : /Europe/.test(sub) ? ["lionRampant", "eagle", "eagleTwoHeads", "tower", "fleurDeLis", "crossPattee", "griffinRampant", "stagPassant", "castle", "bearRampant", "wolfRampant", "boarRampant", "unicornRampant", "lymphad", "drakkar", "key", "oak", "owl", "rose", "harp", "bullPassant", "horseRampant", "raven", "dolphin"]
    : /South America/.test(sub) ? ["eagle", "tree", "horseRampant", "sunInSplendour", "palmTree", "parrot", "falcon", "caravel", "garb", "compassRose"]
    : /America|Caribbean/.test(sub) ? ["palmTree", "heron", "falcon", "eagle", "caravel", "dolphin", "parrot", "anchor", "lighthouse", "sun", "shipWheel"]
    : /Australia|Melanesia|Micronesia|Polynesia/.test(sub) ? ["swan", "heron", "palmTree", "dolphin", "drakkar", "compassRose", "shipWheel", "anchor", "estoile", "salmon"]
    : ["lionRampant", "eagle", "tower", "griffinRampant", "castle", "stagPassant"];
  const ARM_ANY = ["lionRampant", "eagle", "griffinRampant", "tower", "stagPassant", "horseRampant", "falcon", "castle", "dolphin", "owl", "key", "oak", "pegasus", "unicornRampant", "bullPassant", "anchor", "bell", "compassRose"];
  const armName = (iso, t) => {
    for (const k in ARM) if (iso && ARM[k].split(" ").includes(iso)) return k;
    const md = iso && GD.META && GD.META[iso];
    if (md) { const pool = ARM_REG(md.sub || ""); return pool[hash(iso) % pool.length]; }
    return t === "mon" ? "crown" : t === "isl" ? "crescent" : t === "com" ? "gear" : "tower";
  };

  // ---------- ricetta (piccola, salvabile) ----------
  const VERSION = 4;
  const POOLS = {
    pact: [33, 34, 35, 36, 38, 39, 40, 44, 45, 46],
    dual: [14, 25, 26, 33, 34, 35, 39, 40, 45, 46],
    world: [34, 37, 39, 42, 44, 46],
    com: [13, 35, 37, 38, 41, 42, 44],
    isl: [6, 35, 36, 37, 40, 42, 43, 45],
    mil: [9, 23, 33, 36, 38, 40, 41, 45],
    naz: [9, 16, 35, 38, 41],
    mon: [1, 5, 14, 18, 25, 33, 36, 37, 39, 41, 43, 45],
    rep: [2, 7, 19, 33, 34, 35, 36, 37, 38, 40, 42, 44, 45, 46],
  };
  const PALETTES = {
    "Northern Africa": ["#18453b", "#fff1cb", "#a92924", "#cf9849"],
    "Western Africa": ["#174b3f", "#d23c33", "#f2c760", "#fff1cb"],
    "Eastern Africa": ["#172d4c", "#ead18b", "#8e292c", "#1f6049"],
    "Western Asia": ["#1a4a43", "#f7eacf", "#922d35", "#cda052"],
    "Eastern Asia": ["#932b34", "#f7eacf", "#1d384f", "#d1a64c"],
    "Southern Asia": ["#572b52", "#f5d487", "#184632", "#af452e"],
    "Caribbean": ["#173b59", "#f4d778", "#1e6962", "#b93646"],
    "South America": ["#183a59", "#f5db9d", "#187263", "#9b2538"],
    "Northern Europe": ["#183453", "#f5edda", "#913d3a", "#d4aa54"],
  };
  const NEUTRAL = ["#203851", "#f4e9d0", "#914239", "#caa358", "#255947"];
  function typeOf(name, gov, ideo) {
    if (gov === "C") return "com";
    if (gov === "I" || gov === "E" || /^(Califfato|Emirato|Repubblica Islamica)/.test(name)) return "isl";
    if (gov === "G") return "mil";
    if (gov === "D") return ideo === "naz" ? "naz" : "mil";
    if (gov === "M" || gov === "A" || /^(Nuovo )?(Impero|Regno|Regni|Zarato|Sultanato)/.test(name)) return "mon";
    return "rep";
  }
  // info = { members: [iso…] (fondatore per primo), gov, ideo, union }
  function legacyRecipe(name, info) {
    const nome = String(name).normalize("NFC").replace(/[’‘]/g, "'").trim().toLowerCase();
    const m = [];
    for (const iso of info.members || []) if (!m.includes(iso) && flagSrcOf(iso)) m.push(iso);
    const t = typeOf(name, info.gov, info.ideo);
    const origin = info.origin || (info.union ? "pact" : "state");
    const faith = info.faith || (t === "isl" ? "islam" : "unspecified");
    const R = rng(hash([3, nome, origin, faith, info.gov, t, ...m.slice(0, 4)].join("|")));
    const pool = POOLS[origin] || POOLS[t];
    const brit = nome === "impero britannico" && m[0] === "GBR";
    const africa = nome === "stati uniti d'africa" && GD.META?.[m[0]]?.cont === "Africa";
    const comp = brit ? 47 : africa ? 48 : pool[Math.floor(R() * pool.length)];
    const country = m.slice(0, 4).map(palette);
    const region = PALETTES[GD.META?.[m[0]]?.sub] || NEUTRAL;
    const rich = country[0]?.filter((col) => lum(col) > 0.09 && lum(col) < 0.64) || [];
    const varied = (xs) => xs.slice().sort((x, y) => hash(nome + x) - hash(nome + y));
    const base = varied(rich.length && R() < 0.76 ? rich : region.filter((col) => lum(col) < 0.49))[0];
    const candidates = [
      ...country.slice(1).map((colors) => varied(colors)[0]), ...(country[0] || []), ...varied(region), ...NEUTRAL,
      "#fdf7e9", "#111d2e",
    ];
    const cols = [base];
    for (const col of candidates) if (col && cols.every((prev) => dist(prev, col) >= 89)) cols.push(col);
    if (cols.length < 3) cols.push(...NEUTRAL.filter((col) => !cols.includes(col)));
    // Varianti di tintura entro la stessa famiglia, come nelle insegne di stati imparentati.
    const dyes = [-0.13, -0.07, 0, 0.07, 0.14];
    const colors = cols.slice(0, 5).map((color) => shade(color, dyes[Math.floor(R() * dyes.length)]));
    return { v: 3, comp, t, faith, m: m.slice(0, 4), cols: colors, r: Math.floor(R() * 1e9) };
  }

  // ---------- disegno ----------
  function renderLegacy(rec) {
    const R = rng(rec.r || 1);
    let uid = 0;
    const id = (p) => `${p}${++uid}`;
    const defs = [];
    const m = rec.m.length ? rec.m : [];
    const C = rec.cols.slice();
    const a = C[0], b = C[1] || "#ffffff", c = C[2] || GOLD, d = C[3] || shade(a, -0.35);
    const light = (x) => lum(x) > 0.6;
    const img = (iso, x, y, w, h, clip) => { const s = flagSrcOf(iso); return s ? `<image href="${s}" x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}" preserveAspectRatio="none"${clip ? ` clip-path="url(#${clip})"` : ""}/>` : `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}" fill="${a}"${clip ? ` clip-path="url(#${clip})"` : ""}/>`; };
    const clip = (inner) => { const k = id("c"); defs.push(`<clipPath id="${k}">${inner}</clipPath>`); return k; };
    const rect = (x, y, w, h, fill, extra = "") => `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}" fill="${fill}"${extra}/>`;
    const stripesH = (cols, y0 = 0, h = H, x0 = 0, w = W) => cols.map((col, i) => rect(x0, y0 + (i * h) / cols.length, w, h / cols.length + 0.6, col)).join("");
    const goldLine = (x1, y1, x2, y2, wd = 10) => `<path d="M${f1(x1)} ${f1(y1)}L${f1(x2)} ${f1(y2)}" stroke="${GOLD_D}" stroke-width="${wd + 4}"/><path d="M${f1(x1)} ${f1(y1)}L${f1(x2)} ${f1(y2)}" stroke="${GOLD}" stroke-width="${wd}"/>`;

    // figura Armoria per un membro dentro QUESTA bandiera: ogni figura una volta sola (prima: quattro elefanti).
    // chiave "ISO" o "ISO#2" (lo stesso membro ripetuto in un altro quarto prende un'altra figura della sua regione)
    const armFig = new Map(), armUsed = new Set();
    const armOf = (key) => {
      if (key == null) return armName(null, rec.t);
      if (armFig.has(key)) return armFig.get(key);
      const iso = String(key).split("#")[0], md = GD.META && GD.META[iso];
      let nm = armName(iso, rec.t);
      if (armUsed.has(nm) || key !== iso) {
        const pool = (md ? ARM_REG(md.sub || "") : []).concat(ARM_ANY), h = hash(key);
        nm = null;
        for (let i = 0; i < pool.length && !nm; i++) { const c = pool[(h + i) % pool.length]; if (!armUsed.has(c)) nm = c; }
        nm = nm || armName(iso, rec.t);
      }
      armFig.set(key, nm); armUsed.add(nm);
      return nm;
    };

    // --- figure araldiche: stemma vero del paese (a colori) o figura simbolica ricolorata (duotono, con i dettagli) ---
    const EMB = window.GD_EMBLEMS || { own: {}, fig: {} };
    const filt = {};
    const duo = (light) => {
      if (filt[light]) return filt[light];
      const k = id("f"), dk = rgb(shade(light, -0.72)), lt = rgb(light), t = (i) => `${(dk[i] / 255).toFixed(3)} ${(lt[i] / 255).toFixed(3)}`;
      defs.push(`<filter id="${k}" color-interpolation-filters="sRGB"><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncR type="table" tableValues="${t(0)}"/><feFuncG type="table" tableValues="${t(1)}"/><feFuncB type="table" tableValues="${t(2)}"/></feComponentTransfer></filter>`);
      return (filt[light] = k);
    };
    // colore del campo e della figura per un paese: campo = colore principale, figura = colore che stacca di più
    const tinct = (iso) => {
      const p = palette(iso), field = p[0] || a;
      const opts = [GOLD, "#ffffff", ...p.slice(1), "#1c1c1c"];
      let best = opts[0], bd = -1;
      for (const o of opts) { const dd = dist(o, field) + (o === GOLD || o === "#ffffff" ? 40 : 0); if (dd > bd) { bd = dd; best = o; } }
      return { field, fig: best };
    };
    const chargeOf = (iso) => {
      if (EMB.own[iso]) return { own: EMB.own[iso] };
      for (const k in SYM) if (SYM[k].includes(iso)) return { fig: k };
      // nessun simbolo noto: figura tipica della regione, sempre la stessa per lo stesso paese
      const md = iso && GD.META && GD.META[iso], sub = (md && md.sub) || "";
      const pool = /Northern Africa/.test(sub) ? ["hawk", "crescent", "eagle"] : /Africa/.test(sub) ? ["lion", "crane", "tree", "eagle", "hawk"]
        : /Eastern Asia/.test(sub) ? ["dragon", "crane"] : /South-Eastern Asia/.test(sub) ? ["dragon", "temple", "crane"] : /Southern Asia/.test(sub) ? ["wheel", "lion", "temple"]
        : /Western Asia|Central Asia/.test(sub) ? ["hawk", "lion", "eagle"] : /Europe/.test(sub) ? ["lion", "eagle", "eagle2", "tower", "fleur", "cross"]
        : /South America/.test(sub) ? ["eagle", "tree", "crane"] : /America|Caribbean/.test(sub) ? ["tree", "crane", "hawk", "eagle"]
        : /Australia|Melanesia|Micronesia|Polynesia/.test(sub) ? ["swan", "crane", "tree", "trident"] : null;
      if (pool && md) return { fig: pool[hash(iso) % pool.length] };
      return { fig: rec.t === "mon" ? "crown" : rec.t === "isl" ? "crescent" : rec.t === "com" ? "cog" : "tower" };
    };
    // disegna la figura di un paese dentro il riquadro (x, y, w, h); col = colore della figura ricolorata
    function charge(iso, x, y, w, h, col, opt = {}) {
      const AC = window.ARMORIA_CHARGES;
      if (AC && !(opt.own && EMB.own[iso])) {
        const nm = opt.arm || armOf(opt.key || iso), g = AC[nm];
        if (g) {
          // ingombro vero della figura (armoria-bbox.js): riempie il riquadro senza uscire
          const bb = (window.ARMORIA_BBOX || {})[nm] || [50, 50, 100, 100], pad = Math.max(bb[2], bb[3]) * 0.04;
          const vb = [bb[0] - pad, bb[1] - pad, bb[2] + 2 * pad, bb[3] + 2 * pad];
          return `<svg x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}" viewBox="${vb.map(f1).join(" ")}" preserveAspectRatio="xMidYMid meet"><g fill="${col}" stroke="#000"${opt.flip ? ` transform="translate(${f1(2 * (bb[0] + bb[2] / 2))} 0) scale(-1 1)"` : ""}>${g.replace(' id="@"', "")}</g></svg>`;
        }
      }
      const ch = opt.fig ? { fig: opt.fig } : chargeOf(iso);
      const fit = (ar) => { let fw = w, fh = w / ar; if (fh > h) { fh = h; fw = h * ar; } return [x + (w - fw) / 2, y + (h - fh) / 2, fw, fh]; };
      const flip = opt.flip ? (bx, bw) => ` transform="translate(${f1(2 * bx + bw)} 0) scale(-1 1)"` : () => "";
      if (ch.own && !opt.tint) { const [fx, fy, fw, fh] = fit(ch.own.ar); return `<image href="${ch.own.s}" x="${f1(fx)}" y="${f1(fy)}" width="${f1(fw)}" height="${f1(fh)}"${flip(fx, fw)}/>`; }
      const src = ch.own || EMB.fig[ch.fig];
      if (src) { const [fx, fy, fw, fh] = fit(src.ar); return `<image href="${src.s}" x="${f1(fx)}" y="${f1(fy)}" width="${f1(fw)}" height="${f1(fh)}" filter="url(#${duo(col)})"${flip(fx, fw)}/>`; }
      const s = Math.min(w, h), cx = x + w / 2, cy = y + h / 2;
      if (ch.fig === "fleur") return fleur(cx, cy, s * 0.95, col);
      if (ch.fig === "cross") return `<path d="M${f1(cx - s * 0.11)} ${f1(cy - s * 0.45)}h${f1(s * 0.22)}v${f1(s * 0.34)}h${f1(s * 0.34)}v${f1(s * 0.22)}h${f1(-s * 0.34)}v${f1(s * 0.34)}h${f1(-s * 0.22)}v${f1(-s * 0.34)}h${f1(-s * 0.34)}v${f1(-s * 0.22)}h${f1(s * 0.34)}Z" fill="${col}" stroke="${shade(col, -0.6)}" stroke-width="2"/>`;
      if (ch.fig === "crescent") return crescent(cx - s * 0.05, cy, s * 0.42, col);
      if (ch.fig === "cog") return cog(cx, cy, s * 0.36, col);
      if (ch.fig === "crown") return crown(cx, cy + s * 0.32, s * 0.85);
      return tower(cx, cy + s * 0.45, s * 0.7, col);
    }
    function fleur(cx, cy, s, col) {
      const u = (v) => f1(cx + v * s), v = (q) => f1(cy + q * s);
      const d = `M${u(0)} ${v(-0.5)}C${u(0.13)} ${v(-0.33)} ${u(0.13)} ${v(-0.12)} ${u(0.04)} ${v(0.06)}L${u(-0.04)} ${v(0.06)}C${u(-0.13)} ${v(-0.12)} ${u(-0.13)} ${v(-0.33)} ${u(0)} ${v(-0.5)}Z` +
        `M${u(0.05)} ${v(0.04)}C${u(0.12)} ${v(-0.2)} ${u(0.42)} ${v(-0.26)} ${u(0.42)} ${v(-0.05)}C${u(0.42)} ${v(0.07)} ${u(0.32)} ${v(0.1)} ${u(0.26)} ${v(0.02)}C${u(0.3)} ${v(0.1)} ${u(0.2)} ${v(0.16)} ${u(0.08)} ${v(0.1)}Z` +
        `M${u(-0.05)} ${v(0.04)}C${u(-0.12)} ${v(-0.2)} ${u(-0.42)} ${v(-0.26)} ${u(-0.42)} ${v(-0.05)}C${u(-0.42)} ${v(0.07)} ${u(-0.32)} ${v(0.1)} ${u(-0.26)} ${v(0.02)}C${u(-0.3)} ${v(0.1)} ${u(-0.2)} ${v(0.16)} ${u(-0.08)} ${v(0.1)}Z` +
        `M${u(-0.2)} ${v(0.08)}H${u(0.2)}V${v(0.16)}H${u(-0.2)}Z` +
        `M${u(-0.04)} ${v(0.16)}L${u(-0.1)} ${v(0.42)}C${u(-0.02)} ${v(0.36)} ${u(0.02)} ${v(0.36)} ${u(0.1)} ${v(0.42)}L${u(0.04)} ${v(0.16)}Z`;
      return `<path d="${d}" fill="${col}" stroke="${shade(col, -0.6)}" stroke-width="${f1(s * 0.012 + 1)}"/>`;
    }

    // --- forme dello scudo ---
    const heater = (cx, y0, w, h) => { const x0 = cx - w / 2, x1 = cx + w / 2; return `M${f1(x0)} ${f1(y0)}H${f1(x1)}V${f1(y0 + h * 0.5)}C${f1(x1)} ${f1(y0 + h * 0.82)} ${f1(cx + w * 0.2)} ${f1(y0 + h * 0.93)} ${f1(cx)} ${f1(y0 + h)}C${f1(cx - w * 0.2)} ${f1(y0 + h * 0.93)} ${f1(x0)} ${f1(y0 + h * 0.82)} ${f1(x0)} ${f1(y0 + h * 0.5)}Z`; };
    const arch = (cx, y0, w, h) => { const x0 = cx - w / 2, x1 = cx + w / 2; return `M${f1(x0)} ${f1(y0 + h)}V${f1(y0 + h * 0.4)}C${f1(x0)} ${f1(y0 + h * 0.14)} ${f1(cx - w * 0.12)} ${f1(y0 + h * 0.06)} ${f1(cx)} ${f1(y0)}C${f1(cx + w * 0.12)} ${f1(y0 + h * 0.06)} ${f1(x1)} ${f1(y0 + h * 0.14)} ${f1(x1)} ${f1(y0 + h * 0.4)}V${f1(y0 + h)}Z`; };

    // scudo araldico disegnato da Armoria: un membro = campo e figura; due = partito/troncato/trinciato; 3-4 = inquartato
    const contra = (iso, bg) => { const o = [GOLD, "#ffffff", ...palette(iso), "#1c1c1c"]; let best = o[0], bd = -1; for (const x of o) { const dd = dist(x, bg) + (x === GOLD || x === "#ffffff" ? 40 : 0); if (dd > bd) { bd = dd; best = x; } } return best; };
    const SHIELDS = { mon: ["heater", "spanish", "french", "baroque", "renaissance"], rep: ["heater", "spanish", "french", "swiss"], mil: ["heater", "polish", "oldFrench"], naz: ["heater", "polish", "oldFrench", "baroque"], com: ["round", "oval"], isl: ["round", "oval"] };
    const shieldType = (SHIELDS[rec.t] || SHIELDS.rep)[Math.floor(R() * (SHIELDS[rec.t] || SHIELDS.rep).length)];
    function armShield(cx, y0, w, h, list) {
      const A = window.ARMORIA;
      if (!A || !window.ARMORIA_CHARGES) return null;
      const L = list.filter(Boolean).slice(0, 4);
      if (!L.length) return null;
      const tc = L.map(tinct), nm = L.map((iso) => armOf(iso));
      const LINES = ["straight", "straight", "straight", "wavy", "indented", "embattled", "engrailed", "dancetty", "invecked"];
      const line = LINES[Math.floor(R() * LINES.length)];
      const alt = (iso, bg) => { const p = palette(iso).find((x) => dist(x, bg) > 90); return p || (dist("#ffffff", bg) > 90 ? "#ffffff" : GOLD); };
      let coa;
      if (L.length === 1) {
        coa = { t1: tc[0].field, shield: shieldType, charges: [{ charge: nm[0], t: tc[0].fig, p: "e", size: 1.5 }] };
        if (R() < 0.4) { coa.ordinaries = [{ ordinary: "bordure", t: alt(L[0], tc[0].field), line: R() < 0.5 ? "straight" : line }]; coa.charges[0].size = 1.1; coa.charges[0].t = contra(L[0], tc[0].field); }
      } else if (L.length === 2) {
        const t2 = dist(tc[1].field, tc[0].field) > 60 ? tc[1].field : alt(L[1], tc[0].field);
        const v = R(), dv = v < 0.55 ? "perPale" : v < 0.8 ? "perFess" : "perBend", ps = dv === "perPale" ? ["p", "q"] : dv === "perFess" ? ["b", "h"] : ["l", "m"];
        coa = { t1: tc[0].field, shield: shieldType, division: { division: dv, t: t2, line }, charges: [{ charge: nm[0], t: contra(L[0], tc[0].field), p: ps[0], size: dv === "perPale" ? 0.7 : 0.6 }, { charge: nm[1], t: contra(L[1], t2), p: ps[1], size: dv === "perPale" ? 0.7 : 0.6 }] };
      } else {
        const L4 = [L[0], L[1], L[2], L[3] || L[0]], n4 = L4.map((iso, i) => armOf(i === 3 && !L[3] ? iso + "#2" : iso));
        const t2 = dist(tc[1].field, tc[0].field) > 60 ? tc[1].field : alt(L[1], tc[0].field);
        coa = { t1: tc[0].field, shield: shieldType, division: { division: "perCross", t: t2, line: "straight" }, charges: [
          { charge: n4[0], t: contra(L4[0], tc[0].field), p: "j", size: 0.6 }, { charge: n4[1], t: contra(L4[1], t2), p: "l", size: 0.6 },
          { charge: n4[2], t: contra(L4[2], t2), p: "m", size: 0.6 }, { charge: n4[3], t: contra(L4[3], tc[0].field), p: "o", size: 0.6 }] };
      }
      let out;
      try { out = A.draw(id("ar"), coa, 200, {}); } catch (e) { return null; }
      const VB = { round: "13 13 174 174", oval: "28 3 144 194" }[shieldType] || "21 17 158 186";
      return out.replace(/^<svg[^>]*>/, `<svg x="${f1(cx - w / 2)}" y="${f1(y0)}" width="${f1(w)}" height="${f1(h)}" viewBox="${VB}" preserveAspectRatio="xMidYMid meet" overflow="visible" xmlns:xlink="http://www.w3.org/1999/xlink">`)
        .replace(/stroke="#333"\/>\s*<\/svg>$/, `stroke="${GOLD_D}" stroke-width="7"/><path d="${(A.templates.shieldPaths[shieldType] || "")}" fill="none" stroke="${GOLD}" stroke-width="4"/></svg>`);
    }
    // contenuto dello scudo: per ogni membro il suo colore come campo e la sua figura (partito, interzato, inquartato)
    function shieldFill(path, cx, y0, w, h, list) {
      const k = clip(`<path d="${path}"/>`);
      const L = list.slice(0, 4);
      const x0 = cx - w / 2;
      const cell = (iso, x, y, cw, chh, pad = 0.14) => { const t = tinct(iso); return rect(x, y, cw, chh, t.field, ` clip-path="url(#${k})"`) + `<g clip-path="url(#${k})">${charge(iso, x + cw * pad, y + chh * pad, cw * (1 - 2 * pad), chh * (1 - 2 * pad), t.fig)}</g>`; };
      let s = "";
      if (L.length <= 1) s = cell(L[0], x0, y0, w, h * 0.92, 0.1);
      else if (L.length === 2) s = cell(L[0], x0, y0, w / 2, h * 0.85, 0.08) + cell(L[1], cx, y0, w / 2, h * 0.85, 0.08) + rect(x0, y0 + h * 0.85, w, h * 0.15, tinct(L[0]).field, ` clip-path="url(#${k})"`) + `<path d="M${f1(cx)} ${f1(y0)}V${f1(y0 + h)}" stroke="${GOLD}" stroke-width="5" clip-path="url(#${k})"/>`;
      else if (L.length === 3) s = cell(L[0], x0, y0, w / 2, h * 0.5) + cell(L[1], cx, y0, w / 2, h * 0.5) + cell(L[2], x0, y0 + h * 0.5, w, h * 0.42) + rect(x0, y0 + h * 0.92, w, h * 0.08, tinct(L[2]).field, ` clip-path="url(#${k})"`) + `<path d="M${f1(cx)} ${f1(y0)}V${f1(y0 + h * 0.5)}M${f1(x0)} ${f1(y0 + h * 0.5)}H${f1(x0 + w)}" stroke="${GOLD}" stroke-width="5" clip-path="url(#${k})"/>`;
      else s = cell(L[0], x0, y0, w / 2, h * 0.5) + cell(L[1], cx, y0, w / 2, h * 0.5) + cell(L[2], x0, y0 + h * 0.5, w / 2, h * 0.42) + cell(L[3], cx, y0 + h * 0.5, w / 2, h * 0.42) + rect(x0, y0 + h * 0.92, w, h * 0.08, tinct(L[2]).field, ` clip-path="url(#${k})"`) + `<path d="M${f1(cx)} ${f1(y0)}V${f1(y0 + h)}M${f1(x0)} ${f1(y0 + h * 0.5)}H${f1(x0 + w)}" stroke="${GOLD}" stroke-width="5" clip-path="url(#${k})"/>`;
      return s + `<path d="${path}" fill="none" stroke="${GOLD_D}" stroke-width="${f1(w * 0.07)}"/><path d="${path}" fill="none" stroke="${GOLD}" stroke-width="${f1(w * 0.045)}"/><path d="${path}" fill="none" stroke="${GOLD_L}" stroke-width="${f1(w * 0.012)}"/>`;
    }

    // --- ornamenti ---
    function crown(cx, by, cw) {
      const cf = EMB.fig.crown;
      if (cf) { const w = cw * 0.95, h = w / cf.ar; return `<image href="${cf.s}" x="${f1(cx - w / 2)}" y="${f1(by - h * 0.92)}" width="${f1(w)}" height="${f1(h)}"/>`; }
      const u = (x) => f1(cx + x * cw), v = (y) => f1(by + y * cw);
      let s = `<path d="M${u(-0.4)} ${v(0)}Q${u(-0.42)} ${v(-0.52)} ${u(0)} ${v(-0.58)}Q${u(0.42)} ${v(-0.52)} ${u(0.4)} ${v(0)}Z" fill="#9b1b2a"/>`;
      for (const [x1, qx] of [[-0.46, -0.48], [-0.2, -0.16], [0.2, 0.16], [0.46, 0.48]]) s += `<path d="M${u(x1)} ${v(0)}Q${u(qx)} ${v(-0.5)} ${u(0)} ${v(-0.6)}" fill="none" stroke="${GOLD_D}" stroke-width="${f1(cw * 0.075)}"/><path d="M${u(x1)} ${v(0)}Q${u(qx)} ${v(-0.5)} ${u(0)} ${v(-0.6)}" fill="none" stroke="${GOLD}" stroke-width="${f1(cw * 0.05)}"/>`;
      for (let i = 0; i < 9; i++) { const t = i / 8, x = -0.46 + t * 0.92; s += `<circle cx="${u(x)}" cy="${v(-0.02 - 0.03 * Math.sin(t * Math.PI))}" r="${f1(cw * 0.028)}" fill="#fbf5e6" stroke="${GOLD_D}" stroke-width="1"/>`; }
      s += `<rect x="${u(-0.5)}" y="${v(-0.02)}" width="${f1(cw)}" height="${f1(cw * 0.17)}" rx="${f1(cw * 0.03)}" fill="${GOLD}" stroke="${GOLD_D}" stroke-width="${f1(cw * 0.02)}"/>`;
      [["#b3122b", -0.3], ["#1d6b3a", 0], ["#1f3f8a", 0.3]].forEach(([col, x]) => (s += `<rect x="${u(x - 0.05)}" y="${v(0.025)}" width="${f1(cw * 0.1)}" height="${f1(cw * 0.08)}" rx="2" fill="${col}" stroke="${GOLD_D}" stroke-width="1"/>`));
      s += `<circle cx="${u(0)}" cy="${v(-0.68)}" r="${f1(cw * 0.075)}" fill="${GOLD}" stroke="${GOLD_D}" stroke-width="${f1(cw * 0.018)}"/><path d="M${u(0)} ${v(-0.75)}V${v(-0.95)}M${u(-0.07)} ${v(-0.86)}H${u(0.07)}" stroke="${GOLD_D}" stroke-width="${f1(cw * 0.05)}"/><path d="M${u(0)} ${v(-0.75)}V${v(-0.95)}M${u(-0.07)} ${v(-0.86)}H${u(0.07)}" stroke="${GOLD}" stroke-width="${f1(cw * 0.03)}"/>`;
      return s;
    }
    function wreath(cx, cy, r, col, leafCol) {
      let s = "";
      for (const side of [-1, 1]) {
        let stem = "";
        for (let i = 0; i <= 11; i++) {
          const t = 0.12 + (i / 11) * 0.62, ang = Math.PI / 2 + side * t * Math.PI; // dal basso verso l'alto
          const x = cx + Math.cos(ang) * r, y = cy + Math.sin(ang) * r;
          stem += (i ? "L" : "M") + f1(x) + " " + f1(y);
          const rot = (ang * 180) / Math.PI + (side > 0 ? 90 : -90) + side * 25;
          for (const o of [-1, 1]) s += `<ellipse cx="${f1(x + Math.cos(ang) * o * r * 0.06)}" cy="${f1(y + Math.sin(ang) * o * r * 0.06)}" rx="${f1(r * 0.11)}" ry="${f1(r * 0.042)}" transform="rotate(${f1(rot + o * 35)} ${f1(x + Math.cos(ang) * o * r * 0.06)} ${f1(y + Math.sin(ang) * o * r * 0.06)})" fill="${leafCol}" stroke="${shade(leafCol, -0.45)}" stroke-width="1.5"/>`;
        }
        s = `<path d="${stem}" fill="none" stroke="${shade(col, -0.3)}" stroke-width="${f1(r * 0.03)}"/>` + s;
      }
      return s;
    }
    function ribbon(cx, y, w, cols) {
      const k = cols.slice(0, 3), hh = w * 0.055;
      return k.map((col, i) => `<path d="M${f1(cx - w / 2)} ${f1(y - hh * 1.2 + i * hh)}Q${f1(cx)} ${f1(y + hh * 2.2 + i * hh)} ${f1(cx + w / 2)} ${f1(y - hh * 1.2 + i * hh)}" fill="none" stroke="${col}" stroke-width="${f1(hh + 1)}"/>`).join("") + `<path d="M${f1(cx - w / 2)} ${f1(y - hh * 1.7)}Q${f1(cx)} ${f1(y + hh * 1.7)} ${f1(cx + w / 2)} ${f1(y - hh * 1.7)}M${f1(cx - w / 2)} ${f1(y - hh * 1.7 + hh * k.length)}Q${f1(cx)} ${f1(y + hh * 1.7 + hh * k.length)} ${f1(cx + w / 2)} ${f1(y - hh * 1.7 + hh * k.length)}" fill="none" stroke="${GOLD}" stroke-width="2.5"/>`;
    }
    function cog(cx, cy, r, col = GOLD) {
      let p = "";
      const n = 14;
      for (let i = 0; i < n * 2; i++) { const ang = (i / (n * 2)) * Math.PI * 2, rr = i % 2 ? r : r * 1.14, a2 = ang + Math.PI / (n * 2); p += `${i ? "L" : "M"}${f1(cx + Math.cos(ang) * rr)} ${f1(cy + Math.sin(ang) * rr)}L${f1(cx + Math.cos(a2) * rr)} ${f1(cy + Math.sin(a2) * rr)}`; }
      return `<path d="${p}Z" fill="${col}" stroke="${shade(col, -0.6)}" stroke-width="3"/><circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r * 0.78)}" fill="${shade(col, -0.55)}"/>`;
    }
    function wheat(cx, cy, r) {
      let s = "";
      for (const side of [-1, 1]) {
        for (let i = 0; i < 9; i++) {
          const t = 0.1 + (i / 8) * 0.6, ang = Math.PI / 2 + side * t * Math.PI;
          const x = cx + Math.cos(ang) * r, y = cy + Math.sin(ang) * r, rot = (ang * 180) / Math.PI + 90;
          for (const o of [-1, 1]) s += `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(r * 0.075)}" ry="${f1(r * 0.032)}" transform="rotate(${f1(rot + o * 40)} ${f1(x)} ${f1(y)}) translate(${f1(o * r * 0.05)} 0)" fill="${GOLD_L}" stroke="${GOLD_D}" stroke-width="1.5"/>`;
        }
      }
      return s;
    }
    function crescent(cx, cy, r, col, bg) {
      const k = id("m");
      defs.push(`<mask id="${k}"><rect width="${W}" height="${H}" fill="#fff"/><circle cx="${f1(cx + r * 0.32)}" cy="${f1(cy - r * 0.08)}" r="${f1(r * 0.82)}" fill="#000"/></mask>`);
      return `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r)}" fill="${col}" mask="url(#${k})"/>`;
    }
    function sword(cx, cy, len, rot) {
      const w = len * 0.045;
      return `<g transform="rotate(${rot} ${f1(cx)} ${f1(cy)})"><path d="M${f1(cx - w / 2)} ${f1(cy + len * 0.28)}V${f1(cy - len * 0.45)}L${f1(cx)} ${f1(cy - len * 0.55)}L${f1(cx + w / 2)} ${f1(cy - len * 0.45)}V${f1(cy + len * 0.28)}Z" fill="${SILVER}" stroke="#555d66" stroke-width="2"/><rect x="${f1(cx - len * 0.12)}" y="${f1(cy + len * 0.28)}" width="${f1(len * 0.24)}" height="${f1(len * 0.04)}" rx="3" fill="${GOLD}" stroke="${GOLD_D}" stroke-width="2"/><rect x="${f1(cx - w * 0.4)}" y="${f1(cy + len * 0.32)}" width="${f1(w * 0.8)}" height="${f1(len * 0.14)}" fill="#4a2c17"/><circle cx="${f1(cx)}" cy="${f1(cy + len * 0.48)}" r="${f1(w * 0.75)}" fill="${GOLD}" stroke="${GOLD_D}" stroke-width="2"/></g>`;
    }
    function spear(cx, cy, len, rot) {
      return `<g transform="rotate(${rot} ${f1(cx)} ${f1(cy)})"><path d="M${f1(cx)} ${f1(cy + len * 0.5)}V${f1(cy - len * 0.35)}" stroke="#5a3a1c" stroke-width="${f1(len * 0.025)}"/><path d="M${f1(cx)} ${f1(cy - len * 0.55)}C${f1(cx + len * 0.05)} ${f1(cy - len * 0.45)} ${f1(cx + len * 0.04)} ${f1(cy - len * 0.38)} ${f1(cx)} ${f1(cy - len * 0.33)}C${f1(cx - len * 0.04)} ${f1(cy - len * 0.38)} ${f1(cx - len * 0.05)} ${f1(cy - len * 0.45)} ${f1(cx)} ${f1(cy - len * 0.55)}Z" fill="${SILVER}" stroke="#555d66" stroke-width="2"/></g>`;
    }
    function tower(cx, by, w, col) {
      const h = w * 1.1, x0 = cx - w / 2, m = w / 5;
      let p = `M${f1(x0)} ${f1(by)}V${f1(by - h)}`;
      for (let i = 0; i < 5; i++) p += `H${f1(x0 + m * i + (i % 2 ? m : 0))}` + (i % 2 ? "" : `V${f1(by - h)}H${f1(x0 + m * (i + 1))}V${f1(by - h + m * 0.6)}`);
      return `<path d="M${f1(x0)} ${f1(by)}V${f1(by - h)}H${f1(x0 + m)}V${f1(by - h + m * 0.6)}H${f1(x0 + 2 * m)}V${f1(by - h)}H${f1(x0 + 3 * m)}V${f1(by - h + m * 0.6)}H${f1(x0 + 4 * m)}V${f1(by - h)}H${f1(x0 + w)}V${f1(by)}Z" fill="${col}" stroke="${GOLD_D}" stroke-width="3"/><path d="M${f1(cx - m * 0.6)} ${f1(by)}V${f1(by - m * 1.4)}Q${f1(cx)} ${f1(by - m * 2.1)} ${f1(cx + m * 0.6)} ${f1(by - m * 1.4)}V${f1(by)}Z" fill="${INK}"/>`;
    }

    // stemma completo secondo chi governa; s = altezza dello scudo
    function emblem(cx, cy, s, opt = {}) {
      const t = rec.t, w = s * 0.82, y0 = cy - s / 2, list = opt.list || m;
      const isl = t === "isl";
      const path = isl ? arch(cx, y0, w, s) : heater(cx, y0, w, s);
      let back = "", front = "";
      const rich = opt.rich !== false;
      if (t === "mon") { front += crown(cx, y0 - s * 0.02, w * 0.78); if (rich) back += wreath(cx, cy + s * 0.05, s * 0.66, GOLD, R() < 0.5 ? "#3f7a34" : GOLD); }
      else if (t === "rep") { if (rich) back += wreath(cx, cy + s * 0.05, s * 0.66, "#3f7a34", "#3f7a34"); }
      else if (t === "com") { back += cog(cx, cy + s * 0.12, s * 0.52) + (rich ? wheat(cx, cy + s * 0.05, s * 0.7) : ""); }
      else if (t === "isl") front += crescent(cx, y0 - s * 0.05, s * 0.2, GOLD, "#000");
      else if (t === "mil") { back += sword(cx, cy, s * 1.3, -35) + sword(cx, cy, s * 1.3, 35); if (rich) back += wreath(cx, cy + s * 0.05, s * 0.66, GOLD, GOLD); }
      else if (t === "naz") { const v = R(); back += v < 0.4 ? spear(cx, cy, s * 1.45, -32) + spear(cx, cy, s * 1.45, 32) : v < 0.75 ? sword(cx, cy, s * 1.3, -35) + sword(cx, cy, s * 1.3, 35) : ""; if (rich) back += wreath(cx, cy + s * 0.05, s * 0.66, "#3f7a34", R() < 0.5 ? "#3f7a34" : GOLD); if (R() < 0.4) front += tower(cx, y0 - s * 0.01, w * 0.32, GOLD); }
      if (opt.sup && (t === "mon" || t === "naz")) {
        // sostegni ai lati dello scudo (al posto dell'alloro)
        const fig = t === "naz" ? "eagle" : "lion", arm = t === "naz" ? "eagle" : "lionRampant", sw = s * 0.78, sh = s * 0.95;
        back = (t === "naz" ? back : "") + charge(null, cx - w / 2 - sw * 0.92, cy - sh * 0.5, sw, sh, GOLD, { fig, arm, flip: true }) + charge(null, cx + w / 2 - sw * 0.08, cy - sh * 0.5, sw, sh, GOLD, { fig, arm });
      }
      const rib = rich && t !== "isl" ? ribbon(cx, cy + s * 0.6, w * 1.25, palette(list[0] || "").length ? palette(list[0]).slice(0, 3) : [a, b, c]) : "";
      return back + (armShield(cx, y0, w, s, list) || shieldFill(path, cx, y0, w, s, list)) + front + rib;
    }

    // ---------- composizioni ----------
    let body = "";
    const fly = C.length > 1 ? C.slice(1) : [b];
    const poligono = (points, col) => `<path d="${points.map((p, i) => (i ? "L" : "M") + p.join(" ")).join("")}Z" fill="${col}"/>`;
    const inchiostro = (fondo) => [b, c, "#f4eddc", "#17253b"].sort((x, y) =>
      Math.abs(lum(y) - lum(fondo)) - Math.abs(lum(x) - lum(fondo)))[0];
    const disk = (x, y, r, col) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}" fill="${col}"/>`;
    function starAt(x, y, size, col, count = 5) {
      return poligono(Array.from({ length: count * 2 }, (_, i) => {
        const angle = i * Math.PI / count - Math.PI / 2, radius = i % 2 ? size * 0.43 : size;
        return [f1(x + Math.cos(angle) * radius), f1(y + Math.sin(angle) * radius)];
      }), col);
    }
    const isDark = (col) => lum(col) < 0.48;
    const ink = (col) => isDark(col) ? "#faf0ce" : "#172841";
    const contrast = (col, preferred) => Math.abs(lum(col) - lum(preferred)) > 0.30 ? preferred : ink(col);
    const pale = contrast(a, b);
    const field = rect(0, 0, W, H, a);
    const measure = (lo, hi, tiers = 4) => lo + (hi - lo) * Math.floor(R() * tiers) / (tiers - 1);
    const insignia = (x, y, size, col, variant = 0) => {
      if (rec.t === "com" && variant === 0) return starAt(x, y, size * 0.46, col, 5);
      if (rec.faith === "islam" && variant === 0) return crescent(x - size * 0.05, y, size * 0.43, col) + starAt(x + size * 0.23, y, size * 0.13, col, 8);
      if (rec.faith === "lutheran" && variant === 0) return charge(m[0], x - size / 2, y - size / 2, size, size, col, { arm: "crossPattee", fig: "cross" });
      if (rec.faith === "buddhist" && variant === 0) {
        const rim = size * 0.39;
        return disk(x, y, rim, col) + disk(x, y, rim * 0.79, ink(col)) +
          stars(x, y, rim * 0.57, col, 8, rim * 0.10) + starAt(x, y, rim * 0.51, col, 8);
      }
      if (rec.t === "mon" && variant === 0) return crown(x, y + size * 0.20, size * 0.83);
      return charge(m[0], x - size / 2, y - size / 2, size, size, col);
    };
    const stars = (x, y, radius, col, n, size) => Array.from({ length: n }, (_, i) => {
      const angle = i * Math.PI * 2 / n - Math.PI / 2;
      return starAt(x + radius * Math.cos(angle), y + radius * Math.sin(angle), size, col);
    }).join("");
    switch (rec.comp) {
      case 25: { // campo a rombo, due figure accostate nella stessa insegna
        const fondo = lum(a) > 0.65 ? d : a, rombo = inchiostro(fondo);
        body = rect(0, 0, W, H, fondo) + poligono([[80, 296], [421, 47], [846, 296], [421, 553]], c) +
          poligono([[124, 296], [422, 82], [800, 296], [422, 518]], rombo);
        if (m[1]) {
          body += `<path d="M422 149V447" stroke="${inchiostro(rombo)}" stroke-width="5"/>`;
          body += charge(m[0], 223, 217, 174, 159, inchiostro(rombo)) + charge(m[1], 448, 217, 174, 159, inchiostro(rombo));
        } else body += charge(m[0], 290, 174, 272, 244, inchiostro(rombo));
        break;
      }
      case 26: { // trinciato con bordo sottile e figure contrapposte
        const segno = inchiostro(a);
        body = rect(0, 0, W, H, a) + poligono([[0, 470], [900, 96], [900, 600], [0, 600]], b);
        body += `<path d="M0 470L900 96" stroke="${segno}" stroke-width="35"/><path d="M0 470L900 96" stroke="${c}" stroke-width="15"/>`;
        body += charge(m[0], 100, 74, 222, 224, segno);
        if (m[1]) body += charge(m[1], 643, 325, 165, 154, inchiostro(b));
        break;
      }
      case 27: { // insegna a fascia bassa, con figura decentrata
        const segno = inchiostro(a), basso = dist(b, a) > 85 ? b : d;
        body = rect(0, 0, W, H, a) + rect(0, 408, W, 192, basso) +
          rect(0, 394, W, 16, segno) + rect(0, 477, W, 28, c);
        body += charge(m[0], 97, 88, 247, 232, segno);
        break;
      }
      case 28: { // doppio pennone geometrico con grande campo araldico sul battente
        const campo = lum(b) > 0.78 ? d : b, risalto = inchiostro(campo);
        body = rect(0, 0, W, H, campo) + poligono([[0, 0], [570, 0], [280, 300], [570, 600], [0, 600]], risalto) +
          poligono([[0, 0], [505, 0], [217, 300], [505, 600], [0, 600]], a);
        body += charge(m[0], 508, 114, 277, 372, risalto);
        if (m[1]) body += charge(m[1], 48, 227, 135, 146, inchiostro(a));
        break;
      }
      case 29: { // divisione a gradoni e cantonetto
        body = rect(0, 0, W, H, b) + poligono([[0, 0], [720, 0], [720, 145], [535, 145], [535, 293],
          [365, 293], [365, 440], [190, 440], [190, 600], [0, 600]], a);
        body += rect(0, 0, 328, 302, inchiostro(a)) + rect(16, 16, 296, 270, a);
        body += charge(m[0], 55, 49, 215, 208, inchiostro(a));
        if (m[1]) body += rect(620, 548, 280, 52, c);
        break;
      }
      case 30: { // fasce spezzate e scudo all'asta, piccolo e leggibile
        body = stripesH([a, b, a]) + rect(0, 193, W, 13, c) + rect(0, 394, W, 13, c) +
          rect(0, 0, 318, H, d) + rect(306, 0, 12, H, inchiostro(d));
        body += emblem(150, H / 2, 160, { rich: false });
        break;
      }
      case 1: { // grande stemma al centro
        const v = R();
        if (v < 0.45) body = stripesH([a, b, a]) + goldLine(0, 200, W, 200, 8) + goldLine(0, 400, W, 400, 8);
        else if (v < 0.75) body = stripesH([a, b, c].slice(0, 3));
        else body = rect(0, 0, W, H, a) + `<rect x="22" y="22" width="${W - 44}" height="${H - 44}" fill="none" stroke="${GOLD}" stroke-width="10"/>`;
        body += emblem(W / 2, H * 0.52, H * 0.5, { sup: true });
        break;
      }
      case 9: { // grande figura araldica del fondatore sul campo, con bordo
        const margin = measure(28, 66), size = measure(258, 370);
        body = field + `<rect x="0" y="0" width="${W}" height="${H}" fill="none" stroke="${pale}" stroke-width="${f1(margin * 2)}"/>`;
        body += `<rect x="${f1(margin)}" y="${f1(margin)}" width="${f1(W - margin * 2)}" height="${f1(H - margin * 2)}" fill="none" stroke="${c}" stroke-width="12"/>`;
        if (m[1]) body += rect(margin, H - margin - 48, W - margin * 2, 48, contrast(a, tinct(m[1]).field));
        body += charge(m[0], (W - size) / 2, (H - size) / 2, size, size, pale);
        break;
      }
      case 2: { // stemma sulla fascia, verso l'asta
        body = rect(0, 0, W, H, a) + rect(0, H * 0.25, W, H * 0.5, b) + goldLine(0, H * 0.25, W, H * 0.25, 6) + goldLine(0, H * 0.75, W, H * 0.75, 6);
        body += emblem(W * 0.3, H * 0.5, H * 0.38);
        break;
      }
      case 3: { // cantone araldico: bandiera vera del fondatore in alto a sinistra
        const sc = fly.length >= 2 ? [fly[0], fly[1]] : [a, "#ffffff"];
        const n = R() < 0.5 ? 7 : 5;
        for (let i = 0; i < n; i++) body += rect(0, (i * H) / n, W, H / n + 0.6, sc[i % 2]);
        const cw = W * 0.46, ch = H * ((n === 7 ? 4 : 3) / n);
        body += img(m[0], 0, 0, cw, ch) + `<rect x="0" y="0" width="${f1(cw)}" height="${f1(ch)}" fill="none" stroke="${GOLD_D}" stroke-width="14"/><rect x="0" y="0" width="${f1(cw)}" height="${f1(ch)}" fill="none" stroke="${GOLD}" stroke-width="9"/>`;
        if (m[1]) body += emblem(W * 0.74, H * 0.58, H * 0.3, { list: m.slice(1), rich: false });
        break;
      }
      case 4: { // triangolo all'asta con stemma
        const st = fly.length >= 3 ? fly.slice(0, 3) : fly.length === 2 ? [fly[0], fly[1], fly[0]] : [b, a, b];
        body = stripesH(st);
        const tx = W * 0.44;
        body += `<path d="M0 -10L${f1(tx + 22)} ${H / 2}L0 ${H + 10}Z" fill="${GOLD}"/><path d="M0 -10L${f1(tx + 22)} ${H / 2}L0 ${H + 10}Z" fill="none" stroke="${GOLD_D}" stroke-width="4"/><path d="M0 0L${f1(tx)} ${H / 2}L0 ${H}Z" fill="${a}"/>`;
        body += emblem(W * 0.15, H * 0.5, H * 0.3, { rich: rec.t !== "rep" });
        break;
      }
      case 5: { // croce con stemma all'incrocio
        const cx = R() < 0.55 ? W * 0.36 : W / 2, cy = H / 2, cw = 120;
        body = rect(0, 0, W, H, a) + rect(cx - cw / 2 - 14, 0, cw + 28, H, light(b) ? GOLD : "#ffffff") + rect(0, cy - cw / 2 - 14, W, cw + 28, light(b) ? GOLD : "#ffffff") + rect(cx - cw / 2, 0, cw, H, b) + rect(0, cy - cw / 2, W, cw, b);
        body += emblem(cx, cy, H * 0.4);
        break;
      }
      case 6: { // bordo ornamentale
        const bw = 64;
        body = rect(0, 0, W, H, b) + rect(bw, bw, W - 2 * bw, H - 2 * bw, a);
        const kind = Math.floor(R() * 4), bc = c === a ? GOLD : c;
        let p = "";
        if (kind === 0) { // dentato
          const tooth = (x, y, dx, dy, nx, ny) => `M${f1(x)} ${f1(y)}L${f1(x + dx / 2 + nx)} ${f1(y + dy / 2 + ny)}L${f1(x + dx)} ${f1(y + dy)}Z`;
          const n = 14, nv = 9;
          for (let i = 0; i < n; i++) { const x = (i * W) / n; p += tooth(x, 0, W / n, 0, 0, bw * 0.85) + tooth(x, H, W / n, 0, 0, -bw * 0.85); }
          for (let i = 0; i < nv; i++) { const y = (i * H) / nv; p += tooth(0, y, 0, H / nv, bw * 0.85, 0) + tooth(W, y, 0, H / nv, -bw * 0.85, 0); }
          body += `<path d="${p}" fill="${bc}"/>`;
        } else if (kind === 1) { // merlato
          const n = 12, nv = 8, mw = W / n, mh = H / nv;
          for (let i = 0; i < n; i += 2) body += rect(i * mw, 0, mw, bw * 0.55, bc) + rect(i * mw, H - bw * 0.55, mw, bw * 0.55, bc);
          for (let i = 0; i < nv; i += 2) body += rect(0, i * mh, bw * 0.55, mh, bc) + rect(W - bw * 0.55, i * mh, bw * 0.55, mh, bc);
        } else if (kind === 2) { // a scacchi (compone), due colori dei membri
          const n = 15, nv = 10, mw = W / n, mh = H / nv, k2 = tinct(m[1] || m[0]).field;
          const alt = dist(k2, b) > 60 ? k2 : bc;
          for (let i = 0; i < n; i++) body += rect(i * mw, 0, mw, bw, i % 2 ? alt : b) + rect(i * mw, H - bw, mw, bw, (i + nv) % 2 ? alt : b);
          for (let i = 1; i < nv - 1; i++) body += rect(0, i * mh, bw, mh, i % 2 ? alt : b) + rect(W - bw, i * mh, bw, mh, (i + n) % 2 ? alt : b);
        } else { // doppio filetto
          body += `<rect x="${bw * 0.3}" y="${bw * 0.3}" width="${W - bw * 0.6}" height="${H - bw * 0.6}" fill="none" stroke="${bc}" stroke-width="${bw * 0.22}"/>`;
        }
        body += `<rect x="${bw}" y="${bw}" width="${W - 2 * bw}" height="${H - 2 * bw}" fill="none" stroke="${GOLD}" stroke-width="8"/>`;
        if (R() < 0.5) body += charge(m[0], W * 0.28, H * 0.22, W * 0.44, H * 0.56, light(a) ? (tinct(m[0]).fig === "#ffffff" ? GOLD : tinct(m[0]).fig) : GOLD);
        else body += emblem(W / 2, H / 2, H * 0.4);
        break;
      }
      case 7: { // fascia con la figura di ogni membro (una per paese, tutte diverse) su riquadri dei loro colori
        const k = Math.max(1, Math.min(4, m.length)), bh = measure(224, 308), y0 = (H - bh) / 2;
        body = field + rect(0, y0, W, bh, pale) + goldLine(0, y0, W, y0, 7) + goldLine(0, y0 + bh, W, y0 + bh, 7);
        const cw = Math.min(W * 0.3, (W * 0.86) / k), gap = (W - cw * k) / (k + 1);
        for (let i = 0; i < k; i++) {
          const iso = m[i], t = tinct(iso), x = gap + i * (cw + gap), pad = bh * 0.1;
          body += `<rect x="${f1(x)}" y="${f1(y0 + pad)}" width="${f1(cw)}" height="${f1(bh - 2 * pad)}" rx="${f1(bh * 0.08)}" fill="${t.field}" stroke="${GOLD}" stroke-width="5"/>`;
          body += charge(iso, x + cw * 0.12, y0 + pad * 1.6, cw * 0.76, bh - pad * 3.2, t.fig);
        }
        if (rec.t === "isl") body += crescent(W * 0.1, H * 0.13, 36, GOLD);
        else if (rec.t === "mon") body += crown(W / 2, y0 - 10, 90);
        break;
      }
      case 8: { // bandiera d'arme inquartata: in ogni quarto il colore e la figura di un membro (come gli stendardi reali)
        const L = m.length >= 4 ? m.slice(0, 4) : m.length === 3 ? [m[0], m[1], m[2], m[0]] : [m[0], m[1], m[1], m[0]];
        const q = [[0, 0], [W / 2, 0], [0, H / 2], [W / 2, H / 2]];
        L.forEach((iso, i) => { const t = tinct(iso), dup = L.indexOf(iso) < i; body += rect(q[i][0], q[i][1], W / 2, H / 2, t.field) + charge(iso, q[i][0] + W * 0.07, q[i][1] + H * 0.06, W * 0.36, H * 0.38, t.fig, { key: dup ? iso + "#2" : iso }); });
        body += goldLine(W / 2, 0, W / 2, H, 16) + goldLine(0, H / 2, W, H / 2, 16);
        if (R() < 0.6) {
          const r0 = H * 0.13;
          body += `<circle cx="${W / 2}" cy="${H / 2}" r="${f1(r0 + 8)}" fill="${GOLD_D}"/><circle cx="${W / 2}" cy="${H / 2}" r="${f1(r0 + 3)}" fill="${GOLD}"/><circle cx="${W / 2}" cy="${H / 2}" r="${f1(r0)}" fill="${shade(tinct(m[0]).field, -0.35)}"/>`;
          body += rec.t === "mon" ? crown(W / 2, H / 2 + r0 * 0.5, r0 * 1.3) : rec.t === "com" ? cog(W / 2, H / 2, r0 * 0.6) : rec.t === "isl" ? crescent(W / 2 - r0 * 0.05, H / 2, r0 * 0.62, GOLD) : charge(null, W / 2 - r0 * 0.7, H / 2 - r0 * 0.7, r0 * 1.4, r0 * 1.4, GOLD, { arm: rec.t === "mil" ? "sabresCrossed" : rec.t === "naz" ? "eagle" : "oak" });
        }
        break;
      }
      case 10: { // bandiera di guerra: fronte seghettato, spade
        const dk = (x) => shade(x, -0.18);
        const st = fly.length >= 2 ? fly.slice(0, 3).map(dk) : [dk(b), dk(c)];
        body = stripesH(st);
        const x = W * 0.38, n = 8, th = H / n;
        let p = `M0 0H${f1(x)}`;
        for (let i = 0; i < n; i++) p += `L${f1(x + 44)} ${f1(i * th + th / 2)}L${f1(x)} ${f1((i + 1) * th)}`;
        p += `H0Z`;
        body += `<path d="${p}" fill="${GOLD}" transform="translate(12 0)"/><path d="${p}" fill="${dk(a)}"/>`;
        body += emblem(x * 0.48, H / 2, H * 0.36);
        break;
      }
      case 11: { // emblema di regime nel campo
        const fieldCol = rec.t === "com" ? "#b3141c" : rec.t === "isl" ? "#0f6a38" : rec.t === "naz" ? "#1c1c1c" : "#3c4a2c";
        const pc = palette(m[0]).filter((x) => dist(x, fieldCol) > 80).slice(0, 2);
        const band = pc.length ? pc : [GOLD];
        body = rect(0, 0, W, H, fieldCol);
        band.forEach((col, i) => (body += rect(0, H - 70 * (band.length - i), W, 70, col)));
        body += goldLine(0, H - 70 * band.length - 4, W, H - 70 * band.length - 4, 6);
        body += emblem(W * 0.24, H * 0.36, H * 0.34);
        break;
      }
      case 13: { // sole nascente: raggi dal punto all'asta o dal centro, disco con figura
        const cx = measure(241, 480), cy = H / 2, n = measure(10, 18, 5);
        const red = [a, b, c, d].find((color) => { const [r, g, bl] = rgb(color); return r > 125 && r > g * 1.5 && r > bl * 1.45; });
        const rays = rec.t === "com" && R() < 0.65 ? [red || "#a52d30", contrast(red || "#a52d30", c)] : [a, pale];
        body = rect(0, 0, W, H, rays[0]);
        for (let i = 0; i < n; i += 2) {
          const a1 = (i / n) * Math.PI * 2, a2 = ((i + 1) / n) * Math.PI * 2, L2 = W * 1.5;
          body += `<path d="M${f1(cx)} ${f1(cy)}L${f1(cx + Math.cos(a1) * L2)} ${f1(cy + Math.sin(a1) * L2)}L${f1(cx + Math.cos(a2) * L2)} ${f1(cy + Math.sin(a2) * L2)}Z" fill="${rays[1]}"/>`;
        }
        const r0 = measure(115, 161), dc = contrast(rays[0], c);
        body += `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r0 + 12)}" fill="${GOLD_D}"/><circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r0 + 6)}" fill="${GOLD}"/><circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r0)}" fill="${dc}"/>`;
        const fc = light(dc) ? (light(a) ? "#1c1c1c" : a) : GOLD;
        body += rec.t === "com" ? cog(cx, cy, r0 * 0.6, contrast(dc, rays[0])) : charge(m[0], cx - r0 * 0.72, cy - r0 * 0.72, r0 * 1.44, r0 * 1.44, fc);
        break;
      }
      case 14: { // pall (Y): tre campi e una banda dorata che si apre dall'asta
        body = rect(0, 0, W, H / 2, b) + rect(0, H / 2, W, H / 2, c === b ? d : c);
        const y = `M-20 -20L${f1(W * 0.36)} ${H / 2}L${W + 20} ${H / 2}M-20 ${H + 20}L${f1(W * 0.36)} ${H / 2}`;
        body += `<path d="${y}" fill="none" stroke="${GOLD_D}" stroke-width="170" stroke-linejoin="miter"/><path d="${y}" fill="none" stroke="${GOLD}" stroke-width="150" stroke-linejoin="miter"/><path d="${y}" fill="none" stroke="${a}" stroke-width="104" stroke-linejoin="miter"/>`;
        body += `<path d="M0 ${f1(H * 0.2)}L${f1(W * 0.24)} ${H / 2}L0 ${f1(H * 0.8)}Z" fill="${shade(d, -0.2)}"/>`;
        body += emblem(W * 0.08, H / 2, H * 0.2, { rich: false });
        break;
      }
      case 15: { // croce nordica con le bandiere vere dei membri nei quattro quarti
        const L = [m[0], m[1] || m[0], m[2] || m[1] || m[0], m[3] || m[0]], cx = W / 2, cy = H / 2, cw = 80, g = 18; // quarti 3:2 come le bandiere
        const q = [[0, 0, cx, cy], [cx, 0, W - cx, cy], [0, cy, cx, H - cy], [cx, cy, W - cx, H - cy]];
        L.forEach((iso, i) => (body += img(iso, q[i][0], q[i][1], q[i][2], q[i][3])));
        body += rect(cx - cw / 2 - g, 0, cw + 2 * g, H, GOLD) + rect(0, cy - cw / 2 - g, W, cw + 2 * g, GOLD) + rect(cx - cw / 2, 0, cw, H, a) + rect(0, cy - cw / 2, W, cw, a);
        if (R() < 0.6) body += emblem(cx, cy, H * 0.26, { rich: false, list: [m[0]] });
        break;
      }
      case 16: { // palo centrale largo (alla canadese) con la figura del fondatore
        const pc = light(b) && dist(b, a) > 60 ? b : dist("#ffffff", a) > 60 ? "#ffffff" : GOLD;
        body = rect(0, 0, W, H, a) + rect(W / 4, 0, W / 2, H, pc) + goldLine(W / 4, 0, W / 4, H, 8) + goldLine((3 * W) / 4, 0, (3 * W) / 4, H, 8);
        if (R() < 0.6) body += charge(m[0], W * 0.3, H * 0.14, W * 0.4, H * 0.72, light(a) ? "#1c1c1c" : a, { own: true });
        else body += emblem(W / 2, H / 2, H * 0.48);
        break;
      }
      case 17: { // asta dentellata (alla maniera del Golfo) con figura sul battente
        const hc = light(b) && dist(b, a) > 60 ? b : dist("#ffffff", a) > 60 ? "#ffffff" : d, x = W * 0.28, n = 9, th = H / n;
        body = rect(0, 0, W, H, a);
        let p = `M0 0H${f1(x)}`;
        for (let i = 0; i < n; i++) p += `L${f1(x + 46)} ${f1(i * th + th / 2)}L${f1(x)} ${f1((i + 1) * th)}`;
        body += `<path d="${p}H0Z" fill="${hc}"/>`;
        if (rec.t === "isl") body += crescent(W * 0.66, H * 0.5, H * 0.2, light(a) ? "#1c1c1c" : hc);
        else body += charge(m[0], W * 0.5, H * 0.22, W * 0.32, H * 0.56, light(a) ? "#1c1c1c" : hc === "#ffffff" ? GOLD : hc);
        break;
      }
      case 18: { // croce di Sant'Andrea: triangoli di due colori e disco centrale con la figura
        const k2 = m[1] ? tinct(m[1]).field : c, side = dist(k2, a) > 60 ? k2 : d;
        body = `<path d="M0 0H${W}L${W / 2} ${H / 2}Z" fill="${a}"/><path d="M0 ${H}H${W}L${W / 2} ${H / 2}Z" fill="${a}"/><path d="M0 0V${H}L${W / 2} ${H / 2}Z" fill="${side}"/><path d="M${W} 0V${H}L${W / 2} ${H / 2}Z" fill="${side}"/>`;
        const sc = light(b) ? b : GOLD;
        body += `<path d="M0 0L${W} ${H}M${W} 0L0 ${H}" stroke="${sc}" stroke-width="80"/>`;
        const r0 = H * 0.22;
        body += `<circle cx="${W / 2}" cy="${H / 2}" r="${f1(r0 + 8)}" fill="${GOLD}"/><circle cx="${W / 2}" cy="${H / 2}" r="${f1(r0)}" fill="#ffffff"/>`;
        const inchiostroSigillo = (iso) => lum(tinct(iso).field) > 0.67 ? "#17253b" : tinct(iso).field;
        if (rec.v >= 2 && m[1]) {
          body += `<path d="M450 213V387" stroke="${GOLD}" stroke-width="4"/>`;
          body += charge(m[0], 353, 252, 84, 96, inchiostroSigillo(m[0]));
          body += charge(m[1], 463, 252, 84, 96, inchiostroSigillo(m[1]));
        } else body += charge(m[0], W / 2 - r0 * 0.75, H / 2 - r0 * 0.75, r0 * 1.5, r0 * 1.5, tinct(m[0]).field === "#ffffff" ? GOLD : tinct(m[0]).field);
        break;
      }
      case 19: { // onde: fasce ondulate (paesi di mare e di fiumi) e figura in alto all'asta
        body = rect(0, 0, W, H, a);
        const wave = (y0, amp, col) => {
          let p = `M0 ${f1(y0)}`;
          for (let x = 0; x < W; x += W / 6) p += `Q${f1(x + W / 24)} ${f1(y0 - amp)} ${f1(x + W / 12)} ${f1(y0)}T${f1(x + W / 6)} ${f1(y0)}`;
          return `<path d="${p}V${H}H0Z" fill="${col}"/>`;
        };
        const wc = [light(b) ? b : "#ffffff", c === a ? d : c, light(b) ? b : "#ffffff"];
        body += wave(H * 0.52, 26, wc[0]) + wave(H * 0.66, 26, wc[1]) + wave(H * 0.8, 26, wc[2]) + wave(H * 0.92, 20, wc[1]);
        body += charge(m[0], W * 0.06, H * 0.06, W * 0.3, H * 0.38, light(a) ? "#1c1c1c" : GOLD);
        break;
      }
      case 20: { // disco spostato verso l'asta su campo unito, con la figura dentro
        const field = rec.t === "com" ? "#b3141c" : rec.t === "isl" ? "#0f6a38" : d, disc = dist(a, field) > 60 ? a : light(b) ? b : GOLD;
        const cx = W * 0.44, r0 = H * 0.3;
        body = rect(0, 0, W, H, field) + `<circle cx="${f1(cx)}" cy="${H / 2}" r="${f1(r0)}" fill="${disc}"/>`;
        body += charge(m[0], cx - r0 * 0.7, H / 2 - r0 * 0.7, r0 * 1.4, r0 * 1.4, light(disc) ? field : GOLD);
        break;
      }
      case 21: { // banda diagonale dorata tra le bandiere vere di due membri
        const k1 = clip(`<path d="M0 0H${W}L0 ${H}Z"/>`), k2 = clip(`<path d="M${W} 0V${H}H0Z"/>`);
        body = img(m[0], 0, 0, W, H, k1) + img(m[1] || m[0], 0, 0, W, H, k2);
        body += `<path d="M0 ${H}L${W} 0" stroke="${GOLD_D}" stroke-width="120"/><path d="M0 ${H}L${W} 0" stroke="${GOLD}" stroke-width="104"/><path d="M0 ${H}L${W} 0" stroke="${a}" stroke-width="64"/>`;
        if (m.length > 2) body += emblem(W / 2, H / 2, H * 0.24, { rich: false, list: m.slice(2) });
        break;
      }
      case 22: { // scaglioni all'asta, uno dentro l'altro, nei colori dei membri
        body = stripesH(fly.length >= 2 ? [fly[0], fly[1]] : [b, c]);
        const cs = [GOLD, c === a ? d : c, light(b) ? shade(a, -0.3) : "#ffffff", a];
        [0.62, 0.52, 0.42, 0.3].forEach((x, i) => (body += `<path d="M0 0L${f1(W * x)} ${H / 2}L0 ${H}Z" fill="${cs[i]}"/>`));
        body += emblem(W * 0.1, H / 2, H * 0.2, { rich: false });
        break;
      }
      case 23: { // gironato: otto spicchi alternati dal centro, stemma grande
        const pts = [[0, 0], [W / 2, 0], [W, 0], [W, H / 2], [W, H], [W / 2, H], [0, H], [0, H / 2]];
        const g2 = dist(b, a) > 60 ? b : GOLD;
        pts.forEach((p, i) => { const q = pts[(i + 1) % 8]; body += `<path d="M${W / 2} ${H / 2}L${p[0]} ${p[1]}L${q[0]} ${q[1]}Z" fill="${i % 2 ? g2 : a}"/>`; });
        body += `<circle cx="${W / 2}" cy="${H / 2}" r="${f1(H * 0.33)}" fill="${shade(a, -0.35)}" stroke="${GOLD}" stroke-width="10"/>`;
        body += emblem(W / 2, H * 0.5, H * 0.4, { rich: false });
        break;
      }
      case 24: { // fascia all'asta con le bandiere vere dei membri una sopra l'altra, figura sul battente
        const k = Math.max(1, Math.min(4, m.length)), x = W * 0.3;
        body = rect(0, 0, W, H, a);
        for (let i = 0; i < k; i++) body += img(m[i], 0, (i * H) / k, x, H / k);
        for (let i = 1; i < k; i++) body += goldLine(0, (i * H) / k, x, (i * H) / k, 5);
        body += goldLine(x, 0, x, H, 10);
        body += charge(m[0], W * 0.44, H * 0.18, W * 0.44, H * 0.64, light(a) ? "#1c1c1c" : GOLD, { own: true });
        break;
      }
      case 31: { // campo partito con merli, due tradizioni sulle metà del drappo
        const merli = [[0, 0], [420, 0]];
        for (let y = 0; y < H; y += 100) merli.push([420, y + 25], [484, y + 25], [484, y + 75], [420, y + 75]);
        body = rect(0, 0, W, H, b) + poligono([...merli, [420, H], [0, H]], a);
        body += rect(0, 0, 78, H, inchiostro(a)) + rect(0, 0, 54, H, c);
        body += charge(m[0], 120, 169, 253, 262, inchiostro(a));
        if (m[1]) body += charge(m[1], 562, 187, 237, 226, inchiostro(b));
        else body += rect(622, 0, 52, H, c);
        break;
      }
      case 32: { // calotta ad arco all'asta, colori del secondo membro sul battente
        const bordo = dist(c, a) > 85 && dist(c, b) > 85 ? c : inchiostro(a);
        body = rect(0, 0, W, H, a) + `<path d="M0 0H368C622 118 622 482 368 600H0Z" fill="${bordo}"/>` +
          `<path d="M0 0H325C562 128 562 472 325 600H0Z" fill="${b}"/>`;
        body += charge(m[0], 110, 142, 267, 316, inchiostro(b));
        if (m[1]) body += charge(m[1], 631, 215, 182, 170, inchiostro(a));
        else body += rect(780, 0, 32, H, bordo);
        break;
      }
      case 33: { // palo all'asta, con banda stretta al battente
        const width = measure(218, 337);
        body = field + rect(0, 0, width, H, pale) + rect(width, 0, 24, H, c);
        body += insignia(width / 2, 300, width * 0.67, ink(pale));
        if (m[1]) body += charge(m[1], 526, 168, 220, 264, pale);
        else body += rect(793, 0, 32, H, c);
        break;
      }
      case 34: { // anello federale con il numero dei paesi fondatori rappresentati
        const n = Math.max(3, m.length), band = measure(42, 105);
        body = field + rect(0, 0, W, band, c) + rect(0, H - band, W, band, c);
        body += stars(450, 300, measure(135, 190), pale, n, 25);
        body += insignia(450, 300, 166, pale, 1);
        break;
      }
      case 35: { // tricolore verticale, con il segno di stato sul pannello centrale
        const aft = contrast(pale, c), width = measure(218, 305);
        body = rect(0, 0, W, H, pale) + rect(0, 0, width, H, a) + rect(W - width, 0, width, H, aft);
        body += insignia(450, 300, width * 0.64, ink(pale), R() < 0.5 ? 0 : 1);
        break;
      }
      case 36: { // fascia obliqua corta e insegna nell'angolo libero
        const reverse = R() < 0.5, x = reverse ? 710 : 190;
        body = field + (reverse ? poligono([[0, 0], [W, H], [0, H]], c) : poligono([[0, H], [W, 0], [W, H]], c));
        body += `<path d="${reverse ? "M0 0L900 600" : "M0 600L900 0"}" stroke="${pale}" stroke-width="37"/>`;
        body += insignia(x, 166, 205, pale, 1);
        break;
      }
      case 37: { // campo singolo, disco e insegna
        const x = measure(310, 520), r = measure(141, 192);
        body = field + disk(x, 300, r, pale);
        body += insignia(x, 300, r * 1.32, ink(pale), R() < 0.75 ? 0 : 1);
        break;
      }
      case 38: { // due fasce sottili e cantone a tinta piatta
        const b0 = contrast(a, c);
        const y = measure(322, 456), size = measure(265, 375);
        body = field + rect(0, y, W, 31, pale) + rect(0, y + 31, W, 61, b0) + rect(0, y + 92, W, 31, pale);
        body += rect(0, 0, size, 300, b0) + insignia(size / 2, 146, size * 0.61, ink(b0), 1);
        break;
      }
      case 39: { // diagonale federale, a quarti non simmetrici
        const right = contrast(pale, c);
        body = field + rect(0, 0, 330, 290, pale) + rect(330, 290, 570, 310, right);
        body += insignia(620, 146, 184, pale, 1);
        if (m[1]) body += charge(m[1], 75, 345, 180, 188, pale);
        else body += starAt(165, 445, 52, pale, 8);
        break;
      }
      case 40: { // fascia centrale con losanga
        const r = measure(216, 326), aft = contrast(a, c);
        body = field + rect(0, 212, W, 176, pale);
        body += poligono([[450, 80], [450 + r, 300], [450, 520], [450 - r, 300]], aft);
        body += insignia(450, 300, 193, ink(aft), 1);
        break;
      }
      case 41: { // croce spostata verso l'asta, con insegna nel cantone alto
        body = field + rect(0, 238, W, 124, pale) + rect(258, 0, 124, H, pale);
        body += rect(0, 276, W, 48, c) + rect(296, 0, 48, H, c);
        body += insignia(122, 115, 135, pale, 1);
        break;
      }
      case 42: { // banda in capo su un bicolore, figura civica o confessionale
        const mid = contrast(a, c), band = measure(92, 142);
        body = field + rect(0, 0, W, band, pale) + rect(0, H - band, W, band, mid);
        body += insignia(measure(241, 515), 295, 218, pale);
        break;
      }
      case 43: { // stendardo con bordura e una sola figura grande
        body = rect(0, 0, W, H, pale) + rect(52, 52, 796, 496, a) + rect(82, 82, 736, 436, c) + rect(99, 99, 702, 402, a);
        body += insignia(450, 301, 282, pale);
        break;
      }
      case 44: { // banda orizzontale larga con tre emblemi civici
        const band = measure(250, 342), y = 300, color = ink(pale);
        body = field + rect(0, y - band / 2, W, band, pale);
        body += insignia(450, y, 204, color, rec.t === "com" ? 0 : 1);
        for (const [i, x] of [176, 724].entries()) {
          body += m[i + 1] ? charge(m[i + 1], x - 61, y - 61, 122, 122, color) : starAt(x, y, 55, color, 5);
        }
        break;
      }
      case 45: { // mantello dalla base, adatto alle insegne regionali
        const half = measure(300, 450);
        body = field + poligono([[450 - half, 600], [450, 181], [450 + half, 600]], pale);
        body += rect(0, 0, W, measure(38, 96), contrast(a, c)) + insignia(450, 448, 145, ink(pale), 1);
        break;
      }
      case 46: { // due campi collegati da un simbolo comune
        const split = measure(353, 566);
        body = field + rect(split, 0, W - split, H, c) + disk(split, 300, 151, pale);
        body += insignia(split, 300, 208, ink(pale), 1);
        break;
      }
      case 47: { // insegna britannica, cantone originale e distintivo dinastico
        body = rect(0, 0, W, H, "#13294b") + img("GBR", 0, 0, 465, 232);
        body += charge("GBR", 565, 180, 251, 294, "#e7bf5f", { arm: "lionRampant" });
        break;
      }
      case 48: { // insegna panafricana di fantasia, segno federale e fasce
        body = rect(0, 0, W, H, "#163b35") + rect(0, 0, W, 121, "#9e3435") + rect(0, 121, W, 22, "#e7b857");
        body += rect(0, 478, W, 122, "#202a35") + rect(0, 456, W, 22, "#e7b857");
        body += stars(450, 301, 115, "#f0cf73", 5, 20) + disk(450, 301, 43, "#f0cf73");
        break;
      }
      default: { // 12: geometria pura con fimbriature
        const v = R();
        if (v < 0.5) {
          body = `<path d="M0 0H${W}L0 ${H}Z" fill="${a}"/><path d="M${W} 0V${H}H0Z" fill="${b}"/>`;
          body += `<path d="M0 ${H}L${W} 0" stroke="${GOLD}" stroke-width="150"/><path d="M0 ${H}L${W} 0" stroke="${c === b || c === a ? d : c}" stroke-width="112"/>`;
          body += emblem(W * 0.2, H * 0.3, H * 0.3, { rich: false });
        } else {
          body = stripesH(fly.length >= 2 ? [fly[0], fly[1]] : [b, c]);
          body += `<path d="M0 0L${W * 0.5} ${H / 2}L0 ${H}Z" fill="${GOLD}"/><path d="M0 0L${W * 0.42} ${H / 2}L0 ${H}Z" fill="${c}"/><path d="M0 0L${W * 0.3} ${H / 2}L0 ${H}Z" fill="${a}"/>`;
          body += emblem(W * 0.105, H * 0.5, H * 0.22, { rich: false });
        }
      }
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><defs>${defs.join("")}</defs>${field}${body}</svg>`;
    return "data:image/svg+xml;utf8," + encodeURIComponent(svg);
  }


  // Modelli locali: forme grandi, senza contorni sottili o stemmi denaturalizzati.
  const REGIONS = {
    nordamerica: { motifs: ["bear", "maple", "prairie", "divide"], colors: ["#223654", "#9a3436", "#245750"] },
    mesoamerica: { motifs: ["quetzal", "terrace", "maize", "volcano"], colors: ["#176557", "#283e65", "#813d3d"] },
    caraibi: { motifs: ["shell", "hibiscus", "cays", "tradeWind"], colors: ["#124f70", "#13746e", "#683a5e"] },
    sudamerica: { motifs: ["condor", "andean", "riverFork", "ceiba", "rhea"], colors: ["#254c64", "#1b6549", "#833e37"] },
    nordico: { motifs: ["fjord", "polarStar", "spruce", "pineCone"], colors: ["#183d62", "#8b333d", "#336765"] },
    "europa-nord": { motifs: ["harp", "breakwater", "oak", "tower"], colors: ["#1b4062", "#315c53", "#734153"] },
    "europa-ovest": { motifs: ["oak", "tower", "fleur", "chamois"], colors: ["#294167", "#7b3748", "#346444"] },
    "europa-sud": { motifs: ["olive", "amphora", "harbor", "rosette"], colors: ["#255271", "#7c3437", "#455c37"] },
    "europa-est": { motifs: ["stork", "sheaf", "nineLozenges", "oak"], colors: ["#345681", "#863a42", "#515078"] },
    "maghreb-nilo": { motifs: ["dune", "palm", "atlasic", "lotusNile"], colors: ["#285744", "#884038", "#38466d"] },
    "africa-ovest": { motifs: ["baobab", "calabash", "millet", "wovenKite"], colors: ["#285c45", "#8a3d2e", "#706332"] },
    congo: { motifs: ["okapi", "riverBend", "canopy", "raffia"], colors: ["#1b5348", "#2e5272", "#86452c"] },
    "africa-est": { motifs: ["crestedCrane", "rift", "acacia", "coffee"], colors: ["#305544", "#793934", "#335574"] },
    "africa-sud": { motifs: ["protea", "oryx", "karoo", "zambezi"], colors: ["#27565a", "#8a4833", "#52476c"] },
    "asia-ovest": { motifs: ["datePalm", "dune", "cedar", "waterGate"], colors: ["#205448", "#893e39", "#37496e"] },
    "asia-centrale": { motifs: ["tulpar", "yurt", "pamir", "steppeWind"], colors: ["#25616a", "#873a33", "#425987"] },
    "asia-sud": { motifs: ["lotus", "himalaya", "mango", "delta"], colors: ["#653b61", "#235e54", "#884130"] },
    "asia-est": { motifs: ["radiance", "riverSeal", "ginkgo", "crane"], colors: ["#8e3038", "#2e4d69", "#335c54"] },
    "asia-sudest": { motifs: ["hornbill", "terrace", "mekong", "monsoon"], colors: ["#255f5e", "#543b64", "#8a3934"] },
    australasia: { motifs: ["fern", "emu", "southernSky", "reef"], colors: ["#1f4c68", "#415e46", "#884e38"] },
    pacifico: { motifs: ["outrigger", "tapa", "reef", "oceanBird"], colors: ["#175b74", "#237273", "#643c65"] },
    transregionale: { motifs: ["compass", "ring", "beacon"], colors: ["#254563", "#633c5e", "#2b6257"] },
  };
  const CULTURAL_MOTIFS = {
    ar: ["eightPoint", "datePalm", "waterGate", "interlace"], mg: ["wovenKite", "atlasic", "eightPoint"],
    ir: ["interlace", "cedar", "waterGate"], tr: ["tulpar", "eightPoint"], ca: ["atlasic", "chamois"],
    sin: ["riverSeal", "ginkgo", "radiance"], jp: ["radiance", "monsoon"], kor: ["crane", "riverSeal"],
    lah: ["maize", "terrace", "quetzal", "condor", "andean"], bra: ["riverFork", "ceiba"],
    hrn: ["rift", "coffee"], eaf: ["crestedCrane", "acacia"], caf: ["riverBend", "raffia"], nor: ["fjord", "spruce"],
  };
  const HABITATS = {
    archipelago: ["cays", "shell", "outrigger", "reef", "oceanBird", "monsoon"], coast: ["breakwater", "harbor", "tradeWind", "beacon"],
    mountain: ["divide", "volcano", "andean", "atlasic", "pamir", "himalaya", "rift", "chamois"], inland: ["prairie", "millet", "yurt", "tulpar"],
    desert: ["dune", "palm", "datePalm", "karoo", "oryx"], rainforest: ["ceiba", "canopy", "raffia", "okapi", "hornbill", "quetzal"],
    river: ["delta", "riverFork", "riverSeal", "riverBend", "mekong", "zambezi", "waterGate", "lotusNile"],
    boreal: ["fjord", "spruce", "pineCone", "polarStar", "maple", "bear"], plains: ["prairie", "maize", "rhea", "sheaf", "steppeWind"],
  };
  const FORMS = {
    pact: ["diamond", "quarter", "triskelion", "vertical", "doubleChevron", "disk", "stepped"],
    world: ["octagon", "doubleChevron", "diagonal", "border", "radial"],
    realm: ["diagonal", "saltire", "doubleChevron", "pale", "stepped", "triskelion", "border"],
    claim: ["border", "pale", "quarter", "split", "saltire", "diagonal"],
    dual: ["split", "diagonal", "quarter", "diamond", "pale", "stepped"],
    coup: ["diagonal", "chevron", "horizontal", "border", "disk", "pale", "vertical", "octagon"],
    civil: ["chevron", "vertical", "disk", "pale", "diagonal", "stepped"],
    revolt: ["chevron", "vertical", "disk", "pale", "triskelion", "split"],
    state: ["horizontal", "vertical", "disk", "chevron", "border", "diagonal", "split", "pale"],
  };
  const GOVERNMENT = {
    mon: ["border", "quarter", "pale", "saltire", "vertical"], rep: ["disk", "vertical", "split", "diamond", "triskelion"],
    mil: ["doubleChevron", "diagonal", "chevron", "pale", "stepped"], naz: ["chevron", "split", "pale", "border"],
    com: ["radial", "disk", "vertical", "diagonal", "horizontal"], isl: ["octagon", "border", "diamond", "pale", "split"],
  };
  const KNOWN = {
    "impero britannico": ["royalQuarter", "britishLions", "GBR"],
    "stati uniti d'africa": ["adinkraField", "federalSun", "Africa"],
    "repubblica unita delle americhe": ["doubleChevron", "compass", "America"],
    "repubblica unita d'europa": ["octagon", "ring", "Europe"],
    "repubblica della cina": ["split", "riverSeal", "CHN"],
    "direttorio militare del rd del congo": ["diagonal", "riverBend", "COD"],
    "repubblica delle figi": ["stepped", "outrigger", "FJI"],
  };

  function recipe(name, info) {
    const fullname = String(name).normalize("NFC").replace(/[’‘]/g, "'").trim().toLowerCase();
    const m = (info.members || []).filter((id) => GD.META?.[id]).slice(0, 4);
    const fallback = { area: "transregionale", culture: "", continent: "", terrain: "inland", climate: "temperate", shore: "inland" };
    const p = info.profile || window.GD_POLITICA?.flagProfile(GD.META, m, m) || fallback;
    const origin = info.origin || (info.union ? "pact" : "state"), t = typeOf(name, info.gov, info.ideo);
    const faith = info.faith || "unspecified";
    const special = KNOWN[fullname];
    const matched = special && (special[2] === m[0] || p.continent.includes(special[2]));
    const design = matched ? window.GD_POLITICA?.flagProfile(GD.META, m, m) || p : p;
    const R = rng(hash([VERSION, fullname, origin, t, info.gov, faith, p.area, p.culture, design.terrain, design.climate, design.shore, ...m].join("|")));
    const pick = (values) => values[Math.floor(R() * values.length)];
    const regional = REGIONS[p.area] || REGIONS.transregionale;
    const local = regional.motifs;
    const cultural = (CULTURAL_MOTIFS[p.culture] || []).filter((x) => local.includes(x) || ["eightPoint", "interlace"].includes(x));
    const landscape = local.filter((x) => (HABITATS[design.terrain] || []).includes(x));
    const spiritual = faith === "islam" ? ["crescent", "eightPoint", "interlace"] :
      faith === "buddhist" ? ["dharma", "lotus"] : faith === "lutheran" ? ["nordicCross"] : [];
    const institutional = info.union ? (p.continent === "Europe" ? ["ring", "rosette"] :
      p.continent.includes("America") ? ["linkedDiamond"] : p.continent === "Africa" ? ["federalSun"] : []) :
      t === "com" ? (["europa-est", "asia-est", "asia-sudest"].includes(p.area) ? ["equipment"] :
        p.continent.includes("America") ? ["risingStar"] : []) :
      t === "mon" && p.continent === "Europe" ? ["diadem"] : [];
    let motif = pick([...landscape, ...landscape, ...cultural, ...local]);
    if (spiritual.length && R() < 0.78) motif = pick(spiritual);
    else if (institutional.length && R() < 0.30) motif = pick(institutional);
    const established = design.area === "nordico" && (t === "mon" || t === "rep" || faith === "lutheran");
    const natureForms = design.terrain === "archipelago" ? ["triskelion", "stepped"] :
      design.terrain === "mountain" ? ["chevron", "diamond"] : design.terrain === "river" ? ["split", "diagonal"] :
      design.terrain === "desert" ? ["border", "octagon"] : design.climate === "rainforest" ? ["adinkraField", "pale"] :
      design.shore === "coast" ? ["triskelion"] : ["border"];
    let comp = pick([...(FORMS[origin] || FORMS.state), ...GOVERNMENT[t], ...natureForms]);
    if (established && R() < 0.38) comp = "nordic";
    if (matched) [comp, motif] = special;
    const origins = m.map(palette);
    const shades = regional.colors.map((c) => shade(c, (Math.floor(R() * 11) - 5) / 31));
    const founder = (origins[0] || []).filter((c) => lum(c) > 0.13 && lum(c) < 0.49);
    const dark = shade(pick(founder.length && R() < 0.55 ? founder : shades), -0.04 - R() * 0.13);
    const light = pick(["#fff2d4", "#f9f5e8", "#e8f4f2", "#f2dab0", "#eee2ce"]);
    const partner = (origins[1] || []).filter((col) => lum(col) > 0.18 && lum(col) < 0.64 && dist(dark, col) > 85);
    const regionalAccents = design.climate === "desert" ? ["#d5a05b", "#b76d40", "#297672"] :
      design.climate === "boreal" ? ["#a2bfcc", "#b7534a", "#47867e"] : design.climate === "rainforest" ? ["#47895c", "#b56343", "#d9aa55"] :
      design.climate === "tropical" ? ["#4f9a81", "#e2ad59", "#bb554d", "#5796af"] :
      ["#d2a052", "#458a78", "#ba594d", "#6d94b3", "#8d5680"];
    const complementary = regionalAccents.filter((c) => dist(c, dark) > 67);
    const accent = shade(pick(partner.length ? partner : complementary.length ? complementary : regionalAccents), (R() - .5) * .20);
    return { v: VERSION, comp, motif, ...p, t, m, cols: [dark, light, accent], variant: Math.floor(R() * 8), r: Math.floor(R() * 1e9) };
  }

  // Ogni simbolo ha un riquadro 48 × 48, con tratti larghi almeno quattro unità.
  const SYMBOLS = {
    bear: "M3 32v-8l6-7 8 1 4-5h10l7 5 7 2v12h-5l-2-5h-7l-1 9h-6l-2-9h-9l-2 9H5l2-4Z",
    maple: "m24 3 5 11 6-4-2 11 10-3-3 7 5 5-15 4 1 5-5-2v8h-4v-8l-5 2 1-5-15-4 5-5-3-7 10 3-2-11 6 4Z",
    prairie: "M3 34Q14 22 26 27t19-9v9Q34 39 22 35T3 43Zm0-10Q14 13 26 18T45 9v6Q34 26 22 23T3 31Z",
    divide: "m1 38 15-26 8 14 8-18 15 30H35l-5-12-6 12H18l-5-11-6 11Z",
    quetzal: "M3 12q10 1 17 9l8-9h9l8 5-7 5-4 11h-6L19 45l-4-2 6-12-7 7-3-4 6-8Q9 23 3 12Z",
    terrace: "M4 33h12v-8h9v-8h9V8h8v32H4Z",
    maize: "M24 4q12 5 12 23l-7 16H19l-7-16Q12 9 24 4Zm-2 8v24h4V12Z",
    volcano: "m2 41 11-16 8-2 4-9 8 8 13 19H33l-8-14-7 14ZM21 9l5-7 10 4-3 5Z",
    shell: "M24 42 4 23q-4-14 9-16l4 9 1-11h12l1 11 4-9q13 2 9 16Z",
    hibiscus: "M24 17Q12 0 10 11 8 14 16 21-1 16 4 28q2 6 13 2-11 12-2 13 6 2 10-12 6 15 13 9 4-5-5-12 14 2 14-7-2-7-16 0l7-16-4-2Z",
    cays: "M3 33h15l-4-5H8Zm19-7h21l-7-9h-7ZM7 39h34v4H7Z",
    tradeWind: "M4 13h27q12 0 12-8h5q0 14-17 14H4Zm0 10h34q9 0 9 10t-12 10v-5q7-1 7-5 0-4-4-4H4Zm0 10h18v6H4Z",
    condor: "M2 12q13 1 21 10l4-5 8-1 4 6-6 2q9-4 13-12-1 22-16 22l-4 8h-5l-3-8Q5 32 2 12Z",
    andean: "m1 41 10-16 6 2L29 5l18 36H34l-6-19-7 13-9-3-5 9Z",
    riverFork: "M19 46c-1-18 6-20-14-38l6-4 13 14L36 3l7 3-15 20q-4 10 0 20Z",
    ceiba: "M20 42V27H5v-6h6v-7h7V7h12v7h8v7h5v6H27v15h10v4H11v-4Z",
    rhea: "M5 15q10-5 21 1l5 4 3-12 6-4 5 4-4 5-4 1-2 17-8 4 1 8h-5l-3-10Q9 33 5 15Z",
    fjord: "m1 13 10 2L24 36l8-23 15-6-1 8-9 4-10 23-12-4Z",
    polarStar: "m24 1 4 16 12-9-8 14 15 3-15 3 8 13-12-8-4 15-4-15-12 8 8-13-15-3 15-3L8 8l12 9Z",
    spruce: "m24 2 10 15h-5l9 12h-7l10 12H27v5h-6v-5H7l10-12h-7l9-12h-5Z",
    pineCone: "M24 5 36 16l5 14-5 12-12 4-12-4-5-12 5-14Zm-8 15-2 5 10 5 10-5-2-5-8 4Zm-2 10 2 6 8 4 8-4 2-6-10 4Z",
    harp: "M8 4h7v27l18-18h7l-7 25-18 7H8Zm10 31v4l4-2v-6Zm8-8v9l4-2V23Z",
    breakwater: "M3 37h42v6H3Zm0-8q8-9 18 0t24-8v6q-10 16-25 8-8-5-17 0ZM23 4h7v21h-7Zm-5 4h17v6H18Z",
    oak: "M22 44V29Q9 39 6 27l3-6Q0 16 10 12q4-1 7 3-1-10 7-11t7 11q12-8 14 1l-5 6q5 9-5 11l-9-4v15Z",
    tower: "M10 44V20H7V7h7v7h7V7h6v7h7V7h7v13h-3v24H27V30h-6v14Z",
    fleur: "M21 43v-8H9v-5h10Q2 28 6 20q5-8 13 4Q12 10 24 3q12 7 5 21 8-12 13-4 4 8-13 10h10v5H27v8Z",
    chamois: "M7 33 4 22l9-7 15 5 5-9-4-6 5-2 6 9 6 3-4 9-6 2-3 14h-5l-1-10-8 3-3 10h-5l1-11Z",
    olive: "M6 41q16-5 30-32l5 3Q26 40 8 46Zm7-3Q2 35 4 23q11 1 11 11Zm11-10Q12 25 14 13q11 2 13 10Zm8-12Q27 6 37 3l3 9Zm-10 17q8-10 17-7-3 10-17 12Z",
    amphora: "M15 3h18v5h-5v5q13 0 13 11l-7 16-7 3v4h-6v-4l-7-3-7-16q0-11 13-11V8h-5Zm1 16q-5 1-3 8l4 5Zm16 0-1 13 4-5q2-7-3-8Z",
    harbor: "M4 34h40l-7 9H12Zm20-30 15 25H24ZM20 13v16H7Z",
    stork: "M3 17q13 0 22 7l7-18 10 2 6 5-12 1-5 16-8 4-6 12h-5l4-11Q6 34 3 17Z",
    sheaf: "M21 7h6v39h-6Zm-11 4q11 0 11 13Q7 21 10 11Zm28 0q3 10-11 13 0-13 11-13ZM7 25q10-2 14 11Q8 37 7 25Zm34 0q-1 12-14 11 4-13 14-11Z",
    nineLozenges: "M24 2l7 7-7 7-7-7ZM9 17l7 7-7 7-7-7Zm30 0 7 7-7 7-7-7ZM24 16l8 8-8 8-8-8Zm0 16 7 7-7 7-7-7Z",
    dune: "M3 35q15-19 25-14 9 7 17 1v10q-15 8-25 0-6-3-17 12ZM17 9a6 6 0 1 0 0 .01Z",
    palm: "M21 45V21Q9 16 7 22 7 8 20 15 14 8 11 8q9-8 14 5 6-13 15-7-7 3-9 9 12-6 13 9-6-5-16-2v23Z",
    atlasic: "M2 38 16 15l6 9L34 7l12 31h-9l-6-17-10 13-6-8-7 12Z",
    lotusNile: "M2 33q13-2 19-14h6q6 12 19 14-5 9-19 9v5h-6v-5Q7 42 2 33Zm10-13V6l9 13Zm24 0-9-1 9-13Z",
    baobab: "M19 44q3-10 1-18l-13-5 1-13 7 4 2 8 4 2V5h6v17l6-4 2-8 7-3-2 14-11 5q-3 9 0 18Z",
    calabash: "M19 4h10v6l-3 8q16 2 17 14 0 14-19 14T5 32q1-12 17-14l-3-8Z",
    millet: "M22 46V8h5v38ZM7 12q15-1 15 13-12 0-15-13Zm34 0q-3 13-14 13 0-14 14-13ZM3 25q9-5 19 10Q6 40 3 25Zm42 0q-3 15-18 10 10-15 18-10Z",
    wovenKite: "m24 1 23 23-23 23L1 24Zm0 9L10 24l14 14 14-14Zm0 8 6 6-6 6-6-6Z",
    okapi: "M5 13h10l6 6 10-3 2-10 6-3 2 7 5 1-3 7-5 2-2 18h-5l-1-8-8 1-2 11h-5l-1-11-6-5Zm4 7 4 4h7l-4-4Z",
    riverBend: "M5 46c-2-10 8-19 22-21 14-2 12-6 5-11L17 5l7-4 16 10c14 9 6 18-11 22-13 3-17 7-16 13Z",
    canopy: "M2 34q4-15 15-14 3-11 15-11 11 0 14 13v14H29v9h-7v-9H2Z",
    raffia: "M21 45V8h6v37Zm-5-13L4 20l5-5 12 13Zm13-4 13-13 5 5-13 12ZM16 18 9 7l5-5 9 13Zm10-3 9-13 5 5-8 11Z",
    crane: "M4 15q12 2 21 12l9-17 8-4 6 6-8 2-5 18-9 4-5 8h-6l7-10Q8 35 4 15Z",
    crestedCrane: "M3 25q14-4 22 2l7-15-4-9 6 4 3-5 3 7 6 5-9 2-5 17-7 4-2 8h-6l3-9Q7 37 3 25Z",
    rift: "M1 14h15l8 11 8-11h15v7H36L24 41 11 21H1Z",
    acacia: "M20 43V26L5 23v-6l8-7h22l8 7v6l-16 3v17Z",
    coffee: "M8 35C-3 23 11 3 30 6q1 16-6 24-8 10-16 5Zm3-4c7-3 10-10 13-20-5 2-7 8-15 16Zm20 12q14 3 15-14-3-14-13-10l-1 8 7-2v4l-8 6Z",
    "protea": "M1 13q8 3 13 13l2-18 8 15 8-15 2 18q5-10 13-13-1 23-18 29v5H19v-5Q2 36 1 13Z",
    oryx: "M4 34V19l8-6 12 6h7l1-16h4l2 14 6 3v7l-6 1-4 15h-5l1-13H17l-4 13H7l4-13Z",
    karoo: "M3 37q9-16 18-4l8-12 16 7v10H3Zm9-19h24v-8H12Z",
    zambezi: "M9 2h10v14q0 14 18 15v8Q11 38 9 19Zm15 0h11v12q0 6 8 9v7q-19-4-19-16Z",
    datePalm: "M20 47V19L5 25l-3-7 15-4L7 8l4-5 13 8 13-8 4 5-10 6 15 4-3 7-15-6v28Z",
    cedar: "m24 3 10 12-5 1 11 12-10 1 13 10H28v7h-8v-7H5l13-10-10-1 11-12-5-1Z",
    waterGate: "M5 39V20L24 4l19 16v19h-9V24L24 16l-10 8v15Zm12-3h14v7H17Z",
    tulpar: "M5 34V16l8-7 6 7 18 2 4-6 6 2-4 14-11 4v9h-6l-2-9H15l-3 10H6l4-12Z",
    yurt: "M4 39V25Q7 12 24 7q17 5 20 18v14H30V25H18v14Z",
    pamir: "M1 37 18 9l6 10 8-8 15 26h-9l-7-13-9 9-6-12-8 16Z",
    steppeWind: "M2 13h25l8-7 7 4-12 10H2Zm0 13h33l8-7 5 5-10 9H2Zm6 12h26v7H8Z",
    lotus: "M24 41Q4 41 3 24q9-1 16 5-5-10 5-22 10 12 5 22 7-6 16-5-1 17-21 17Z",
    himalaya: "M2 40 17 20l6 4L33 4l14 36h-9l-6-17-5 10-8-1-5 8Z",
    mango: "M7 38Q2 25 12 15q5-6 15-5L39 4l5 5-9 6Q37 37 17 44c-5 1-8-3-10-6Z",
    delta: "M21 3h6v16l16 22-6 4-10-16v16h-6V29L10 45l-6-4 17-22Z",
    riverSeal: "M8 7h32v7H15v20h19V22H19v-6h22v26H8Z",
    ginkgo: "M22 45V31Q1 29 2 15L13 7l11 8 11-8 11 8q1 14-20 16v14Z",
    hornbill: "M4 15q16-3 22 7l4-12 9-2 9 8-9 6-5 12-14 5-7-4 8-5Q8 29 4 15Z",
    mekong: "M6 4h7q24 5 14 17-7 9 9 11l8 2-2 9-13-3Q12 36 19 22 24 13 6 12Z",
    monsoon: "M5 23q9-9 15 0 6-8 12 0 9-7 14 0v7H5Zm5 12h6l-3 10H7Zm13 0h6l-3 10h-6Zm13 0h6l-3 10h-6ZM9 17l9-10 10 6 4-3 9 7Z",
    fern: "M6 41 35 6l5 4L11 45Zm9-11-6-1-4-8 8 2Zm8-10-3-10 3-6 5 9Zm-2 11 10-3 7 4-10 5ZM31 20l9-3 8 4-9 5Z",
    emu: "M3 20q7-11 18-2l12 5-1-15 7-5 8 5-8 5 1 17-10 6-2 9h-5l1-11-7-1-6 12H6l4-15Z",
    southernSky: "m24 2 3 8 8 2-8 2-3 8-3-8-8-2 8-2Zm0 25 3 6 7 2-7 2-3 8-3-8-7-2 7-2ZM7 18l2 4 5 1-5 2-2 5-2-5-5-2 5-1Zm33-2 2 5 6 1-6 2-2 6-2-6-5-2 5-1Z",
    reef: "M5 39h16v-9L9 24l-3-8h5l4 6 6 2V5h6v19l6-7V9h6v13L27 34v5h17v6H5Z",
    outrigger: "M2 32h43l-6 9H10Zm20-28v25H8Zm4 5 14 20H26Z",
    tapa: "M4 4h40v40H4Zm20 5-15 15 15 15 15-15Zm0 7 8 8-8 8-8-8Z",
    oceanBird: "M1 17q12-6 23 7 11-13 23-7l-17 14-6 8-6-8Z",
    eightPoint: "M24 1 30 9l11-2-2 11 8 6-8 6 2 11-11-2-6 8-6-8-11 2 2-11-8-6 8-6L7 7l11 2Zm0 10-6 7-7 6 7 6 6 7 6-7 7-6-7-6Z",
    interlace: "M4 9h17l3-6 3 6h17v15l-6 4 6 5v6H28l-4 6-4-6H4v-6l6-5-6-4Zm7 6v6l13 10 13-10v-6h-7l-6 8-6-8Zm4 21h18l-9-6Z",
    linkedDiamond: "m14 9 12 12-4 4-8-8-8 8 8 8 7-7 4 4-11 11L0 25Zm20 0 14 16-14 16-12-12 4-4 8 8 8-8-8-8-7 7-4-4Z",
    diadem: "M3 10 15 23l9-15 9 15 12-13-5 25H8Zm6 30h30v5H9Z",
    nordicCross: "M18 3h12v15h15v12H30v15H18V30H3V18h15Z",
  };
  const CIRCLES = {
    radiance: [12, 20, 10], compass: [4, 22, 9], rosette: [8, 20, 11], risingStar: [5, 22, 8],
    federalSun: [5, 19, 12], ring: [6, 18, 4], dharma: [8, 18, 13], equipment: [8, 22, 16],
  };

  function render(rec) {
    if (rec.v !== VERSION) return renderLegacy(rec);
    const [dark, light, accent] = rec.cols;
    const v = rec.variant;
    const rect = (x, y, w, h, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
    const path = (d, fill) => `<path d="${d}" fill="${fill}" fill-rule="evenodd"/>`;
    const circle = (x, y, r, fill) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
    let x = 45, y = 30, size = 25, ink = light;
    let body = rect(0, 0, 90, 60, dark);
    const k = v * 1.3;
    switch (rec.comp) {
      case "horizontal":
        body += rect(0, 0, 90, 12 + k, accent) + rect(0, 49 - k, 90, 11 + k, light); break;
      case "vertical":
        body += rect(0, 0, 23 + k, 60, accent) + rect(66 + k / 2, 0, 24, 60, light); x += k / 3; break;
      case "pale":
        body += rect(0, 0, 14 + k, 60, light) + rect(69, 0, 21, 60, accent); x = 46 + k / 3; break;
      case "diagonal":
        body += path(v % 2 ? "M0 60V51L90 9V60Z" : "M0 60V44L90 2V60Z", accent);
        body += path(v % 2 ? "M0 48L90 6V1L0 43Z" : "M0 43L90 1V0H80L0 37Z", light); x = 60 + k; y = 43; size = 22; ink = dark; break;
      case "chevron":
        body += path(`M0 0L${27+k} 30 0 60Z`, light) + path(`M0 6L${20+k} 30 0 54Z`, accent);
        x = 58 + k / 3; break;
      case "doubleChevron":
        body += path(`M0 0H${22+k}L${41+k} 21 90 5V14L${43+k} 28 0 8ZM0 60H${22+k}L${41+k} 39 90 55V46L${43+k} 32 0 52Z`, accent);
        x = 64 + k / 4; size = 21; break;
      case "disk":
        x = 36 + k; body += circle(x, y, 17 + k / 5, light) + circle(x, y, 15 + k / 6, accent); ink = dark; break;
      case "split":
        body += rect(0, 0, 29 + k, 60, accent) + rect(29 + k, 0, 4.5, 60, light); x = 60 + k / 3; break;
      case "diamond":
        body += path(`M45 ${3+k/2}L${86-k/3} 30 45 ${57-k/2} ${4+k/3} 30Z`, light);
        body += path(`M45 9L${76-k/2} 30 45 51 ${14+k/2} 30Z`, accent); ink = dark; size = 22; break;
      case "quarter":
        body += rect(0, 0, 35 + k, 29, accent) + rect(35 + k, 29, 55 - k, 31, light);
        x = 64 + k / 5; y = 14.5; size = 20; break;
      case "saltire":
        body += path("M0 0H7L45 23 83 0H90V7L54 30 90 53V60H83L45 37 7 60H0V53L36 30 0 7Z", accent);
        body += circle(45, 30, 16 + k / 8, dark); break;
      case "border":
        body += path(`M0 0H90V60H0ZM${5+k/4} ${5+k/4}V${55-k/4}H${85-k/4}V${5+k/4}Z`, accent);
        body += rect(13, 12 + k / 4, 64, 2, light) + rect(13, 46 - k / 4, 64, 2, light); break;
      case "octagon":
        body += path(`M${24+k/3} 6H${66-k/3}L80 20V40L${66-k/3} 54H${24+k/3}L10 40V20ZM26 11 15 22V38L26 49H64L75 38V22L64 11Z`, accent);
        size = 30; break;
      case "stepped":
        body += path(`M0 45H${18+k}V39H${42+k}V46H65V39H90V60H0Z`, accent);
        body += path(`M0 47H${20+k}V41H${40+k}V48H67V41H90V44H70V51H${37+k}V44H${23+k}V50H0Z`, light);
        y = 23; size = 26; break;
      case "triskelion":
        body += path(`M0 0H${49+k}L33 22H0ZM90 60H${41-k}L57 38H90ZM81 0H90V31L66 21Z`, accent);
        break;
      case "adinkraField":
        body += path(`M0 0H${18+k}L${10+k} 30 ${18+k} 60H0ZM90 0H${72-k}L${80-k} 30 ${72-k} 60H90Z`, accent);
        body += path("m17 23 7 7-7 7-7-7Zm56 0 7 7-7 7-7-7Z", light); break;
      case "radial":
        body += path(`M0 0H${19+k}L42 22 68 0H90L53 26 90 49V60H78L48 37 18 60H0V52L36 31 0 10Z`, accent);
        body += circle(45, 30, 15, dark); break;
      case "nordic":
        body += rect(24 + k / 3, 0, 12, 60, light) + rect(0, 24, 90, 12, light);
        body += rect(27 + k / 3, 0, 6, 60, accent) + rect(0, 27, 90, 6, accent);
        if (rec.motif !== "nordicCross") { x = 63; y = 15; size = 18; } else size = 0;
        break;
      case "royalQuarter":
        body += rect(0, 46, 90, 7, "#ab3443") + rect(0, 45, 90, 2, light);
        if (flagSrcOf("GBR")) body += `<image href="${flagSrcOf("GBR")}" x="0" y="0" width="40" height="20"/>`;
        x = 65; y = 26; size = 30; break;
    }
    if (size) {
      // Sceglie l'inchiostro del centro in base al fondo effettivo, soprattutto sui colori dei cofondatori.
      if (ink === dark && Math.abs(lum(dark) - lum(accent)) < 0.27) ink = light;
      body += `<svg x="${x-size/2}" y="${y-size/2}" width="${size}" height="${size}" viewBox="0 0 48 48">${drawMotif(rec.motif, ink)}</svg>`;
    }
    return "data:image/svg+xml;utf8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="900" height="600" viewBox="0 0 90 60">${body}</svg>`);
  }

  function drawMotif(motif, ink) {
    const shape = (d) => `<path d="${d}" fill="${ink}" fill-rule="evenodd"/>`;
    if (SYMBOLS[motif]) return shape(SYMBOLS[motif]);
    if (motif === "crescent") return shape("M35 6a20 20 0 1 0 5 27 17 17 0 0 1-5-27Zm5 6 2 5 5 1-4 4 1 5-4-3-5 3 1-5-4-4 6-1Z");
    if (motif === "beacon") return shape("M18 46h12V19H18ZM5 6l11 9h16l11-9v5l-10 9v4H15v-4L5 11Z");
    if (motif === "britishLions") {
      const charge = window.ARMORIA_CHARGES?.lionPassant;
      const bb = window.ARMORIA_BBOX?.lionPassant;
      if (!charge || !bb) return shape(SYMBOLS.diadem);
      return [1, 17, 33].map((y) => `<svg x="2" y="${y}" width="44" height="14" viewBox="${bb.join(" ")}"><g stroke="${ink}" fill="${ink}">${charge.replace(' id="@"', "")}</g></svg>`).join("");
    }
    const [n, outer, inner] = CIRCLES[motif];
    if (motif === "ring") return Array.from({length:n}, (_, i) => {
      const angle = i * Math.PI * 2 / n;
      return `<circle cx="${f1(24+outer*Math.cos(angle))}" cy="${f1(24+outer*Math.sin(angle))}" r="${inner}" fill="${ink}"/>`;
    }).join("");
    const angle = (i) => i * Math.PI / n - Math.PI / 2;
    const d = Array.from({length:n*2}, (_, i) => {
      const r = i % 2 ? inner : outer, a = angle(i);
      return (i ? "L" : "M") + f1(24 + r * Math.cos(a)) + " " + f1(24 + r * Math.sin(a));
    }).join("") + "Z";
    const center = motif === "dharma" ? `<circle cx="24" cy="24" r="19" stroke="${ink}" stroke-width="4" fill="none"/>` : "";
    return shape(d) + center;
  }

  GD.flagComp = { recipe, render, legacyRecipe, typeOf, version: VERSION };
})();
