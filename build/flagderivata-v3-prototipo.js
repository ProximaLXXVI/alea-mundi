// Prototipo per la galleria. Il gioco continua a caricare js/flagderivata.js.
const encodeSvg = (source) => "data:image/svg+xml;utf8," + encodeURIComponent(source);
const svg = (body, width = 900, height = 600) =>
  encodeSvg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">${body}</svg>`);
const image = (src, x, y, width, height, fit = "xMidYMid meet") =>
  `<image href="${src}" x="${x}" y="${y}" width="${width}" height="${height}" preserveAspectRatio="${fit}"/>`;
const rect = (x, y, width, height, fill) =>
  `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${fill}"/>`;

const sources = {
  NOR: ["Ministero degli Esteri norvegese", "https://www.regjeringen.no/no/dep/ud/dep/diplomatiske-forbindelser-og-protokoll/norges-flagg-forskrift/id449230/"],
  GBR: ["Royal Navy, White Ensign", "https://sccd.royalnavy.mod.uk/-/media/rnweb/footer-pages-documents-and-images/brd_2.pdf?rev=1f2dfa8809ba4362862a899f163cf9ed"],
  CUB: ["Gazzetta ufficiale di Cuba, legge 128/2019", "https://www.gacetaoficial.gob.cu/sites/default/files/goc-2019-o71_0.pdf"],
  ESP: ["Armada Española, decreto del 1785", "https://armada.defensa.gob.es/archivo/mardigitalrevistas/bip/2002/200202.pdf"],
  JAM: ["Governo australiano, Blue Ensign coloniale", "https://www.pmc.gov.au/resources/australian-symbols-booklet/state-and-territory-symbols/symbols-victoria"],
  stars: ["Governo australiano, stelle della federazione", "https://www.pmc.gov.au/sites/default/files/resource/download/australian-flags-booklet-2024-11-18.pdf"],
  LTU: ["Guida storica §3.4, vessilli delle RSS"],
  socialist: ["Guida storica §3.4, stella della Jugoslavia"],
  union: ["Guida storica §3.10, fusione dei colori come in Tanzania e nell’Unione Araba"],
  iberian: ["Guida storica §3.10, insegna civile austro-ungarica del 1869"],
  crown: ["Guida storica §3.3, insegne monarchiche d’Italia e Spagna"],
  civil: ["Guida storica §3.1 e §3.9, variazioni di campo e fascia"],
  islam: ["Guida storica §3.6, campi verdi e palo bianco"],
  christian: ["Guida storica §3.7, croce nel cantone come nel vessillo di Tonga"],
  domain: ["Guida storica §3.8, protettorati francesi e insegne britanniche"],
  TUR: ["Guida storica §3.6, modello pakistano"],
  JPN: ["Ufficio brevetti giapponese, crisantemo imperiale", "https://www.jpo.go.jp/e/system/laws/rule/guideline/trademark/kijun/document/index/0302.pdf"],
  cong: ["Guida storica §3.5, variante di Stato con le stelle del Congo del 1960"],
};
const historical = [
  [/^impero del brasile$/i, ["BRA"], "MAK", "BRA-impero", "Bandiera storica dell’Impero del Brasile."],
  [/^gran colombia$/i, ["COL", "VEN", "ECU"], "FR", "COL-gran-1821", "Tricolore e sigillo documentati dalla legge del 1821."],
  [/^regno (?:di jugoslavia|dei serbi, croati e sloveni)$/i, ["SRB", "HRV", "SVN"], "MAK", "YUG-regno", "Tricolore storico del Regno di Jugoslavia."],
  [/^(?:regni uniti|unione) di (?:svezia e norvegia|norvegia e svezia)$/i, ["NOR"], "FMAK", "NOR-unione", "Vessillo norvegese dell’unione svedese-norvegese del 1844."],
  [/^teocrazia d[’']etiopia$/i, ["ETH"], "T", "ETH-impero", "Vessillo imperiale con il Leone di Giuda e la croce."],
];

// Larghezza del vessillo alto 600, centro, estensione e raggio utile nel campo libero.
const starZones = {
  NOR: [825, 600, 112, 390, 57],
  UKR: [900, 450, 148, 680, 81],
};

function star(x, y, radius, color, border) {
  const points = Array.from({ length: 10 }, (_, i) => {
    const angle = (i - 2.5) * Math.PI / 5;
    const distance = i % 2 ? radius * 0.382 : radius;
    return `${(x + Math.cos(angle) * distance).toFixed(1)},${(y + Math.sin(angle) * distance).toFixed(1)}`;
  });
  return `<polygon points="${points.join(" ")}" fill="${color}"${border ? ` stroke="${border}" stroke-width="8" stroke-linejoin="round"` : ""}/>`;
}

const bands = (colors, vertical = false) => colors.map((color, i) => vertical
  ? rect(i * 900 / colors.length, 0, 900 / colors.length, 600, color)
  : rect(0, i * 600 / colors.length, 900, 600 / colors.length, color)).join("");
const ensign = (canton, color = "#ce1126", field = "#fff") => svg(rect(0, 0, 1200, 600, field) +
  `<path d="M600 0v600M0 300h1200" stroke="${color}" stroke-width="75"/>` +
  image(canton, 0, 0, 562.5, 262.5, "none"), 1200);
const royalCrown = `<path d="M-80 0Q-95-68-44-55Q-24-54 0-34Q24-54 44-55Q95-68 80 0L61 31H-61Z"
 fill="#ad1b2e" stroke="#e4ac33" stroke-width="12"/><path d="M0-65v-34m-17 12h34M0-65v64M-64-49l27 54m101-54L37 5M-71 14H71"
 stroke="#e4ac33" stroke-width="11" stroke-linecap="round"/>`;

function replaceColors(drawing, replacements) {
  return drawing.replace(/(fill|stroke)="([^"]+)"/gi, (original, attribute, color) => {
    const next = replacements[color.toLowerCase()];
    return next ? `${attribute}="${next}"` : original;
  });
}

