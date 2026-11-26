// Stesse regole per app offline, sito, episodi e galleria.
(function (root) {

const W = 900, H = 600;
const GOLD = "#c09647", CREAM = "#f5efdb", BLUE = "#142c55", GREEN = "#0b5738";
const govFamily = {
  R: "repubblica", O: "repubblica", W: "repubblica", H: "repubblica", S: "repubblica", Z: "repubblica",
  F: "federazione", U: "federazione", M: "monarchia", A: "monarchia", V: "monarchia", K: "monarchia",
  C: "comunista", I: "islamico", E: "islamico", L: "islamico", T: "teocrazia",
  P: "dominio", D: "militare", G: "militare", N: "militare", Y: "militare", B: "repubblica",
};
const files = {
  BOL: "BOL", AUT: "AUT", DZA: "DZA", ECU: "ECU", ESP: "ESP", GRC: "GRC", HUN: "HUN",
  ITA: "ITA", JAM: "JAM-badge", JPN: "JPN", NOR: "NOR", PRT: "PRT", RUS: "RUS", SAH: "SAH",
  SRB: "SRB", AUS: "AUS", NZL: "NZL",
};
const plain = { BOL: "BOL-civile", ESP: "ESP-civile", SRB: "SRB-civile" };
const history = [
  [/^impero del brasile$/i, ["BRA"], ["M", "A", "K"], "BRA-impero", "Bandiera imperiale brasiliana ottocentesca"],
  [/^gran colombia$/i, ["COL", "VEN", "ECU"], ["F", "R"], "COL-gran-1821", "Ricostruzione indipendente del tricolore con il sigillo descritto nel 1821"],
  [/^regno (?:di jugoslavia|dei serbi, croati e sloveni)$/i, ["SRB", "HRV", "SVN"], ["M", "A", "K"], "YUG-regno", "Tricolore del Regno di Jugoslavia"],
  [/^(?:regni uniti|unione) di (?:svezia e norvegia|norvegia e svezia)$/i, ["NOR"], ["F", "M", "A", "K"], "NOR-unione", "Bandiera norvegese adottata nel 1844 durante l’unione con la Svezia"],
  [/./, ["LTU"], ["C"], "LTU-rss", "Bandiera della RSS lituana, adottata qui come precedente per il regime comunista"],
  [/./, ["UKR"], ["C"], "UKR-rss", "Bandiera della RSS ucraina, adottata qui come precedente per il regime comunista"],
  [/./, ["BLR"], ["C"], "BLR-rss", "Bandiera della RSS bielorussa, adottata qui come precedente per il regime comunista"],
  [/./, ["ETH"], ["T"], "ETH-impero", "Bandiera imperiale etiope con il Leone di Giuda e il vessillo crociato, usata come precedente"],
];

const uri = (s) => "data:image/svg+xml;utf8," + encodeURIComponent(s);
const image = (src, x, y, w, h, fit = "xMidYMid meet") =>
  `<image href="${src}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="${fit}"/>`;
const rect = (x, y, w, h, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
const circle = (x, y, r, fill) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const svg = (body, w = W, h = H) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${w}" height="${h}">${body}</svg>`;

function star(x, y, r) {
  const points = Array.from({ length: 10 }, (_, i) => {
    const a = (i - 2.5) * Math.PI / 5, d = i % 2 ? r * 0.382 : r;
    return `${(x + Math.cos(a) * d).toFixed(1)},${(y + Math.sin(a) * d).toFixed(1)}`;
  }).join(" ");
  return `<polygon points="${points}" fill="#e2b955"/>`;
}

function reserveCrown(x, y, w) {
  return `<g transform="translate(${x - w / 2} ${y}) scale(${w / 100})" stroke="#5c4325" stroke-width="2" stroke-linejoin="round">
    <path d="M10 33Q-1 17 15 13Q30 10 42 24Q50 3 58 24Q70 10 85 13Q101 17 90 33L83 46H17z" fill="#8a2335"/>
    <path d="M17 39 10 27 31 33 43 25 50 34 57 25 69 33 90 27 83 39 80 46H20zM47 12V3h6v9h8v5H39v-5z" fill="#d7ab4b"/>
    <path d="M24 43h52" stroke="#f6dea1"/>
  </g>`;
}

function createDeriver({ asset, flag, palette, fallbackArm }) {
  return ({ nome, info }, options = {}) => {
    const [founder, partner] = info.members;
    if (!founder) throw new Error(`Manca il fondatore di ${nome}`);
    const used = new Set();
    const sources = [];
    const compact = options.width > 0 && options.height > 0
      && options.width <= 48 && options.height <= 32;
    const use = (category, id) => {
      const drawing = asset(category, id);
      if (drawing) used.add(`${category}/${id}`);
      return drawing;
    };
    const wrap = (body, note) => ({
      uri: uri(compact ? svg(body, options.width, options.height) : svg(body)),
      note, assets: [...used], sources,
    });
    const match = history.find(([name, founders, gov]) => name.test(nome) && founders.includes(founder) && gov.includes(info.gov));
    if (match) {
      const bitmap = use("flags-storiche", match[3]);
      if (bitmap) return { uri: uri(bitmap), note: match[4] + ".", assets: [...used], sources };
    }

    const base = (id, civil) => {
      const file = civil && plain[id] && use("flags-storiche", plain[id]);
      if (civil && id === "PRT") {
        const portuguese = flag(id, "svg");
        const twoFields = portuguese.match(/^<svg\b[^>]*>(<path\b[^>]*\/><path\b[^>]*\/>)/)?.[0];
        if (twoFields) return uri(twoFields + "</svg>");
      }
      return file ? uri(file) : flag(id);
    };
    const field = (civil = false) => image(base(founder, civil), 0, 0, W, H, "xMidYMid slice");
    const inset = (id, x, y, w, h, trim = 0) =>
      rect(x, y, w + trim, h + trim, CREAM) + image(base(id), x, y, w, h, "none");
    const arm = (id) => {
      const file = files[id] && use("stemmi", files[id]);
      if (file) return uri(file);
      sources.push(`Armoria per ${id}`);
      return fallbackArm(id);
    };
    const arms = (id, x, y, h) => image(arm(id), x - h * 0.62, y - h / 2, h * 1.24, h);
    const badge = (id, x, y, h) => circle(x, y, h * 0.60, CREAM)
      + (compact ? "" : circle(x, y, h * 0.56, "#fff8e7"))
      + arms(id, x, y, compact ? h * 1.11 : h);
    const family = govFamily[info.gov] || "repubblica";
    const isUnion = !!partner && (info.union || info.origin === "dual" || family === "federazione");

    if (founder === "JPN" && family === "monarchia" && use("stemmi", "JPN")) {
      return wrap(field() + arms(founder, 450, 300, 137),
        "Il disco del vessillo giapponese porta il crisantemo della casa imperiale.");
    }

    if (family === "comunista") {
      const national = palette(founder).filter((c) => !/^#(?:fff|ffffff)$/i.test(c)).slice(0, 3);
      return wrap(rect(0, 0, W, H, "#b52035") +
        national.map((c, i) => rect(0, 440 + i * (160 / national.length), W, 161 / national.length, c)).join("") +
        star(137, 139, 56), "Campo rosso e stella all’asta. La fascia inferiore riprende i colori della bandiera del fondatore.");
    }
    if (family === "islamico") {
      const turkey = founder === "TUR" && use("flags-storiche", "TUR-bandiera");
      const original = turkey || (founder === "MYS" ? flag(founder, "svg") : "");
      const mark = original && original.match(/<path\b[^>]*\bfill="(?:#fff|#fc0|#ffcc00|#ff0|#ffd100)"[^>]*\/>/gi);
      if (turkey && mark) {
        const drawing = turkey.replace(/#e30a17/gi, GREEN);
        return wrap(image(uri(drawing), 105, 0, 795, H, "none") + rect(0, 0, 105, H, CREAM), "Mezzaluna e stella del vessillo turco, su verde con un palo color avorio all’asta.");
      }
      if (founder === "MYS" && mark) {
        const yellow = mark.filter((part) => !/fill="#fff"/i.test(part));
        if (yellow.length) {
          const symbol = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="18 28 252 222">${yellow.join("")}</svg>`;
          return wrap(rect(0, 0, W, H, GREEN) + rect(0, 0, 112, H, CREAM) +
            image(uri(symbol), 278, 151, 380, 298), "Mezzaluna e stella a 14 punte del vessillo malese su campo verde.");
        }
      }
      return wrap(rect(0, 0, W, H, GREEN) + inset(founder, 0, 0, 350, 230, 11)
        + badge(founder, 625, 310, 165), "Campo verde da insegna di stato, bandiera del fondatore nel cantone e distintivo al battente.");
    }
    if (family === "dominio") {
      return wrap(rect(0, 0, W, H, BLUE) + inset(founder, 0, 0, 405, 270) + badge(founder, 655, 311, 185),
        "Insegna blu. La bandiera del fondatore occupa il cantone e il distintivo storico del territorio va al battente.");
    }
    if (family === "monarchia" && isUnion) {
      return wrap(image(base(founder, true), 0, 0, 450, H, "none") + image(base(partner, true), 450, 0, 450, H, "none") +
        `<path d="M450 0v600" stroke="${GOLD}" stroke-width="7"/><path d="M325 202h250v90q0 79-125 137-125-58-125-137z" fill="${CREAM}" stroke="${GOLD}" stroke-width="8"/><path d="M450 205v219" stroke="${GOLD}" stroke-width="3"/>` +
        arms(founder, 387, 305, 143) + arms(partner, 513, 305, 143) + reserveCrown(450, 145, 114),
        "Vessilli dei due fondatori affiancati e insegne nazionali riunite in uno scudo partito coronato.");
    }
    if (family === "monarchia" || family === "teocrazia") {
      const church = family === "teocrazia";
      return wrap(field(true) + (church ? `<ellipse cx="450" cy="320" rx="111" ry="130" fill="${CREAM}" stroke="${GOLD}" stroke-width="7"/>` : "") +
        arms(founder, 450, 322, 207) + (church ? `<path d="M450 135v51m-18-34h36" stroke="${GOLD}" stroke-width="10"/>` :
          reserveCrown(450, 155, 108)), church ? "Bandiera del fondatore, insegna nazionale in un medaglione ovale e croce." :
          "Vessillo civile del fondatore e insegna nazionale coronata al centro.");
    }
    if (family === "militare") {
      return wrap(field(true) + `<path d="M0 8h892v584H0" fill="none" stroke="${GOLD}" stroke-width="16"/>` + badge(founder, 294, 300, 162),
        "Vessillo civile con filetto da stendardo e insegna statale spostata verso l’asta.");
    }
    if (isUnion && founder === "NOR" && partner === "SWE") {
      const mark = use("flags-storiche", "NOR-segno");
      if (mark) {
        return wrap(field() + image(uri(mark), 0, 0, 288, 276, "none") +
          (info.members.includes("DNK") ? inset("DNK", 164, 165, 122, 110, 0) : ""),
          info.members.includes("DNK") ? "Croce del fondatore e cantone tratto dal segno d’unione del 1844, con l’aggiunta della Danimarca." :
            "Croce del fondatore e segno d’unione norvegese-svedese del 1844 nel cantone.");
      }
    }
    if (isUnion) {
      if (info.members.length > 2) {
        const members = info.members.slice(1, 4);
        return wrap(field() + rect(0, 0, 396, 183, CREAM) +
          members.map((id, i) => inset(id, i * (384 / members.length), 0, 384 / members.length - 3, 172)).join("") +
          badge(founder, 632, 310, 165),
          "Campo del fondatore, insegne degli altri membri riunite nel cantone, distintivo federale al battente.");
      }
      return wrap(field() + inset(partner, 0, 0, 366, 226, 11),
        "Bandiera del fondatore con l’insegna del partner nel cantone e filetto avorio.");
    }
    return wrap(field() + badge(founder, family === "federazione" ? 648 : 450, 305, 161),
      family === "federazione" ? "Vessillo del fondatore con il distintivo federale al battente." : "Vessillo del fondatore con distintivo di stato.");
  };
}

function fromData(data, colors, armoria) {
  const known = (id) => Object.hasOwn(data.bandiere, id);
  const flag = (id, mode) => {
    const source = data.originali[data.bandiere[id]];
    if (mode === "svg") return source.startsWith("data:") ? "" : source;
    return source.startsWith("data:") ? source : uri(source);
  };
  const palette = (id) => (colors[id] || []).filter((entry) => entry[1] >= 6).map(([color]) => color);
  const fallbackArm = (id) => {
    const [tint = "#252e4b", contrast = "#ede5cd"] = palette(id);
    const charges = { NZL: "mullet", NOR: "lionRampant", AUT: "eagle", GRC: "cross" };
    const charge = charges[id] || "tower";
    if (!armoria) return uri(svg(""));
    return uri(armoria.draw("riserva", {
      shield: "heater", t1: tint, charges: [{ charge, t: contrast, p: "e", size: 1.15 }],
    }, 200, {}));
  };
  return {
    known,
    derive: createDeriver({
      flag, palette, fallbackArm,
      asset: (category, id) => data.fonti[`${category}/${id}`],
    }),
  };
}

const api = { fromData };
if (typeof module !== "undefined" && module.exports) module.exports = api;
else root.GD_FLAGDERIVATA = api;
})(typeof window === "undefined" ? globalThis : window);
