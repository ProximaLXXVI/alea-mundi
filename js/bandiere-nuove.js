// Disegni originali: colori dei fondatori e dei membri, schemi regionali, emblemi civili.
(function (root) {
  "use strict";
  const bianco = "#faf5e7", oro = "#e9b847", blu = "#17395d";
  const linee = ["tricolore orizzontale", "tricolore verticale", "fascia all’asta", "triangolo all’asta",
    "cantone", "disco", "fascia bordata", "losanga", "quartieri", "fasce gemelle"];
  const famiglie = [
    ["nordica", /nordic|scandinav/i, [blu, "#a82b3a", bianco], ["croce nordica", "fascia bordata", "croce nordica", "fasce gemelle"]],
    ["panaraba", /arab|maghreb|levant|gulf/i, ["#141c22", "#14734f", bianco, "#b8273a"],
      ["tricolore orizzontale", "triangolo all’asta", "fascia all’asta", "fasce gemelle"]],
    ["panafricana", /africa|sahel|bantu/i, ["#176846", "#a9213a", oro],
      ["tricolore verticale", "triangolo all’asta", "fascia bordata", "disco", "quartieri"]],
    ["panslava", /slav|balkan/i, ["#1d4173", "#ac293a", bianco], ["tricolore orizzontale", "cantone", "fasce gemelle", "fascia bordata"]],
    ["andina", /andean|andes/i, ["#d9a331", "#214d80", "#a52b42"], ["tricolore orizzontale", "fascia all’asta", "losanga", "disco"]],
    ["centroamericana", /central america|mesoamerica/i, ["#24659b", bianco, "#173d55"], ["fascia bordata", "tricolore verticale", "disco", "fasce gemelle"]],
    ["sud-est asiatico", /south.east.*asia|indoch|malay/i, ["#a42135", "#193b68", oro, bianco], ["fasce gemelle", "cantone", "disco", "fascia all’asta"]],
  ];
  const nord = new Set(["DNK", "FIN", "ISL", "NOR", "SWE", "FRO"]);
  const ande = new Set(["COL", "ECU", "VEN", "PER", "BOL"]);
  const arabia = new Set("DZA BHR COM DJI EGY IRQ JOR KWT LBN LBY MRT MAR OMN PSE PSX QAT SAU SOM SDN SYR TUN ARE YEM".split(" "));
  const slavi = new Set("BLR BIH BGR HRV CZE MKD MNE POL RUS SRB SVK SVN UKR".split(" "));
  // L'ordinamento decide cosa ha senso rappresentare. Il paese decide come.
  const GOV = {
    R: "civile", F: "unione", M: "civile", A: "dinastica", I: "islamica", E: "islamica",
    C: "socialista", D: "civile", G: "continuità", O: "civile", V: "dinastica", K: "dinastica",
    T: "cristiana", L: "islamica", B: "civile", N: "continuità", Y: "civile", P: "protettorato",
    H: "civile", Z: "civile", S: "civile", W: "unione", U: "unione",
  };
  const conMezzaluna = new Set("DZA TUR TUN PAK MYS MRT AZE UZB TKM COM MDV SGP".split(" "));
  const sostenitoriCorona = new Set("GBR ESP BEL NLD LUX DNK NOR SWE MCO LIE AND AUT HUN PRT ITA FRA POL ROU SRB BGR GRC RUS".split(" "));
  const peso = (value) => [...value].reduce((h, c) => Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0, 2166136261);
  const rotate = (array, offset) => array.map((_, i) => array[(i + offset) % array.length]);
  const unique = (array) => [...new Set(array.filter((x) => /^#[0-9a-f]{6}$/i.test(x)))];
  const brightness = (color) => [1, 3, 5].reduce((n, k, i) => {
    const component = parseInt(color.slice(k, k + 2), 16) / 255;
    return n + [0.2126, 0.7152, 0.0722][i] * (component <= 0.04045 ? component / 12.92 : ((component + 0.055) / 1.055) ** 2.4);
  }, 0);
  const contrast = (a, b) => {
    const measures = [brightness(a), brightness(b)].sort((x, y) => y - x);
    return (measures[0] + 0.05) / (measures[1] + 0.05);
  };

  function distanza(a, b) {
    return Math.hypot(...[1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)));
  }

  function ricetta(nome, info) {
    const meta = root.GD?.META || {};
    const membri = info.members;
    const [fonte, ...resto] = membri;
    resto.sort();
    const seed = peso([nome, fonte, ...resto, info.gov].join("|").normalize("NFC").toLowerCase());
    const palette = (id) => (root.GD_FLAGCOLORS?.[id] || []).map(([colore]) => colore);
    const profili = membri.map((id) => [meta[id]?.sub, meta[id]?.region].join(" "));
    const profilo = [info.profile?.area, info.profile?.culture, ...profili].join(" ");
    const prevalenza = (lista) => membri.filter((id) => lista.has(id)).length >= Math.ceil(membri.length * 0.67);
    const famiglia = famiglie.find(([id, pattern]) => {
      if (id === "nordica") return prevalenza(nord) && nord.has(fonte);
      if (id === "andina") return prevalenza(ande);
      if (id === "panaraba") return prevalenza(arabia);
      if (id === "panslava") return prevalenza(slavi);
      return profili.filter((p) => pattern.test(p)).length >= Math.ceil(membri.length * 0.67) ||
        (membri.length === 1 && pattern.test(profilo));
    });
    const regionali = famiglia?.[2] || [blu, bianco, oro];
    const primi = unique(palette(fonte));
    const secondi = unique(resto.flatMap(palette));
    const base = unique([primi[0], secondi.find((c) => c !== primi[0] && contrast(c, primi[0] || blu) >= 2.5),
      ...primi.slice(1), ...secondi, ...regionali, bianco, blu]);
    const campo = base[0];
    const risalto = base.slice(1).sort((a, b) => contrast(b, campo) - contrast(a, campo))[0];
    const toni = base.filter((c) => c !== campo && c !== risalto);
    const separati = toni.filter((c) => distanza(c, campo) >= 70 && distanza(c, risalto) >= 70);
    const locali = separati.filter((c) => primi.includes(c) || secondi.includes(c));
    const opzioni = locali.length ? locali : separati.length ? separati : toni;
    const terzo = opzioni[(seed >>> 9) % opzioni.length];
    const colori = [campo, risalto, terzo].filter(Boolean);
    const schemi = famiglia?.[3] || linee;
    let schema = schemi[(seed >>> 4) % schemi.length];
    const modo = GOV[info.gov] || "civile";
    let emblema = "nessun emblema";
    const quanti = Math.min(7, membri.length);
    if (modo === "continuità" && fonte === "USA") {
      const verdeMessicano = membri.includes("MEX") ? "#006847" : null;
      return { v: 6, schema: "cantone e fasce americane", area: "nordamericana",
        colori: ["#b31942", "#ffffff", "#0a3161", ...(verdeMessicano ? [verdeMessicano] : [])],
        emblema: quanti > 1 ? "stelle dei membri" : "cantone federale", quanti, seed };
    }
    if (info.gov === "M" && famiglia?.[0] === "nordica") schema = "croce nordica";
    if (info.gov === "N") schema = "tricolore orizzontale";
    if (modo === "islamica") schema = "tricolore orizzontale";
    if (modo === "dinastica" && sostenitoriCorona.has(fonte) && famiglia?.[0] !== "nordica") {
      emblema = "scudo coronato";
      schema = ["tricolore orizzontale", "tricolore verticale"][(seed >>> 4) % 2];
    }
    if (modo === "socialista") {
      emblema = "stella socialista";
      schema = ["campo e fascia", "fascia all’asta", "cantone"][(seed >>> 4) % 3];
      colori[0] = ["#b52236", "#9d222e", "#c82933"][(seed >>> 15) % 3];
      colori[1] = "#f3ce62";
      colori[2] = base.find((c) => contrast(c, colori[0]) >= 3 && c !== colori[1]) || bianco;
      if (colori[2] === colori[0]) colori[2] = bianco;
    }
    if (modo === "islamica" && conMezzaluna.has(fonte)) {
      emblema = "mezzaluna di tradizione locale";
      schema = "campo e fascia";
    }
    if (modo === "cristiana") {
      emblema = "croce nel tessuto";
      schema = famiglia?.[0] === "nordica" ? "croce nordica" : "croce di bandiera";
    }
    if (modo === "protettorato" && info.protector) {
      const patrono = palette(info.protector).find((c) =>
        distanza(c, colori[0]) >= 70 && distanza(c, colori[1]) >= 70);
      if (patrono) colori[2] = patrono;
      schema = "campo e fascia";
      emblema = "fascia del protettore";
    }
    if (schema === "disco") emblema = "disco nel tessuto";
    return { v: 6, schema, area: famiglia?.[0] || "colori locali", colori, emblema, quanti, seed };
  }

  const rect = (x, y, w, h, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
  const cerchio = (x, y, r, fill) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
  const via = (d, fill) => `<path d="${d}" fill="${fill}"/>`;
  function stella(x, y, r, fill) {
    const points = Array.from({ length: 10 }, (_, i) => {
      const angle = i * Math.PI / 5 - Math.PI / 2, radius = i % 2 ? r * 0.43 : r;
      return [(x + Math.cos(angle) * radius).toFixed(2), (y + Math.sin(angle) * radius).toFixed(2)].join(",");
    });
    return `<polygon points="${points.join(" ")}" fill="${fill}"/>`;
  }

  function disegna(rec, options) {
    const [a, b, c] = rec.colori, s = rec.schema;
    const scarto = (rec.seed >>> 15) % 3;
    const campo = rect(0, 0, 90, 60, a);
    let trama = "", insegna = "", x = 45, y = 30, tinta = b;
    // Le cariche stanno nella zona libera prevista dall'impianto.
    const n = Math.min(5, rec.quanti);
    switch (s) {
      case "cantone e fasce americane": {
        const verde = rec.colori[3];
        const strisce = verde ? [a, b, a, b, a, b, verde, b, verde] : [a, b, a, b, a, b, a, b, a];
        const h = 60 / strisce.length;
        trama = strisce.map((col, i) => rect(0, i * h, 90, h + 0.02, col)).join("") +
          rect(0, 0, 38, 4 * h, c);
        const stelle = rec.quanti > 1 ? Math.min(rec.quanti, 5) : 3;
        insegna = Array.from({ length: stelle }, (_, i) =>
          stella(19 + (i - (stelle - 1) / 2) * 7, 2 * h, 3.2, b)).join("");
        break;
      }
      case "campo e fascia":
        trama = (rec.emblema === "fascia del protettore" ? rect(0, 42, 90, 4, b) : "") +
          rect(0, 46 - scarto * 2, 90, 14 + scarto * 2, c);
        x = rec.emblema === "stella socialista" ? [22, 33, 45][scarto] : 45;
        y = 23;
        break;
      case "croce di bandiera":
        trama = rect(0, 24, 90, 12, b) + rect(39, 0, 12, 60, b);
        break;
      case "tricolore orizzontale": {
        const h = [20, 15, 23][scarto];
        trama = rect(0, h, 90, 60 - 2 * h, b) + rect(0, 60 - h, 90, h, c);
        tinta = a;
        break;
      }
      case "tricolore verticale": {
        const w = [30, 24, 34][scarto];
        trama = rect(w, 0, 90 - 2 * w, 60, b) + rect(90 - w, 0, w, 60, c);
        tinta = a;
        break;
      }
      case "diagonale":
        trama = via("M0 60L90 0H90V60Z", c) + via("M0 60L79 0H90V8L12 60Z", b);
        x = 23; y = 19;
        break;
      case "triangolo all’asta":
        trama = rect(0, 21, 90, 18, c) + via("M0 0L45 30L0 60Z", b);
        x = 14; tinta = a;
        break;
      case "fascia all’asta":
        trama = rect(0, 0, 22 + scarto * 4, 60, b) + rect(22 + scarto * 4, 44, 68 - scarto * 4, 16, c);
        x = 56; y = 22;
        break;
      case "cantone":
        trama = rect(0, 0, 39, 31, b) + rect(0, 45, 90, 15, c) +
          rect(0, 0, 39 - scarto * 3, 5, c);
        x = 19.5; y = 15.5; tinta = a;
        break;
      case "disco":
        trama = cerchio([29, 37, 45][scarto], 30, 16, b) + cerchio([29, 37, 45][scarto], 30, 11, c);
        tinta = a;
        break;
      case "fascia bordata": {
        const h = [12, 18, 24][scarto];
        trama = rect(0, (60 - h) / 2 - 3, 90, h + 6, b) + rect(0, (60 - h) / 2, 90, h, c);
        break;
      }
      case "losanga": {
        const bordo = 7 + scarto * 3;
        trama = via(`M${bordo} 30L45 5L${90 - bordo} 30L45 55Z`, b) + cerchio(45, 30, 11, c);
        break;
      }
      case "quartieri": {
        const w = [36, 45, 54][scarto];
        trama = rect(0, 0, w, 30, c) + rect(w, 30, 90 - w, 30, c) +
          rect(w - 2, 0, 4, 60, b) + rect(0, 28, 90, 4, b);
        break;
      }
      case "fasce gemelle": {
        const h = [5, 8, 11][scarto];
        trama = rect(0, 18 - h, 90, h, b) + rect(0, 42, 90, h, b) + rect(0, 18, 90, 24, c);
        break;
      }
      case "croce nordica":
        trama = rect(0, 23, 90, 14, b) + rect(25, 0, 14, 60, b) +
          rect(0, 27, 90, 6, c) + rect(29, 0, 6, 60, c);
        x = 65; y = 12;
        break;
      case "croce di Sant’Andrea":
        trama = via("M0 0H10L90 51V60H80L0 9Z M80 0H90V9L10 60H0V51Z", b) +
          via("M0 0L90 56V60L0 4Z M90 0L0 56V60L90 4Z", c);
        x = 45; y = 12;
        break;
      case "cerchio di stelle":
        trama = rect(0, 55, 90, 5, c);
        if (rec.emblema === "stelle dei membri") {
          const n = Math.max(3, rec.quanti);
          insegna = Array.from({ length: n }, (_, i) => {
            const angle = i * Math.PI * 2 / n - Math.PI / 2;
            return stella(x + Math.cos(angle) * 18, y + Math.sin(angle) * 17, 4.5, b);
          }).join("");
        }
        break;
      case "costellazione":
        trama = rect(0, 0, 90, 6, c) + rect(0, 54, 90, 6, c);
        if (rec.emblema === "stelle dei membri") {
          const stelle = rotate([[45, 18], [31, 33], [56, 27], [42, 43], [65, 38], [24, 22], [53, 43]], scarto);
          insegna = stelle.slice(0, rec.quanti).map(([cx, cy], i) => stella(cx, cy, i === 0 ? 6 : 4, b)).join("");
        }
        break;
    }
    if (!insegna) {
      if (rec.emblema === "scudo coronato") {
        // Scudo partito con corona, senza motto né contorno da insegna di reparto.
        x = s === "tricolore orizzontale" ? 27 : 45;
        const campoScudo = contrast(c, a) >= 2.5 ? c : b;
        const parteScudo = campoScudo === b ? c : b;
        insegna = via(`M${x - 6} 26h12v5q0 5-6 8q-6-3-6-8Z`, a) +
          via(`M${x - 4.5} 27.5h9v3.5q0 4-4.5 6.5q-4.5-2.5-4.5-6.5Z`, campoScudo) +
          via(`M${x} 27.5h4.5v3.5q0 4-4.5 6.5Z`, parteScudo) +
          via(`M${x - 5} 20l2.5 1.5 2.5-3 2.5 3 2.5-1.5-1.3 4.4h-7.4Z`, a);
      } else if (rec.emblema === "mezzaluna di tradizione locale") {
        insegna = cerchio(x - 1, y, 9, tinta) + cerchio(x + 2.4, y - 1.6, 8, a) + stella(x + 8, y, 3, tinta);
      } else if (rec.emblema === "stella socialista") {
        insegna = stella(x, y, 10, tinta);
      } else if (rec.emblema === "stelle dei membri" && n > 1) {
        const passo = ["cantone", "triangolo all’asta", "tricolore verticale"].includes(s) ? 5.5 : 10;
        insegna = Array.from({ length: n }, (_, i) =>
          stella(x + (i - (n - 1) / 2) * passo, y - Math.abs(i - (n - 1) / 2), passo * 0.43, tinta)).join("");
      }
    }
    return "data:image/svg+xml;utf8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${options?.width || 90}" height="${options?.height || 60}" viewBox="0 0 90 60">${campo}${trama}${insegna}</svg>`);
  }

  root.GD_BANDIERE_NUOVE = { ricetta, disegna };
})(typeof window === "undefined" ? globalThis : window);