function fromData(data, colors = {}, gameFlag = () => null) {
  const raw = (id) => data.originali[data.bandiere[id]];
  const flag = (id) => raw(id).startsWith("data:") ? raw(id) : encodeSvg(raw(id));
  const asset = (category, id) => data.fonti[`${category}/${id}`];
  const palette = (id) => (colors[id] || []).map(([color]) => color);
  const crest = (id, x, y, w, h) => image(encodeSvg(asset("stemmi", id)), x, y, w, h);

  function derive({ nome, info }) {
    const members = [...new Set(info.members)];
    const [founder] = members;
    const { gov, origin, union, protector } = info;
    const original = flag(founder);
    const result = (uri, note, source, assets = []) => ({
      uri, note, assets, sources: source ? [sources[source]] : [],
    });
    const historicalFlag = (id, note, source) => {
      const file = asset("flags-storiche", id);
      return file && result(encodeSvg(file), note, source, [`flags-storiche/${id}`]);
    };
    const repaint = (changes, note, source) => {
      const changed = replaceColors(raw(founder), changes);
      return changed !== raw(founder) && result(encodeSvg(changed), note, source);
    };
    const match = historical.find(([name, founders, governments]) =>
      name.test(nome) && founders.includes(founder) && governments.includes(gov));
    const exact = match && historicalFlag(match[3], match[4]);
    if (exact) return exact;

    const monarchy = ["M", "A", "V", "K"].includes(gov);
    const military = ["D", "G", "N", "Y"].includes(gov);
    const joined = members.length > 1 && (union || origin === "dual" || gov === "F" || gov === "U");
    if (founder === "NOR" && (monarchy || military)) {
      const outline = "M0 0H27L16 7H27V9H16L27 16H0Z";
      const stateFlag = `<defs><clipPath id="coda"><path d="${outline}"/></clipPath></defs>
        <g clip-path="url(#coda)">${rect(0, 0, 27, 16, "#ba0c2f")}
        <path d="M8 0v16M0 8h27" stroke="#fff" stroke-width="4"/>
        <path d="M8 0v16M0 8h27" stroke="#00205b" stroke-width="2"/></g>`;
      return result(svg(stateFlag, 27, 16),
        "Croce norvegese e battente a coda di rondine, sul modello della bandiera di Stato.", "NOR");
    }
    if (military) {
      if (founder === "GBR") {
        return result(ensign(original), "White Ensign della Royal Navy, con croce rossa e Union Jack nel cantone.", "GBR");
      }
      if (founder === "COD") {
        const provinces = Array.from({ length: 6 }, (_, i) => star(100, 54 + 98 * i, 38, "#f7d618")).join("");
        return result(svg(rect(0, 0, 900, 600, "#007fff") + provinces + star(498, 306, 138, "#f7d618")),
          "Vessillo di Stato del Congo all’indipendenza. L’azzurro porta la stella centrale e le sei stelle provinciali.", "cong");
      }
      if (founder === "SRB" && gameFlag("h-SRB")) {
        return result(gameFlag("h-SRB"), "Stendardo storico serbo, con l’aquila bicipite su campo oro.", "crown");
      }
      const canton = joined ? flag(members[1]) : original;
      const cross = founder === "CYP" ? "#c87926" : "#b01d35";
      return result(ensign(canton, cross),
        joined ? "Insegna di servizio a croce sul modello navale, con la bandiera del partner nel cantone." :
          "Insegna di servizio a croce sul modello navale, con il vessillo nazionale nel cantone.", "GBR");
    }
    if (gov === "C" && union && members.length > 1 && founder === "LTU") {
      const rss = historicalFlag("LTU-rss", "Vessillo della RSS lituana per uno stato membro di un’unione socialista.", "LTU");
      if (rss) return rss;
    }
    if (gov === "C") {
      const plainBanded = ["LTU", "IDN"];
      const y = founder === "IDN" ? 453 : 300;
      const starMark = star(450, y, founder === "IDN" ? 105 : 97, "#bd162c", "#ffe189");
      const field = plainBanded.includes(founder) ? image(original, 0, 0, 900, 600, "none") :
        bands([palette(founder)[0] || "#1f4c85", "#fff", palette(founder).find(c => /^#[0-9a-f]{6}$/i.test(c) && c !== palette(founder)[0]) || "#425946"]);
      return result(svg(field + starMark), "Stella rossa bordata d’oro sul campo nazionale, secondo il precedente jugoslavo.", "socialist");
    }
    if (monarchy && founder === "ESP" && members.includes("PRT")) {
      const iberian = bands(["#b41825", "#f2c234", "#008346"]) +
        crest("ESP", 243, 217, 160, 166) + crest("PRT", 497, 222, 160, 156);
      return result(svg(iberian), "Le fasce uniscono i colori iberici. Le due armi nazionali occupano la fascia comune, sul modello delle unioni dinastiche.",
        "iberian", ["stemmi/ESP", "stemmi/PRT"]);
    }
    if (monarchy && founder === "RUS" && gameFlag("h-RUS")) {
      return result(gameFlag("h-RUS"), "Vessillo imperiale russo a fasce nere, oro e bianche.", "crown");
    }
    if (monarchy && founder === "BOL" && asset("stemmi", "BOL")) {
      const bolivia = rect(0, 0, 900, 155, "#d52b1e") + rect(0, 155, 900, 290, "#ffe000") + rect(0, 445, 900, 155, "#007934");
      const crown = `<g transform="translate(450 244) scale(.67)">${royalCrown}</g>`;
      return result(svg(bolivia + crest("BOL", 343, 250, 214, 184) + crown),
        "Tricolore boliviano con fascia centrale larga e armi storiche del 1825 sotto una corona imperiale di fantasia.", "crown", ["stemmi/BOL"]);
    }
    if (founder === "JPN" && monarchy && asset("stemmi", "JPN")) {
      const seal = image(encodeSvg(asset("stemmi", "JPN")), 320, 170, 260, 260);
      return result(svg(rect(0, 0, 900, 600, "#bc002d") + seal),
        "Crisantemo imperiale autentico su campo rosso, sul modello dello stendardo dinastico.", "JPN", ["stemmi/JPN"]);
    }
    if (["I", "E", "L"].includes(gov) && founder === "TUR" && asset("flags-storiche", "TUR-bandiera")) {
      const turkish = asset("flags-storiche", "TUR-bandiera");
      const green = turkish.replace(/#e30a17/gi, "#0b5738");
      if (green !== turkish) {
        return result(svg(image(encodeSvg(green), 0, 0, 900, 600, "none") + rect(0, 0, 120, 600, "#fff")),
          "Mezzaluna e stella turche sul verde con un palo bianco all’asta, sul modello pakistano.", "TUR", ["flags-storiche/TUR-bandiera"]);
      }
    }
    if (["I", "E", "L"].includes(gov) && !joined && founder === "BRN") {
      // Le prime tre path sono i campi diagonali. Il resto è l'emblema nazionale.
      const emblem = raw(founder).replace(/(<svg\b[^>]*>)(?:<path\b[^>]*\/>){3}/, "$1");
      return result(svg(rect(0, 0, 900, 600, "#0b5738") + rect(0, 0, 138, 600, "#fff") +
        image(encodeSvg(replaceColors(emblem, { "#cf1126": "#f8d449" })), 138, 0, 762, 600)),
      "Emblema autentico del Brunei in oro su campo verde, con palo bianco come nel modello pakistano.", "islam");
    }
    if (["I", "E", "L"].includes(gov) && founder === "MYS") {
      const marks = [...raw(founder).matchAll(/<path\b[^>]*fill="#fc0"[^>]*\/>/gi)].map(([mark]) => mark);
      if (marks.length) {
        const symbol = svg(marks.join(""), 320, 275);
        return result(svg(rect(0, 0, 900, 600, "#0b5738") + rect(0, 0, 126, 600, "#fff") +
          image(symbol, 240, 113, 462, 374)), "Mezzaluna e stella malesi su campo verde con palo bianco.", "islam");
      }
    }
    if (gov === "P" && founder === "JAM" && protector === "GBR" && asset("stemmi", "JAM-badge")) {
      const badge = image(encodeSvg(asset("stemmi", "JAM-badge")), 581, 194, 212, 212);
      return result(svg(rect(0, 0, 900, 600, "#012169") + image(flag("GBR"), 0, 0, 450, 300, "none") +
        '<circle cx="687" cy="300" r="113" fill="#fff"/>' + badge),
      "La Blue Ensign di un dominio britannico porta l’Union Jack nel cantone e il distintivo storico della Giamaica al battente.", "JAM", ["stemmi/JAM-badge"]);
    }
    if (gov === "P") {
      return protector ? result(svg(image(original, 0, 0, 900, 600, "none") +
        image(flag(protector), 0, 0, 380, 235, "none")), "Vessillo locale con l’insegna del protettore nel cantone.", "domain") :
        result(ensign(original, "#18528b"), "Insegna con il vessillo locale nel cantone, sul modello dei domini storici.", "domain");
    }
    if (joined && starZones[founder]) {
      const [width, x, y, span, radius] = starZones[founder];
      const interval = span / members.length;
      const stars = members.map((_, i) => star(x - span / 2 + (i + 0.5) * interval, y, Math.min(radius, interval * 0.47), "#fff"));
      return result(svg(image(original, 0, 0, width, 600) + stars.join(""), width),
        "Una stella per membro nel campo libero del vessillo del fondatore.", "stars");
    }
    if (joined) {
      const unionColors = {
        AUT: ["#c8102e", "#fff", "#008751"],
        GRC: ["#0d5eaf", "#fff", "#009246"],
        ITA: ["#009246", "#fff", "#0d5eaf"],
        DZA: ["#006233", "#fff", "#c1272d"],
        MAR: ["#c1272d", "#fff", "#006233"],
        AUS: ["#122953", "#fff", "#22613a"],
      };
      const chosen = unionColors[founder] || [palette(founder)[0] || "#1464a0", "#fff",
        palette(members[1]).find(c => !/^#(?:fff(?:fff)?|000(?:000)?)$/i.test(c)) || "#b51b30"];
      const vertical = founder === "AUS";
      const stars = members.map((_, i) => {
        const offset = (i - (members.length - 1) / 2) * 111;
        return star(450 + (vertical ? 0 : offset), 300 + (vertical ? offset : 0), 42, "#182a48");
      });
      const geometry = bands(chosen, vertical) + stars.join("");
      return result(svg(geometry), "Colori dei membri riuniti in tre fasce, con una stella per membro nella fascia chiara.", "union");
    }
    if (founder === "NOR") {
      return repaint({ "#ed2939": "#002664", "#002664": "#ed2939" },
        "La croce nordica conserva il filetto bianco. Il rosso della croce e il blu del campo scambiano posto.", "civil");
    }
    if (founder === "CUB") {
      const flag = raw(founder).replace(/fill="#002a8f"/i, 'fill="#fff"')
        .replace(/fill="#fff" d="M-32 102\.4/i, 'fill="#002a8f" d="M-32 102.4');
      return result(encodeSvg(flag), "Fasce bianche e blu invertite. Il triangolo rosso mantiene la stella solitaria.", "CUB");
    }
    if (founder === "AGO") {
      return repaint({ red: "#141416", "#000001": "#ca1326" },
        "Le fasce rossa e nera scambiano posto. L’emblema d’oro dell’Angola resta al centro.", "civil");
    }
    if (founder === "FRA") {
      const mark = star(450, 300, 88, "#000091");
      return result(svg(image(original, 0, 0, 900, 600, "none") + mark),
        "Una stella blu nella fascia bianca del tricolore.", "civil");
    }
    if (gov === "T") {
      return result(svg(image(original, 0, 0, 900, 600, "none") +
        rect(0, 0, 327, 235, "#fff") + '<path d="M58 116h211M164 32v170" stroke="#bd172b" stroke-width="46"/>'),
      "Croce nel cantone sul modello di Tonga.", "christian");
    }
    if (monarchy && asset("stemmi", founder)) {
      const colors = palette(founder).filter(c => !/^#(?:000|000000|fff|ffffff)$/i.test(c));
      const field = bands([colors[0] || "#174a76", "#f8efd4", colors[1] || "#15653e"]);
      return result(svg(field + crest(founder, 364, 221, 172, 169)),
        "Insegna di Stato con le armi autentiche nella fascia centrale.", "crown", [`stemmi/${founder}`]);
    }
    const stripe = palette(founder)[0] || "#135488";
    return result(svg(image(original, 127, 0, 773, 600, "none") + rect(0, 0, 127, 600, stripe) +
      rect(113, 0, 14, 600, "#fff")), "Fascia verticale all’asta ricavata dai colori del fondatore.", "civil");
  }

  return { derive };
}

module.exports = { fromData };
