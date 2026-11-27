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
  GBR: ["Ministero della Difesa britannico", "https://assets.publishing.service.gov.uk/media/5a8236df40f0b62305b93169/2017-03109.pdf"],
  CUB: ["Gazzetta ufficiale di Cuba, legge 128/2019", "https://www.gacetaoficial.gob.cu/sites/default/files/goc-2019-o71_0.pdf"],
  ESP: ["Armada Española, decreto del 1785", "https://armada.defensa.gob.es/archivo/mardigitalrevistas/bip/2002/200202.pdf"],
  JAM: ["Governo australiano, Blue Ensign coloniale", "https://www.pmc.gov.au/resources/australian-symbols-booklet/state-and-territory-symbols/symbols-victoria"],
  stars: ["Governo australiano, stelle della federazione", "https://www.pmc.gov.au/sites/default/files/resource/download/australian-flags-booklet-2024-11-18.pdf"],
  LTU: ["Guida storica §3.4, vessilli delle RSS"],
  TUR: ["Guida storica §3.6, modello pakistano"],
  JPN: ["Ufficio brevetti giapponese, crisantemo imperiale", "https://www.jpo.go.jp/e/system/laws/rule/guideline/trademark/kijun/document/index/0302.pdf"],
  civil: ["Guida storica §3.1 e §3.9, continuità del vessillo"],
  military: ["Guida storica §3.5, continuità durante le giunte"],
};
const historical = [
  [/^impero del brasile$/i, ["BRA"], "MAK", "BRA-impero", "Bandiera storica dell’Impero del Brasile."],
  [/^gran colombia$/i, ["COL", "VEN", "ECU"], "FR", "COL-gran-1821", "Tricolore e sigillo documentati dalla legge del 1821."],
  [/^regno (?:di jugoslavia|dei serbi, croati e sloveni)$/i, ["SRB", "HRV", "SVN"], "MAK", "YUG-regno", "Tricolore storico del Regno di Jugoslavia."],
  [/^(?:regni uniti|unione) di (?:svezia e norvegia|norvegia e svezia)$/i, ["NOR"], "FMAK", "NOR-unione", "Vessillo norvegese dell’unione svedese-norvegese del 1844."],
  [/^teocrazia d[’']etiopia$/i, ["ETH"], "T", "ETH-impero", "Vessillo imperiale con il Leone di Giuda e la croce."],
];

// Larghezza del vessillo alto 600, centro, estensione e colore del campo libero.
const starZones = {
  NOR: [825, 600, 112, 390, "#fff"],
  UKR: [900, 450, 148, 680, "#fff"],
};

function star(x, y, radius, color) {
  const points = Array.from({ length: 10 }, (_, i) => {
    const angle = (i - 2.5) * Math.PI / 5;
    const distance = i % 2 ? radius * 0.382 : radius;
    return `${(x + Math.cos(angle) * distance).toFixed(1)},${(y + Math.sin(angle) * distance).toFixed(1)}`;
  });
  return `<polygon points="${points.join(" ")}" fill="${color}"/>`;
}

function fromData(data) {
  const raw = (id) => data.originali[data.bandiere[id]];
  const flag = (id) => raw(id).startsWith("data:") ? raw(id) : encodeSvg(raw(id));
  const asset = (category, id) => data.fonti[`${category}/${id}`];

  function derive({ nome, info }) {
    const members = [...new Set(info.members)];
    const [founder] = members;
    const { gov, origin, union } = info;
    const original = flag(founder);
    const result = (uri, note, source, assets = []) => ({
      uri, note, assets, sources: source ? [sources[source]] : [],
    });
    const historicalFlag = (id, note, source) => {
      const file = asset("flags-storiche", id);
      return file && result(encodeSvg(file), note, source, [`flags-storiche/${id}`]);
    };
    const match = historical.find(([name, founders, governments]) =>
      name.test(nome) && founders.includes(founder) && governments.includes(gov));
    const exact = match && historicalFlag(match[3], match[4]);
    if (exact) return exact;

    const monarchy = ["M", "A", "V", "K"].includes(gov);
    const military = ["D", "G", "N", "Y"].includes(gov);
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
      const ensign = founder === "ESP" && historicalFlag("ESP-stato", "Insegna spagnola con le armi nella fascia gialla, secondo il precedente navale.", "ESP");
      return ensign || result(original, founder === "GBR" ? "La Union Jack resta il vessillo nazionale, come nell’uso cerimoniale dell’esercito." :
        "Il governo militare conserva il vessillo nazionale.", founder === "GBR" ? "GBR" : "military");
    }
    if (gov === "C" && union && members.length > 1 && founder === "LTU") {
      const rss = historicalFlag("LTU-rss", "Vessillo della RSS lituana per uno stato membro di un’unione socialista.", "LTU");
      if (rss) return rss;
    }
    if (gov === "C") {
      return result(original, "Il cambio di regime conserva la bandiera nazionale. Il modello sovietico è riservato alle unioni socialiste.", "LTU");
    }
    if (founder === "ESP" && monarchy) {
      const stateFlag = historicalFlag("ESP-stato", "La monarchia conserva il vessillo del fondatore con le armi vere nella fascia gialla.", "ESP");
      if (stateFlag) return stateFlag;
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
    if (gov === "P" && founder === "JAM" && info.protector === "GBR" && asset("stemmi", "JAM-badge")) {
      const badge = image(encodeSvg(asset("stemmi", "JAM-badge")), 581, 194, 212, 212);
      return result(svg(rect(0, 0, 900, 600, "#012169") + image(flag("GBR"), 0, 0, 450, 300, "none") +
        '<circle cx="687" cy="300" r="113" fill="#fff"/>' + badge),
      "La Blue Ensign di un dominio britannico porta l’Union Jack nel cantone e il distintivo storico della Giamaica al battente.", "JAM", ["stemmi/JAM-badge"]);
    }
    if (members.length >= 2 && members.length <= 5 &&
        (["F", "U"].includes(gov) || (gov === "R" && (union || origin === "dual"))) && starZones[founder]) {
      const [width, x, y, span, color] = starZones[founder];
      const interval = span / members.length;
      const stars = members.map((_, i) => star(x - span / 2 + (i + 0.5) * interval, y, Math.min(57, interval * 0.47), color));
      return result(svg(image(original, 0, 0, width, 600) + stars.join(""), width),
        "Una stella per membro nel campo libero del vessillo del fondatore.", "stars");
    }
    if (gov === "R" && founder === "CUB") {
      return result(original, "La repubblica conserva la stella solitaria nel triangolo all’asta.", "CUB");
    }
    return result(original, "Il nuovo stato conserva il vessillo del fondatore.", "civil");
  }

  return { derive };
}

module.exports = { fromData };
