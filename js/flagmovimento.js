// Insegne dei movimenti immaginari. Il salvataggio contiene la ricetta, non l'SVG.
(function () {
  const GD = window.GD = window.GD || {};
  const GOVERNI = { C: "rivoluzione", N: "naz", D: "nazionale", G: "giunta", Y: "rivoluzione", E: "religioso", I: "religioso", L: "religioso", T: "teocrazia" };
  const COMUNISTE = new Set(["CHN", "VNM", "PRK", "LAO", "AGO", "MOZ"]);
  const CORONATE = new Set(["ESP", "LIE", "MNE", "VAT", "MCO", "BRN", "SMR", "HRV", "SRB", "SVK", "AND", "BMU"]);
  const RELIGIOSE = new Set(["AFG", "IRN", "IRQ", "SAU", "PAK", "MRT", "TUN", "DZA", "MYS", "MDV", "BRN", "COM", "ISR", "VAT", "LBY", "TUR", "AZE", "UZB", "TKM", "CYN", "GRL"]);
  const GOV_PER_TIPO = {
    ns: "N", naz: "N", nazionale: "D", giunta: "G", religioso: "I", teocrazia: "T", rivoluzione: "C",
  };
  function pulita(id, gov) {
    return (!COMUNISTE.has(id) || gov === "C") &&
      (!CORONATE.has(id) || /^[AMVK]$/.test(gov)) &&
      (!RELIGIOSE.has(id) || /^[EILT]$/.test(gov));
  }
  function famiglia(gov) {
    if (gov === "C") return "comunista";
    if (/^[AMVK]$/.test(gov)) return "monarchica";
    if (/^[EILT]$/.test(gov)) return "religiosa";
    return "laica";
  }
  function neutra(id, gov) {
    if (id === "CHN" && gov !== "C") return "=TWN";
    return pulita(id, gov) ? "=" + id : null;
  }

  function disegna(id, tipo, fonte = "", info = {}) {
    const membri = info.members?.length ? info.members : [id];
    const continuita = tipo === "giunta" || tipo === "nazionale";
    if (continuita && membri.length === 1 && fonte) return fonte;

    const disegnatore = window.GD_BANDIERE_NUOVE;
    if (disegnatore) {
      const gov = tipo === "ns" ? "N" : info.gov || GOV_PER_TIPO[tipo] || "R";
      const dati = { ...info, gov, members: membri };
      return disegnatore.disegna(disegnatore.ricetta(info.nome || id + "|" + tipo, dati));
    }

    // I vecchi caricatori dell'app hanno comunque il drappo a colori nazionali.
    const palette = (window.GD_FLAGCOLORS?.[id] || []).map(([colore]) => colore)
      .filter((c) => /^#[0-9a-f]{6}$/i.test(c));
    const [a = "#17395d", b = "#faf5e7", c = a] = palette;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 60"><path fill="${a}" d="M0 0h90v60H0z"/><path fill="${b}" d="M0 20h90v20H0z"/><path fill="${c}" d="M0 40h90v20H0z"/></svg>`;
    return "data:image/svg+xml;utf8," + encodeURIComponent(svg);
  }

  GD.flagMovimento = { tipo: gov => GOVERNI[gov] || null, famiglia, neutra, disegna };
})();
