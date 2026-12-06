// Disegni originali: colori dei fondatori e dei membri, schemi regionali, emblemi civili.
(function (root) {
  "use strict";
  const bianco = "#faf5e7", oro = "#e9b847", blu = "#17395d";
  const linee = ["tricolore orizzontale", "tricolore verticale", "diagonale", "triangolo all’asta",
    "cantone", "disco", "cerchio di stelle", "costellazione", "croce di Sant’Andrea"];
  const famiglie = [
    ["nordica", /nordic|scandinav/i, [blu, "#a82b3a", bianco], ["croce nordica", "croce nordica", "croce di Sant’Andrea", "cantone"]],
    ["panaraba", /arab|maghreb|levant|gulf/i, ["#141c22", "#14734f", bianco, "#b8273a"], [linee[0], linee[3], linee[2], linee[5]]],
    ["panafricana", /africa|sahel|bantu/i, ["#176846", "#a9213a", oro], [linee[1], linee[2], linee[3], linee[6], linee[5]]],
    ["panslava", /slav|balkan/i, ["#1d4173", "#ac293a", bianco], [linee[0], linee[4], linee[8], linee[6]]],
    ["andina", /andean|andes/i, ["#d9a331", "#214d80", "#a52b42"], [linee[1], linee[2], linee[3], linee[7]]],
    ["centroamericana", /central america|mesoamerica/i, ["#24659b", bianco, "#173d55"], [linee[0], linee[1], linee[5], linee[6]]],
    ["sud-est asiatico", /south.east.*asia|indoch|malay/i, ["#a42135", "#193b68", oro, bianco], [linee[2], linee[4], linee[5], linee[7]]],
  ];
  const nord = new Set(["DNK", "FIN", "ISL", "NOR", "SWE", "FRO"]);
  const ande = new Set(["COL", "ECU", "VEN", "PER", "BOL"]);
  const arabia = new Set("DZA BHR COM DJI EGY IRQ JOR KWT LBN LBY MRT MAR OMN PSE PSX QAT SAU SOM SDN SYR TUN ARE YEM".split(" "));
  const slavi = new Set("BLR BIH BGR HRV CZE MKD MNE POL RUS SRB SVK SVN UKR".split(" "));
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
      ...regionali, ...primi.slice(1), ...secondi, bianco, blu]);
    const campo = base[0];
    const risalto = base.slice(1).sort((a, b) => contrast(b, campo) - contrast(a, campo))[0];
    const toni = base.filter((c) => c !== campo && c !== risalto);
    const terzo = toni[(seed >>> 9) % toni.length];
    const colori = [campo, risalto, terzo].filter(Boolean);
    const schemi = famiglia?.[3] || linee;
    const schema = schemi[(seed >>> 4) % schemi.length];
    const emblema = ["M", "V", "K"].includes(info.gov) ? "corona" :
      info.gov === "C" ? "stella socialista" :
      ["I", "L"].includes(info.gov) && (famiglia?.[0] === "panaraba" || info.faith === "islam") ? "mezzaluna" :
      info.gov === "T" && /christ|cathol|orthodox|lutheran/i.test(info.faith) ? "croce" :
      info.union || membri.length > 1 ? "stelle dei membri" : "stella civica";
    return { v: 6, schema, area: famiglia?.[0] || "colori locali", colori, emblema, quanti: Math.min(7, membri.length), seed };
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
    switch (s) {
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
      case "cantone":
        trama = rect(0, 0, 39, 31, b) + rect(0, 45, 90, 15, c);
        x = 19.5; y = 15.5; tinta = a;
        break;
      case "disco":
        trama = cerchio(45, 30, 18 + scarto * 2, b) + rect(0, 53, 90, 7, c);
        tinta = a;
        break;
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
      if (rec.emblema === "corona") {
        insegna = via(`M${x - 9} ${y - 5}l5 4 4-7 4 7 5-4-2 12h-14Z`, tinta);
      } else if (rec.emblema === "mezzaluna") {
        insegna = via(`M${x + 5} ${y - 8}a9 9 0 1 0 0 16a8 8 0 0 1 0-16Z`, tinta);
      } else if (rec.emblema === "croce") {
        insegna = rect(x - 2, y - 9, 4, 17, tinta) + rect(x - 7, y - 4, 14, 4, tinta);
      } else if (rec.emblema === "stelle dei membri" && rec.quanti > 1) {
        const n = Math.min(5, rec.quanti);
        const passo = ["cantone", "triangolo all’asta", "tricolore verticale"].includes(s) ? 5 : 10;
        insegna = Array.from({ length: n }, (_, i) =>
          stella(x + (i - (n - 1) / 2) * passo, y - Math.abs(i - (n - 1) / 2), passo * 0.46, tinta)).join("");
      } else {
        insegna = stella(x, y, 7 + scarto, tinta);
      }
    }
    return "data:image/svg+xml;utf8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${options?.width || 90}" height="${options?.height || 60}" viewBox="0 0 90 60">${campo}${trama}${insegna}</svg>`);
  }

  root.GD_BANDIERE_NUOVE = { ricetta, disegna };
})(typeof window === "undefined" ? globalThis : window);
