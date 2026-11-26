// Simboli originali per Alea Mundi, disegnati su una griglia 24 × 24.
(function () {
  const path = (d) => `<path d="${d}"/>`;
  const line = (d, width = 2) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const circle = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}"/>`;
  const point = (r, a) => [(Math.cos(a) * r + 12).toFixed(2), (Math.sin(a) * r + 12).toFixed(2)];
  const radial = (n, outer, inner) => Array.from({ length: 2 * n }, (_, i) =>
    point(i % 2 ? inner : outer, i * Math.PI / n - Math.PI / 2).join(",")).join(" ");
  const polygon = (points) => `<polygon points="${points}"/>`;
  const star = polygon(radial(5, 11, 4.8));
  const leaf = (x, y, angle) =>
    `<ellipse cx="${x}" cy="${y}" rx="3.4" ry="1.55" transform="rotate(${angle} ${x} ${y})"/>`;
  const rays = (n, r0, r1, width) => Array.from({ length: n }, (_, i) => {
    const angle = i * 2 * Math.PI / n;
    return line(`M${point(r0, angle).join(" ")}L${point(r1, angle).join(" ")}`, width);
  }).join("");
  const branch = line("M5 21Q11 15 18 4") + leaf(8, 15, 45) + leaf(12, 16, -18)
    + leaf(12, 10, 52) + leaf(16, 11, -24) + leaf(17, 6, -56);
  const simple = {
    stella: star,
    sole: circle(12, 12, 4.6) + rays(8, 7.2, 10.4, 2.2),
    mezzaluna: path("M19.8 5A10 10 0 1 0 20 19A8 8 0 0 1 19.8 5Z"),
    croce: path("M10 2H14V9H21V13H14V22H10V13H3V9H10Z"),
    "croce-ortodossa": line("M12 2V22M8 6H16M4 11H20M8 15L16 19", 2.4),
    giglio: path("M12 1Q5 7 10 14H8Q6 6 2 9Q-1 13 5 16L8 17H5V19H9L8 21L12 23L16 21L15 19H19V17H16L19 16Q25 13 22 9Q18 6 16 14H14Q19 7 12 1Z"),
    aquila: path("M12 6L13 3H16L18 5L15 6L14 9L21 5L23 3V13L20 16L15 15L17 20L12 22L7 20L9 15L4 16L1 13V3L3 5L10 9Z"),
    leone: path("M8 8L7 4L10 2L13 3L16 2L17 5L14 8L15 11L18 11L20 8L19 5L21 4L23 8L20 14L16 15L17 20H20V22H14L12 17L9 19L8 22H3V20L6 19L8 14L4 13L2 9L4 8L7 11L10 10Z"),
    orso: path("M2 14L3 9L6 6L11 6L14 8L17 7V5H20L21 8L23 9V12L19 13L17 18H20V20H14L13 15L8 15L7 20H2L4 17Z"),
    quercia: path("M12 1Q17 2 15 6Q22 5 20 10Q24 12 20 15Q20 19 14 19L13 23H10L11 19Q4 20 5 15Q0 12 5 9Q4 5 9 6Q7 2 12 1Z"),
    ulivo: branch,
    cedro: path("M12 1L17 7H15L21 12H18L23 17H14V22H10V17H1L6 12H3L9 7H7Z"),
    palma: path("M12 7Q5 1 1 10Q5 7 10 10Q3 10 3 16Q6 12 11 12L9 23H14L13 12Q18 12 21 16Q21 10 14 10Q19 7 23 10Q19 1 12 7Z"),
    montagna: path("M1 19L8 8L11 12L15 4L23 19Z"),
    onda: path("M1 16Q5 16 8 10Q13 2 19 5Q23 7 21 12Q20 8 17 9Q14 10 15 13Q17 17 23 16V20H1Z"),
    "ruota-dharma": `<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.2"/>` + circle(12, 12, 2.8) + rays(8, 2, 8.5, 1.6),
    loto: path("M12 2Q19 8 16 14Q19 8 23 8Q23 18 15 20H9Q1 18 1 8Q5 8 8 14Q5 8 12 2Z"),
    gru: path("M1 5L10 9L12 15L16 14L18 7L21 6L24 8L20 9L19 16L16 19H13L9 22H6L10 17L6 15Z"),
    drago: path("M5 21Q0 18 4 13Q7 10 13 12Q17 13 17 10Q17 8 14 8H10L11 5L15 4L17 1L19 4L22 4L23 7L19 8Q23 14 17 17Q14 19 10 16Q6 15 6 18L9 22Z"),
    crisantemo: circle(12, 12, 3.2) + Array.from({ length: 8 }, (_, i) =>
      `<ellipse cx="12" cy="6.5" rx="2.1" ry="4" transform="rotate(${45 * i} 12 12)"/>`).join(""),
    pagoda: path("M12 2L16 6L20 7L18 9H14L21 13H23L21 15H15L22 19H24L22 21H2L0 19H2L9 15H3L1 13H3L10 9H6L4 7L8 6Z"),
    baobab: path("M10 22L9 11L6 9L2 10L1 7L5 5L8 6L8 3L12 2L15 4L18 3L22 5L23 8L18 8L15 11L14 22Z"),
    tamburo: path("M3 4Q12 1 21 4L19 9L15 14L16 19L19 21Q12 24 5 21L8 19L9 14L5 9Z"),
    "lancia-scudo": line("M3 21L20 4M4 4L21 21", 2.2)
      + path("M18 4L22 2L20 6ZM4 6L2 2L6 4ZM12 3Q22 10 12 22Q2 10 12 3Z"),
    condor: path("M1 4L6 7L10 9L12 7L14 5L17 7L16 9L23 4L22 12L18 16L14 15L15 20L12 22L9 20L10 15L6 16L2 12Z"),
    intihuatana: path("M9 3H15L16 10H18V14H21V18H23V22H1V18H3V14H6V10H8Z"),
    mais: path("M12 2Q18 2 17 13L21 9Q21 17 15 20L12 23L9 20Q3 17 3 9L7 13Q6 2 12 2Z"),
    giaguaro: path("M1 11Q2 6 7 8L9 9L15 8L18 6L20 6L22 9L23 11L19 13L17 19H21V21H15L14 15H9L7 21H2V19H4L5 14Q1 13 1 11Z"),
    felce: line("M4 22Q14 17 19 2", 2) + leaf(8, 17, 39) + leaf(12, 18, -25)
      + leaf(11, 12, 42) + leaf(16, 13, -28) + leaf(15, 7, 58) + leaf(19, 7, -39),
    pirogue: path("M1 16Q9 18 23 15L20 20H5ZM11 4L20 14H11ZM9 6V14H3Z"),
    conchiglia: path("M9 22L8 18Q1 15 2 8Q3 2 12 1Q21 2 22 8Q23 15 16 18L15 22Z"),
    tartaruga: path("M12 1Q15 1 15 5L14 6L16 7L19 5Q23 5 22 9L19 12L18 15L21 18Q22 21 18 20L15 19L12 23L9 19L6 20Q2 21 3 18L6 15L5 12L2 9Q1 5 5 5L8 7L10 6L9 5Q9 1 12 1Z"),
    ingranaggio: `<path fill-rule="evenodd" d="M${radial(12, 10.8, 8.2)}Z M16.1 12a4.1 4.1 0 1 0-8.2 0a4.1 4.1 0 1 0 8.2 0Z"/>`,
    libro: path("M1 5Q7 3 11 7V21Q7 17 1 19ZM23 5Q17 3 13 7V21Q17 17 23 19Z"),
    bilancia: line("M12 3V20M7 21H17M3 7H21M5 8L2 15H8ZM19 8L16 15H22Z", 1.8),
    spada: path("M12 1L15 5L14 15H20V18H14V23H10V18H4V15H10L9 5Z"),
    corona: path("M1 6L7 11L12 3L17 11L23 6L21 20H3Z"),
    alloro: branch + '<g transform="translate(24 0) scale(-1 1)">' + branch + '</g>',
  };

  // I dettagli interni si omettono quando il simbolo occupa pochi pixel.
  const details = {
    aquila: "M4 8L8 11M4 11L7 13M20 8L17 10M20 11L17 13M11 18H13",
    leone: "M11 5H12M11 13L13 15",
    orso: "M18 9H19M5 12L8 10",
    quercia: "M12 18V7M12 12L8 10M12 15L16 12",
    cedro: "M8 15H16M10 11H14",
    palma: "M11 19H13M11.4 16H13",
    montagna: "M12 11L15 7L18 12",
    onda: "M4 17Q8 16 11 11Q13 8 16 7",
    loto: "M12 7Q9 13 12 17Q15 13 12 7",
    gru: "M8 11L11 15M17 16H14",
    drago: "M18 6H19M8 13Q12 12 15 15",
    pagoda: "M8 19H16M9 13H15",
    baobab: "M11 19L12 11L9 7M12 11L15 7",
    tamburo: "M6 6H18M8 7L12 13L16 7",
    "lancia-scudo": "M12 8V17M9 12H15",
    condor: "M4 9L8 12M20 9L16 12M11 18H13",
    intihuatana: "M8 18H16M10 14H14",
    mais: "M10 6H14M10 9H14M10 12H14M12 5V15",
    giaguaro: "M8 11H9M12 11H13M16 10H17",
    pirogue: "M6 18H18",
    conchiglia: "M11 17L6 7M12 17V5M13 17L18 7",
    tartaruga: "M12 7L16 10V15L12 18L8 15V10Z",
    corona: "M5 17H19M12 11V14",
  };

  const GD = (window.GD = window.GD || {});
  GD.flagSymbols = {
    has: (id) => Object.hasOwn(simple, id),
    draw(id, compact) {
      if (!Object.hasOwn(simple, id)) return "";
      const detail = compact || !Object.hasOwn(details, id) ? "" :
        `<path class="dettaglio" d="${details[id]}" fill="none" stroke="var(--dettaglio)" stroke-width="1.05" stroke-linecap="round" stroke-linejoin="round"/>`;
      return simple[id] + detail;
    },
  };
})();
