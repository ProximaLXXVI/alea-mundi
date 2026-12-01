// Alea Mundi — nomi pseudo-realistici per le nazioni nate dagli eventi
(function () {
  const GD = (window.GD = window.GD || {});
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const SUB = {
    "Southern Asia": "dell'Asia Meridionale", "Eastern Asia": "dell'Asia Orientale", "South-Eastern Asia": "del Sud-est Asiatico",
    "Western Asia": "del Vicino Oriente", "Central Asia": "dell'Asia Centrale", "Northern Europe": "del Nord Europa",
    "Western Europe": "dell'Europa Occidentale", "Eastern Europe": "dell'Europa Orientale", "Southern Europe": "dell'Europa Meridionale",
    "Northern Africa": "del Nordafrica", "Western Africa": "dell'Africa Occidentale", "Eastern Africa": "dell'Africa Orientale",
    "Middle Africa": "dell'Africa Centrale", "Southern Africa": "dell'Africa Australe", "Northern America": "del Nordamerica",
    "Central America": "dell'America Centrale", "Caribbean": "dei Caraibi", "South America": "del Sudamerica",
    "Australia and New Zealand": "dell'Australasia", Melanesia: "della Melanesia", Micronesia: "della Micronesia", Polynesia: "della Polinesia",
  };
  const sub = (s) => SUB[s] || "dei Popoli Liberi";
  const DIR = { E: "Orientale", W: "Occidentale", N: "Settentrionale", S: "Meridionale" };

  function direction(fromId, ids) {
    if (!GD.centroid) return null;
    const a = GD.centroid(fromId);
    if (!a) return null;
    let x = 0, y = 0, n = 0;
    for (const id of ids) { const c = GD.centroid(id); if (c) { x += c[0]; y += c[1]; n++; } }
    if (!n) return null;
    const dx = x / n - a[0], dy = y / n - a[1];
    return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? DIR.E : DIR.W) : dy > 0 ? DIR.S : DIR.N;
  }

  GD.names = {
    pick,
    revolt(base) {
      return pick(["Repubblica Libera", "Repubblica Popolare", "Fronte di Liberazione", "Stato Libero", "Repubblica Democratica", "Comune Rivoluzionaria", "Repubblica Indipendente", "Consiglio Provvisorio"]) + " " + GD.game.di(base);
    },
    civil(G, o, group) {
      const META = GD.META;
      if (group.length === 1) return this.revolt(META[group[0]].n);
      const home = G.home(o);
      const base = G.origName(home);
      const dir = direction(home, group);
      const big = group.slice().sort((a, b) => META[b].pop - META[a].pop)[0];
      const cnt = {};
      for (const id of group) cnt[META[id].sub] = (cnt[META[id].sub] || 0) + 1;
      const s = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0];
      const opts = [`Confederazione ${sub(s)}`, `Lega ${sub(s)}`, `Repubblica ${G.identityPlace(big)}`, `Federazione ${G.identityPlace(big)}`];
      if (dir) opts.push(`${base} ${dir}`, `${base} ${dir}`, `Repubblica ${dir} ${G.identityPlace(home)}`);
      return pick(opts);
    },
    merge(a, b, s) {
      const A = GD.game.di(a), B = GD.game.di(b);
      const paesi = A + " e " + (A.startsWith("di ") && B.startsWith("di ") ? b : B);
      return pick([`Unione ${paesi}`, `Federazione ${paesi}`, `Regno Unito ${paesi}`, `Confederazione ${sub(s)}`, `${a}-${b}`]);
    },
    coup(base) {
      return pick(["Giunta Militare", "Impero", "Regno", "Repubblica Popolare", "Repubblica Socialista", "Sacro Impero", "Direttorio", "Repubblica Federale", "Granducato", "Stato Nuovo"]) + " " + GD.game.di(base);
    },
  };
})();
