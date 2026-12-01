// Le stesse insegne derivate per app, episodi e galleria.
(function (root) {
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
  RUS: ["Decreto russo n. 428/2021, insegna navale", "https://www.garant.ru/products/ipo/prime/doc/401427994/"],
  ECU: ["Ministero della Difesa ecuadoriano, bandiera del marzo 1845", "https://defensa.gob.ec/wp-content/uploads/downloads/2013/09/DIA-BANDERA-JM.pdf"],
  SRB: ["Governo serbo, tricolore e aquila bicipite", "https://www.srbija.gov.rs/tekst/en/130128/national-symbols"],
  NZL: ["Nuova Zelanda, disegno della Croce del Sud", "https://www.legislation.govt.nz/act/public/1981/47/en/latest/"],
  ITA: ["Quirinale, la Stella d’Italia", "https://www.quirinale.it/it/pagine/emblem"],
  FRA: ["Élysée, insegna diplomatica storica della Repubblica", "https://www.elysee.fr/la-presidence/le-faisceau-de-licteur"],
  SWE: ["Riksdag, proporzioni ufficiali della bandiera a tre punte", "https://www.riksdagen.se/sv/dokument-och-lagar/dokument/svensk-forfattningssamling/lag-1982269-om-sveriges-flagga_sfs-1982-269/"],
  navalJapan: ["Ministero della Difesa giapponese, insegne navali", "https://www.mod.go.jp/en/publ/answers/flag/"],
  CUB: ["Gazzetta ufficiale di Cuba, legge 128/2019", "https://www.gacetaoficial.gob.cu/sites/default/files/goc-2019-o71_0.pdf"],
  ESP: ["Armada Española, decreto del 1785", "https://armada.defensa.gob.es/archivo/mardigitalrevistas/bip/2002/200202.pdf"],
  JAM: ["Governo australiano, Blue Ensign coloniale", "https://www.pmc.gov.au/resources/australian-symbols-booklet/state-and-territory-symbols/symbols-victoria"],
  stars: ["Governo australiano, stelle della federazione", "https://www.pmc.gov.au/sites/default/files/resource/download/australian-flags-booklet-2024-11-18.pdf"],
  LTU: ["Guida storica §3.4, vessilli delle RSS"],
  socialist: ["Guida storica §3.4, stella della Jugoslavia"],
  cantone: ["Guida storica §3.10, segno d’unione di Svezia–Norvegia del 1844"],
  partner: ["Guida storica §3.10, l’elemento slovacco aggiunto alla bandiera cecoslovacca"],
  iberian: ["Guida storica §3.10, insegna civile austro-ungarica del 1869"],
  crown: ["Guida storica §3.3, insegne monarchiche d’Italia e Spagna"],
  civil: ["Guida storica §3.1 e §3.9, variazioni di campo e fascia"],
  islam: ["Guida storica §3.6, campi verdi e palo bianco"],
  christian: ["Guida storica §3.7, croce nel cantone come nel vessillo di Tonga"],
  domain: ["Guida storica §3.8, protettorati francesi e insegne britanniche"],
  TUR: ["Guida storica §3.6, modello pakistano"],
  JPN: ["Ufficio brevetti giapponese, crisantemo imperiale", "https://www.jpo.go.jp/e/system/laws/rule/guideline/trademark/kijun/document/index/0302.pdf"],
  cong: ["Guida storica §3.5, variante di Stato con le stelle del Congo del 1960"],
  state: ["Guida storica §3.5 e §4, insegna di Stato con stemma nazionale"],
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
const whiteEnsign = (canton) => svg(rect(0, 0, 1200, 600, "#fff") +
  '<path d="M600 0v600M0 300h1200" stroke="#ce1126" stroke-width="75"/>' +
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

function nordicEnsign([field, edging, cross], canton = "") {
  const outline = "M0 0H27L16 7H27V9H16L27 16H0Z";
  return svg(`<defs><clipPath id="coda"><path d="${outline}"/></clipPath></defs>
    <g clip-path="url(#coda)">${rect(0, 0, 27, 16, field)}
    <path d="M8 0v16M0 8h27" stroke="${edging}" stroke-width="4"/>
    <path d="M8 0v16M0 8h27" stroke="${cross}" stroke-width="2"/>${canton}</g>`, 27, 16);
}

function japaneseEnsign() {
  const ray = (angle) => [300 + 1400 * Math.cos(angle), 300 + 1400 * Math.sin(angle)].join(" ");
  const rays = Array.from({ length: 16 }, (_, i) => {
    const center = i * Math.PI / 8;
    return `M300 300L${ray(center - Math.PI / 32)}L${ray(center + Math.PI / 32)}Z`;
  }).join("");
  return svg(rect(0, 0, 900, 600, "#fff") +
    `<path d="${rays}" fill="#bc002d"/><circle cx="300" cy="300" r="145" fill="#bc002d"/>`);
}

function swedishEnsign() {
  return svg('<defs><clipPath id="coda"><path d="M0 0H20L12 4H20V6H12L20 10H0Z"/></clipPath></defs>' +
    '<g clip-path="url(#coda)"><path d="M0 0H20V10H0Z" fill="#006aa7"/>' +
    '<path d="M6 0v10M0 5h20" stroke="#fecc00" stroke-width="2"/></g>', 20, 10);
}

function frenchEmblem() {
  // Il fascio, la scure e i rami riprendono il blasone diplomatico del 1953.
  return `<g fill="none" stroke="#ab711d" stroke-width="11" stroke-linecap="round">
    <path d="M450 188v230M428 214v149m44-149v149M418 240h64m-64 94h64"/>
    <path d="M382 297q23 78 129 96m12-96q-23 78-129 96"/>
    <path d="M399 334l-25-10m39 30-32 2m52 15-25 14m94-51 25-10m-39 30 32 2m-52 15 25 14"/>
    <path d="M452 195l48-20v65l-48-22z" fill="#ab711d"/>
  </g>`;
}

function fromData(data, colors = {}, gameFlag = (id) => {
  const drawing = data.fonti[`out-flags/${id}`];
  return drawing ? encodeSvg(drawing) : null;
}) {
  const raw = (id) => data.originali[data.bandiere[id]];
  const flag = (id) => raw(id).startsWith("data:") ? raw(id) : encodeSvg(raw(id));
  const asset = (category, id) => data.fonti[`${category}/${id}`];
  const palette = (id) => (colors[id] || []).map(([color]) => color);
  const crest = (id, x, y, w, h) => image(encodeSvg(asset("stemmi", id)), x, y, w, h);

  function insegnaStorica(nome, founder, gov) {
    return historical.find(([name, founders, governments]) =>
      name.test(nome) && founders.includes(founder) && governments.includes(gov));
  }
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
    const match = insegnaStorica(nome, founder, gov);
    const exact = match && historicalFlag(match[3], match[4]);
    if (exact) return exact;

    const monarchy = ["M", "A", "V", "K"].includes(gov);
    const military = ["D", "G", "N", "Y"].includes(gov);
    const joined = members.length > 1 && (union || origin === "dual" || gov === "F" || gov === "U");
    if (founder === "NOR" && (monarchy || military)) {
      const norway = ["#ba0c2f", "#fff", "#00205b"];
      if (joined && members.includes("RUS")) {
        const union = '<defs><clipPath id="unione"><path d="M0 0H6V6Z"/></clipPath></defs>' +
          `<g clip-path="url(#unione)">${image(flag("RUS"), 0, 0, 6, 6, "none")}</g>` +
          '<path d="M0 0L6 6" stroke="#fff" stroke-width=".18"/>';
        return { ...result(nordicEnsign(norway, union),
          "Coda di rondine norvegese con il segno d’unione russo-norvegese nel cantone, sul modello del 1844.", "cantone"), split: true };
      }
      return { ...result(nordicEnsign(norway), "Croce norvegese con la coda di rondine della bandiera di Stato.", "NOR"), split: true };
    }
    if (military) {
      const navalFlag = asset("flags-navali", `${founder}-navale`);
      if (navalFlag) {
        return { ...result(encodeSvg(navalFlag), "Insegna navale documentata del paese fondatore.", null,
          [`flags-navali/${founder}-navale`]), split: ["DNK", "FIN"].includes(founder) };
      }
      if (founder === "SWE") {
        return { ...result(swedishEnsign(), "Croce svedese con il battente a tre punte.", "SWE"), split: true };
      }
      if (founder === "GBR") {
        return result(whiteEnsign(original), "White Ensign della Royal Navy, con croce rossa e Union Jack nel cantone.", "GBR");
      }
      if (founder === "RUS") {
        return result(svg(rect(0, 0, 900, 600, "#fff") +
          '<path d="M0 0L900 600M900 0L0 600" stroke="#0055a4" stroke-width="60"/>'),
        "Insegna navale russa di Sant’Andrea, con croce diagonale blu su campo bianco.", "RUS");
      }
      if (founder === "ECU") {
        const stars = [179, 300, 421].map(y => star(450, y, 47, "#fff")).join("");
        return result(svg(bands(["#fff", "#55a5dd", "#fff"], true) + stars),
          "Vessillo della Rivoluzione marcista ecuadoriana del 1845, con tre stelle nella fascia azzurra.", "ECU");
      }
      if (founder === "JPN") {
        return result(japaneseEnsign(), "Insegna navale giapponese con il sole nascente a sedici raggi.", "navalJapan");
      }
      if (founder === "FRA") {
        return result(svg(image(original, 0, 0, 900, 600, "none") + frenchEmblem()),
          "Tricolore con il fascio repubblicano e i rami di quercia e olivo dell’emblema diplomatico.", "FRA");
      }
      if (founder === "CYP" && members.includes("LBN")) {
        return result(svg(rect(0, 0, 900, 600, "#fff") + image(original, 115, 62, 670, 476) +
          rect(0, 0, 900, 120, "#ce1126") + rect(0, 480, 900, 120, "#ce1126")),
        "Insegna di Stato dell’unione con l’isola e i rami di Cipro tra le fasce rosse libanesi.", "partner");
      }
      if (founder === "COD") {
        const provinces = Array.from({ length: 6 }, (_, i) => star(100, 54 + 98 * i, 38, "#f7d618")).join("");
        return result(svg(rect(0, 0, 900, 600, "#007fff") + provinces + star(498, 306, 138, "#f7d618")),
          "Vessillo di Stato del Congo all’indipendenza. L’azzurro porta la stella centrale e le sei stelle provinciali.", "cong");
      }
      if (founder === "SRB" && asset("stemmi", "SRB")) {
        const tricolor = bands(["#c6363c", "#0c4076", "#fff"]);
        return result(svg(tricolor + crest("SRB", 310, 130, 280, 340)),
          "Tricolore serbo con l’aquila bicipite bianca autentica, centrata come insegna di Stato dell’Alea Mundi.", "SRB", ["stemmi/SRB"]);
      }
      if (asset("stemmi", founder)) {
        const civil = asset("flags-storiche", `${founder}-civile`);
        const field = civil ? encodeSvg(civil) : original;
        return result(svg(image(field, 0, 0, 900, 600, "none") + crest(founder, 307, 157, 286, 286)),
          "Vessillo nazionale con le armi autentiche al centro, come insegna di Stato.", "state",
          [`stemmi/${founder}`, ...(civil ? [`flags-storiche/${founder}-civile`] : [])]);
      }
      // Per i paesi senza un'insegna documentata o uno stemma disponibile,
      // si conserva il vessillo nazionale.
      return result(svg(image(original, 0, 0, 900, 600)), "Vessillo nazionale.", "state");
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
        result(svg(image(original, 0, 0, 900, 600, "none") + rect(0, 515, 900, 85, "#fff")),
          "Variante del vessillo locale con fascia di distinzione.", "civil");
    }
    if (joined && starZones[founder]) {
      const [width, x, y, span, radius] = starZones[founder];
      const interval = span / members.length;
      const stars = members.map((_, i) => star(x - span / 2 + (i + 0.5) * interval, y, Math.min(radius, interval * 0.47), "#fff"));
      return result(svg(image(original, 0, 0, width, 600) + stars.join(""), width),
        "Una stella per membro nel campo libero del vessillo del fondatore.", "stars");
    }
    if (joined) {
      if (founder === "AUS" && members.includes("NZL")) {
        const sky = [[674, 139, 60], [560, 282, 56], [795, 237, 48], [674, 450, 64]];
        const southernCross = sky.map(([x, y, radius]) => star(x, y, radius, "#d32032", "#fff")).join("");
        return result(svg(image(original, 0, 0, 900, 600, "none") + rect(450, 0, 450, 600, "#00008b") + southernCross),
          "Blue Ensign australiana con la Stella del Commonwealth e la Croce del Sud rossa della Nuova Zelanda.", "NZL");
      }
      if (founder === "GRC" && members.includes("ITA")) {
        return result(svg(rect(0, 0, 900, 600, "#0d5eaf") +
          '<path d="M450 0v600M0 300h900" stroke="#fff" stroke-width="120"/>' +
          star(675, 128, 85, "#fff", "#ce2b37")),
        "Croce bianca della storica bandiera terrestre greca con la Stella d’Italia al battente.", "ITA");
      }
      if (founder === "SAH" && members.some(id => ["DZA", "LBY", "MAR", "TUN"].includes(id))) {
        const stars = members.map((_, i) => star(695 + (i - (members.length - 1) / 2) * 104, 500, 54, "#fff")).join("");
        return result(svg(image(original, 0, 0, 900, 600, "none") + stars),
          "Vessillo sahrawi con mezzaluna e stella. Le stelle sul verde rappresentano i membri dell’unione.", "stars");
      }
      if (founder === "AUT" && members.includes("HUN") && gameFlag("h-AUT")) {
        return result(gameFlag("h-AUT"), "Insegna austro-ungarica del 1869, con fasce e armi distinte dei due stati.", "iberian");
      }
      return result(svg(image(original, 0, 0, 900, 600, "none") +
        image(flag(members[1]), 0, 0, 340, 226, "none")),
      "Il vessillo del fondatore porta nel cantone il segno del partner.", "cantone");
    }
    if (founder === "NOR") {
      return result(svg(image(original, 0, 0, 900, 600, "none") + star(705, 118, 111, "#fff")),
        "Una stella bianca nel campo rosso superiore al battente. La croce norvegese conserva colori e proporzioni.", "civil");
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
      const mark = star(450, 300, 117, "#000091");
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

  return { derive, insegnaStorica: (nome, founder, gov) => {
    const match = insegnaStorica(nome, founder, gov);
    return match && asset("flags-storiche", match[3]);
  }, known: (id) => Object.hasOwn(data.bandiere, id) };
}

const api = { fromData };
if (typeof module !== "undefined" && module.exports) module.exports = api;
else root.GD_FLAGDERIVATA_V4 = api;
})(typeof window === "undefined" ? globalThis : window);
