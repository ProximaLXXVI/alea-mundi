// Insegne dei movimenti immaginari. Il salvataggio contiene la ricetta, non l'SVG.
(function () {
  const GD = window.GD = window.GD || {};
  const GOVERNI = { C: "rivoluzione", N: "naz", D: "nazionale", G: "giunta", Y: "rivoluzione", E: "religioso", I: "religioso", L: "religioso", T: "teocrazia" };
  const COMUNISTE = new Set(["CHN", "VNM", "PRK", "LAO", "AGO", "MOZ"]);
  const CORONATE = new Set(["ESP", "LIE", "MNE", "VAT", "MCO", "BRN", "SMR", "HRV", "SRB", "SVK", "AND", "BMU"]);
  const RELIGIOSE = new Set(["AFG", "IRN", "IRQ", "SAU", "PAK", "MRT", "TUN", "DZA", "MYS", "MDV", "BRN", "COM", "ISR", "VAT", "LBY", "TUR", "AZE", "UZB", "TKM", "CYN", "GRL"]);
  const BIANCO = "#fff4df", SCURO = "#172131", ROSSO = "#b62238", NERO = "#171719", VERDE = "#17684c";
  const RACCOLTE = {
    ns: ["ali", "torcia", "punta", "orbita"],
    naz: ["ali", "torcia", "punta", "orbita"],
    nazionale: ["punta", "ali", "torcia"],
    giunta: ["scaglioni", "punta", "orbita"],
    religioso: ["luna", "sole", "ottagono", "libro"],
    teocrazia: ["sole", "libro", "ottagono"],
    rivoluzione: ["stella"],
  };
  const FIGURE = {
    ali: "M-50 -26L-7 -12V10L-37 0L-49 -12L-27 -8ZM50 -26L7 -12V10L37 0L49 -12L27 -8ZM0 -9L10 15L0 28L-10 15Z",
    torcia: "M-16 5Q-33 -12 -3 -35Q-8 -15 12 -22Q30 -8 13 5ZM-16 10H16L7 35H-7Z",
    punta: "M0 -37L21 -4L10 -7L9 25L0 34L-9 25L-10 -7L-21 -4ZM-32 19L-19 7L-17 26ZM32 19L19 7L17 26Z",
    orbita: "M-35-9L-17-31H18L35-9L27-2L14-19H-13L-26-2ZM35 9L17 31H-18L-35 9L-27 2L-14 19H13L26 2ZM0 -9L9 0L0 9L-9 0Z",
    scaglioni: "M-35 -1L0 -29L35 -1L28 9L0 -11L-28 9ZM-26 16L0 -3L26 16L20 26L0 13L-20 26Z",
    luna: "M26 -30A34 34 0 1 0 31 25A29 29 0 0 1 26 -30ZM20 5L32 -9L44 5L32 19Z",
    sole: "M0-42L7-23L24-32L23-14L42-9L27 2L39 16L20 18L19 36L4 26L-7 42L-12 24L-30 30L-25 12L-42 5L-26-5L-34-22L-15-20L-12-38L-2-26Z",
    ottagono: "M-15-36H15L36-15V15L15 36H-15L-36 15V-15ZM0-16L16 0L0 16L-16 0Z",
    libro: "M-39-22Q-20-31-3-15V26Q-20 13-39 21ZM39-22Q20-31 3-15V26Q20 13 39 21Z",
    stella: "M0 -41L10 -13L39 -13L16 5L24 33L0 17L-24 33L-16 5L-39 -13L-10 -13Z",
  };
  const seme = (testo) => {
    let n = 2166136261;
    for (const c of testo) n = Math.imul(n ^ c.charCodeAt(0), 16777619);
    return n >>> 0;
  };
  const rect = (w, h, c, x = 0, y = 0) => '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + c + '"/>';
  const escape = (x) => x.replace(/[&"<>]/g, c => ({ "&": "&amp;", '"': "&quot;", "<": "&lt;", ">": "&gt;" })[c]);
  function colori(id) {
    return (window.GD_FLAGCOLORS?.[id] || []).filter(([c, peso]) => /^#[0-9a-f]{6}$/i.test(c) && peso >= 5).map(([c]) => c);
  }
  function luminosita(c) {
    const n = parseInt(c.slice(1), 16);
    return ((n >> 16) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114) / 255;
  }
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

  function disegna(id, tipo, fonte = "") {
    const s = seme(id + "|" + tipo), palette = colori(id);
    const campo = palette[0] || SCURO;
    const secondo = palette.find(c => Math.abs(luminosita(c) - luminosita(campo)) > 0.28) || (luminosita(campo) > 0.5 ? SCURO : BIANCO);
    let fondo = campo, body = "", x = 450, y = 300, scala = 2.8 + (s % 13) / 40;
    const simboli = RACCOLTE[tipo], figura = simboli?.[(s >>> 7) % simboli.length];
    const bordo = 62 + (s >>> 10) % 70;
    switch (tipo) {
      case "religioso":
      case "teocrazia":
        fondo = s & 1 ? BIANCO : VERDE;
        body = rect(900, 600, fondo) + rect(bordo + 50, 600, fondo === VERDE ? BIANCO : VERDE);
        x += bordo / 2;
        break;
      case "rivoluzione":
        fondo = s & 1 ? ROSSO : NERO;
        body = rect(900, 600, fondo) + (s & 2 ? '<path fill="' + (fondo === ROSSO ? NERO : ROSSO) + '" d="M900 0V600H0Z"/>' :
          rect(900, 300, fondo === ROSSO ? NERO : ROSSO, 0, 300));
        x = 250 + (s >>> 11) % 258;
        break;
      case "giunta":
      case "nazionale":
        if (/^data:image\/(?:svg\+xml|png|jpe?g|webp);/i.test(fonte)) {
          x = 720; y = 450; scala = 2.15;
          body = '<image href="' + escape(fonte) + '" x="0" y="0" width="900" height="600" preserveAspectRatio="none"/>' +
            '<path fill="' + campo + '" stroke="' + secondo + '" stroke-width="9" d="M612 447l108-99 108 99-108 107Z"/>';
          break;
        }
        // I colori nazionali restano riconoscibili quando la vecchia insegna aveva simboli incompatibili.
        body = rect(900, 600, campo) + rect(900, 600 - 2 * bordo, secondo, 0, bordo);
        fondo = secondo;
        break;
      case "ns":
      case "naz":
        body = rect(900, 600, campo);
        switch ((s >>> 16) % 3) {
          case 0:
            body += '<circle cx="450" cy="300" r="' + (170 + (s % 27)) + '" fill="' + secondo + '"/>';
            fondo = secondo;
            break;
          case 1:
            body += rect(900, bordo, SCURO) + rect(900, bordo, SCURO, 0, 600 - bordo);
            break;
          default:
            body += rect(bordo, 600, secondo);
            x += bordo / 2;
        }
        break;
      default:
        body = id === "ESP" ? rect(900, 600, "#ad1519") + rect(900, 300, "#ffc400", 0, 150) :
          rect(900, 600, campo) + rect(900, 600 - 2 * bordo, secondo, 0, bordo);
    }
    if (figura) {
      const col = luminosita(fondo) > 0.55 ? SCURO : BIANCO;
      body += '<path fill="' + col + '" fill-rule="evenodd" transform="translate(' + x + ' ' + y + ') scale(' + scala + ')" d="' + FIGURE[figura] + '"/>';
    }
    return "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="600" viewBox="0 0 900 600">' + body + "</svg>");
  }

  GD.flagMovimento = { tipo: gov => GOVERNI[gov] || null, famiglia, neutra, disegna };
})();
