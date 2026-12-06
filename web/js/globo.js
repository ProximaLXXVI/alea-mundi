// Vista globo (Andrea 17/11): la Terra come una sfera nello spazio, stile semplice. Bandiere sugli imperi, gira da sola quando
// nessuno la tocca, si trascina e si avvicina con rotella o due dita; durante le battaglie si gira verso il fronte.
// Avvicinandosi compaiono i simboli (web/js/simboli.js). Si accende con il pulsante 🌍 o il tasto G; la mappa piatta resta sotto.
//
// Disegno (Andrea 17/11: "quando giro il mondo o clicco si tolgono le bandiere"): le bandiere si dipingono UNA volta su un
// planisfero (texture equirettangolare) quando la partita cambia; la scheda grafica (WebGL) avvolge il planisfero sulla sfera a
// ogni fotogramma. Così le bandiere restano sempre visibili, anche mentre il globo gira, e il movimento resta fluido.
// Da vicino e a globo fermo si ridipinge solo la zona inquadrata a piena risoluzione ("dettaglio"): nitida, nella stessa
// posizione (stessa proiezione), quindi senza salti. Sotto: stelle e alone (tela 2D); sopra: fronte, impero scelto e simboli
// (tela 2D). Senza WebGL resta il disegno di prima (bandiere solo a globo fermo).
(function () {
  "use strict";
  const GD = window.GD, G = GD.game, M = GD.map, CEN = window.GD_CENTRI || {};
  const KEY = "alea.globo";
  let on = false, cv = null, X = null, w = 0, h = 0, dpr = 1;
  const ZMIN = 0.8, ZMAX = 40; // Andrea 22/11: zoom fino a vedere montagne e trincee da vicino (prima 8)
  // centro verticale del globo: a metà schermo, oppure (Andrea 17/11: "non vedo più niente") a metà dello spazio libero
  // sopra la barra della battaglia quando c'è; ci arriva in modo morbido
  // anche in orizzontale: con la scheda del paese a sinistra (PC) il globo si sposta nello spazio libero a destra;
  // con la scheda in basso (telefono) o la barra della battaglia, nello spazio libero sopra
  let CY = 300, CX = 400;
  function libero(id) {
    const f = document.getElementById(id);
    if (!f || f.classList.contains("hidden") || !f.offsetHeight) return null;
    return { top: f.offsetTop, bottom: f.offsetTop + f.offsetHeight, left: f.offsetLeft, right: f.offsetLeft + f.offsetWidth };
  }
  function cyObiettivo() {
    let basso = h;
    for (const id of ["fight", "scheda", "carte"]) { const r = libero(id); if (r && r.top > 160 && r.bottom > h - 140) basso = Math.min(basso, r.top); }
    return basso < h ? Math.max(150, (84 + basso) / 2) : h / 2 + 10;
  }
  function cxObiettivo() {
    const r = libero("scheda");
    if (r && r.left < 40 && r.right < w * 0.5 && r.bottom < h - 60) return Math.min(w / 2 + 160, (r.right + w) / 2);
    return w / 2;
  }
  let zoomT = 1;
  let rot = [-12, -28, 0], zoom = 1, R0 = 300, raf = 0, lastTouch = 0, anim = null, dragging = false;
  let feats = null, limitiTerritori = null, topoFeats = null, emp = { key: "", list: [] }, stars = null, spot = null, spotTerritorio = null;
  let onClick = null, onHover = null;
  const reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;


  // Effetti delle azioni live. Il registro usa gli identificativi del server; il disegno usa il tempo assoluto.
  const lanciLive = new Map(), esitiLive = new Map(), scudiLive = new Map(), deviazioniLive = new Map();
  const invitiLive = new Map(), unioniLive = new Map(), sostegniLive = new Map();
  let fronteLive = null, zoneNucleari = {}, aereoSeguito = null;
  const orarioLive = (v) => typeof v === "number" ? v : Date.parse(v);
  const territorioLive = (id) => id == null ? null : G.capital?.(id) || (CEN[id] ? id : null);
  const terraLive = (id) => CEN[id] || CEN[territorioLive(id)];
  const chiaveVoloLive = (v) => [v.r, v.da, v.a].join(":");
  const nuovoFX = window.GD_FX || (window.GD_FX = {});
  const lancioPrecedente = nuovoFX.lancio;

  function esitoLancioLive(id, esito, abbattuto) {
    if (id == null || !["colpito", "intercettato"].includes(esito)) return;
    const k = String(id), precedente = esitiLive.get(k);
    if (precedente?.esito === esito) return;
    const volo = lanciLive.get(k), at = Date.now();
    const avanzamento = volo ? Math.max(0, Math.min(1, ((abbattuto || at) - volo.parte) / (volo.arriva - volo.parte))) : 0.8;
    const ll = volo && (esito === "colpito" ? volo.target : volo.gi(volo.aereo ? posizioneAereo(avanzamento) : avanzamento));
    esitiLive.set(k, { esito, at, ll, volo, avanzamento });
    if (volo && esito === "colpito" && volo.tipo === "nucleare") {
      if (aereoSeguito === k) nuovoFX.vista({ lon: ll[0], lat: ll[1] });
      nuovoFX.nucleare?.(volo.a, ll, volo.aereo);
    }
    if (aereoSeguito === k) aereoSeguito = null;
    if (volo && esito === "intercettato") {
      const o = G.state?.owner[volo.a] ?? volo.a, scudo = scudiLive.get(o);
      if (scudo) scudo.luce = at;
    }
    render();
  }

  Object.assign(nuovoFX, {
    lancio(ordine, ...legacy) {
      if (!ordine || typeof ordine !== "object") return lancioPrecedente?.call(this, ordine, ...legacy);
      const { id, da, a, tipo, aereo } = ordine;
      const parte = orarioLive(ordine.parte), arriva = orarioLive(ordine.arriva);
      const origine = terraLive(da), target = terraLive(a);
      if (id == null || !origine || !target || !Number.isFinite(parte) || !(arriva > parte) || !["missile", "nucleare"].includes(tipo)) return;
      const k = String(id), prima = lanciLive.get(k);
      if (prima?.da === da && prima.a === a && prima.parte === parte && prima.arriva === arriva && prima.tipo === tipo) return;
      lanciLive.set(k, { da, a, parte, arriva, tipo, aereo, target, gi: d3.geoInterpolate(origine, target) });
      const esito = esitiLive.get(k);
      if (esito && !esito.ll) {
        esitiLive.delete(k);
        esitoLancioLive(id, esito.esito);
      }
      render();
    },
    esitoLancio: esitoLancioLive,
    zoneNucleari(zone) { zoneNucleari = zone || {}; render(); },
    seguiAereo(id) {
      if (!lanciLive.has(id)) return;
      aereoSeguito = id;
      ultimoInseguimento = 0;
      if (!on) window.GD_GLOBO?.set(true);
      render();
    },
    scudo(o, attivo) {
      if (o == null || scudiLive.has(o) === !!attivo) return;
      if (attivo) scudiLive.set(o, { luce: 0 });
      else scudiLive.delete(o);
      render();
    },
    deviaVolo(idVolo, nuovaMeta) {
      if (idVolo == null || !terraLive(nuovaMeta)) return;
      const k = String(idVolo);
      if (deviazioniLive.get(k)?.meta === nuovaMeta) return;
      deviazioniLive.set(k, { meta: nuovaMeta, at: Date.now() });
      render();
    },
    inviti(da, risposte) {
      if (da == null || !Array.isArray(risposte)) return;
      const lista = new Map(risposte.filter((x) => x && x.o != null).map(({ o, stato }) => [o, stato]));
      if (lista.size) invitiLive.set(da, lista);
      else invitiLive.delete(da);
      render();
    },
    unione({ membri, bandiera, nome } = {}) {
      if (!Array.isArray(membri) || !membri.length) return;
      const elenco = [...new Set(membri)].sort();
      const k = elenco.join("|"), precedente = unioniLive.get(k);
      if (precedente?.bandiera === bandiera && precedente.nome === nome) return;
      const unita = Object.entries(G.state?.nations || {}).find(([o, n]) =>
        elenco.every((m) => (n.parts || []).some((p) => p.o === m)) && G.ownedBy(o).length);
      const ids = unita ? G.ownedBy(unita[0]) : elenco.flatMap((o) => G.ownedBy(o));
      unioniLive.set(k, { ids, membri: elenco, bandiera, nome, at: Date.now() });
      render();
    },
    sostegno(a, d, lato) {
      if (!terraLive(a) || !terraLive(d)) return;
      const k = a + "|" + d, at = Date.now(), prima = sostegniLive.get(k);
      if (prima?.lato === lato && at - prima.at < 4500) return;
      sostegniLive.set(k, { a, d, lato, at });
      render();
    },
    vista(v) {
      if (v && Number.isFinite(v.lat) && Number.isFinite(v.lon) && Math.abs(v.lat) <= 90) return versoCoordinate([[v.lon, v.lat]], 650, 2);
      const t = territorioLive(v);
      if (t) verso([t], 650, 2);
    },
  });

  function voliLive(X, ctx, at) {
    const militari = window.GD_MILITARI;
    if (!militari) return;
    const ripristina = [];
    for (const v of militari.voli?.() || []) {
      const rec = deviazioniLive.get(String(v.id)) || deviazioniLive.get(chiaveVoloLive(v));
      const a = terraLive(v.da), b = terraLive(v.a), meta = rec && terraLive(rec.meta);
      if (!a || !b || !meta) continue;
      const parte = orarioLive(v.parte), arriva = orarioLive(v.arriva);
      if (!(arriva > parte) || at > arriva + 180000) continue;
      const originale = v._gi || d3.geoInterpolate(a, b);
      const cambio = Math.max(0, Math.min(0.99, (rec.at - parte) / (arriva - parte)));
      const devia = d3.geoInterpolate(originale(cambio), meta);
      ripristina.push([v, v._gi]);
      v._gi = (t) => t < cambio ? originale(t) : devia((t - cambio) / (1 - cambio));
    }
    try { militari.drawGlobe(X, ctx); } finally {
      for (const [v, gi] of ripristina) { if (gi) v._gi = gi; else delete v._gi; }
    }
  }

  // L'andatura cresce dopo il decollo e rallenta prima dello sgancio.
  const posizioneAereo = (p) => p - Math.sin(Math.PI * 2 * p) * 0.63 / (2 * Math.PI);
  const quotaAereo = (p) => 7 + 20 * Math.sin(Math.PI * p) ** 0.6;
  let ultimoInseguimento = 0, modelloAereo;

  function spriteAereo() {
    if (modelloAereo) return modelloAereo;
    const tela = document.createElement("canvas");
    tela.width = 224; tela.height = 216;
    const x = tela.getContext("2d");
    x.translate(112, 108); x.scale(3.2, 3.2);
    const pezzo = (punti, riempi, bordo = "#1a2630") => {
      x.beginPath();
      for (const [i, [a, b]] of punti.entries()) i ? x.lineTo(a, b) : x.moveTo(a, b);
      x.closePath(); x.fillStyle = riempi; x.fill();
      x.strokeStyle = bordo; x.lineWidth = 0.48; x.stroke();
    };
    const metallo = x.createLinearGradient(-18, -28, 16, 25);
    for (const [p, tinta] of [[0, "#394652"], [.3, "#85939a"], [.5, "#b0babe"], [.64, "#697b84"], [1, "#344653"]])
      metallo.addColorStop(p, tinta);
    pezzo([[10, 0], [5, -6], [-17, -31], [-20, -30], [-17, -16], [-12, 0],
      [-17, 16], [-20, 30], [-17, 31], [5, 6]], metallo);
    pezzo([[-16, 0], [-25, -12], [-30, -12], [-28, 0], [-30, 12], [-25, 12]], "#596a73");
    for (const lato of [-1, 1]) {
      const y = lato * 9.5, gr = x.createLinearGradient(0, y - 3.2, 0, y + 3.2);
      gr.addColorStop(0, "#202b35"); gr.addColorStop(.4, "#aac0c9"); gr.addColorStop(.7, "#566973"); gr.addColorStop(1, "#283541");
      pezzo([[-1, y - 2.2], [1, y - 1.5], [1, y + 1.5], [-2, y + 2.2], [-14, y + 2.5], [-18, y + 1.8], [-18, y - 1.8], [-14, y - 2.5]], gr);
      x.strokeStyle = "#dae1df"; x.lineWidth = .4; x.beginPath();
      x.moveTo(-2, lato * 5); x.lineTo(-16.5, lato * 25); x.stroke();
      x.strokeStyle = "#374651"; x.beginPath(); x.moveTo(-15.5, lato * 15); x.lineTo(-13.8, lato * 15); x.stroke();
      x.fillStyle = lato < 0 ? "#ff5647" : "#71ebc1";
      x.beginPath(); x.arc(-17.7, lato * 29.7, .85, 0, Math.PI * 2); x.fill();
    }
    const fusoliera = x.createLinearGradient(0, -4, 0, 4);
    fusoliera.addColorStop(0, "#445561"); fusoliera.addColorStop(.35, "#d5dfe0"); fusoliera.addColorStop(.65, "#9faeb3"); fusoliera.addColorStop(1, "#334650");
    pezzo([[30, 0], [25, -1.7], [16, -3.2], [-9, -3.4], [-26, -1.8], [-30, 0],
      [-26, 1.8], [-9, 3.4], [16, 3.2], [25, 1.7]], fusoliera);
    pezzo([[20, 0], [17.6, -2.2], [14, -2.0], [15.1, 0], [14, 2.0], [17.6, 2.2]], "#142c3d");
    x.fillStyle = "#bfd6dd"; x.fillRect(16.0, -1.3, 1.8, .38);
    pezzo([[-15, -.4], [-24, -1.6], [-30, .1], [-25, 1]], "#b2bec1");
    return (modelloAereo = tela);
  }

  function disegnaAereo(P, rec, p, distruzione = 0) {
    const f = posizioneAereo(p), q = P(rec.gi(f));
    if (!q) return false;
    const n = P(rec.gi(Math.min(1, f + .003))), prima = P(rec.gi(Math.max(0, f - .003)));
    const ang = Math.atan2((n || q)[1] - (prima || q)[1], (n || q)[0] - (prima || q)[0]);
    const alt = quotaAereo(p), y = q[1] - alt;
    const sc = Math.max(.69, Math.min(.95, innerWidth / 990));
    X.save();
    if (!distruzione) {
      for (let i = 23; i > 0; i--) {
        const t = Math.max(0, p - i * .00053), s = P(rec.gi(posizioneAereo(t)));
        if (!s || t === 0) continue;
        const sy = s[1] - quotaAereo(t), d = 2.2 + i * .18;
        X.globalAlpha = (1 - i / 24) ** 1.7 * .44;
        X.fillStyle = "#e5f1f3";
        for (const l of [-1, 1]) {
          X.beginPath(); X.ellipse(s[0] - Math.sin(ang) * l * 3.5 - Math.cos(ang) * 12,
            sy + Math.cos(ang) * l * 3.5 - Math.sin(ang) * 12, d * 1.44, d * .48, ang, 0, Math.PI * 2);
          X.fill();
        }
      }
      X.globalAlpha = .47;
      X.fillStyle = "#07101b"; X.filter = "blur(2px)";
      X.beginPath(); X.ellipse(q[0] + alt * .30, q[1] + 4, 19 * sc, 7 * sc, ang, 0, Math.PI * 2); X.fill();
      X.filter = "none";
    }
    X.globalAlpha = 1 - distruzione;
    X.translate(q[0] + distruzione * 15, y + distruzione ** 2 * 60);
    X.rotate(ang + distruzione * 1.8);
    X.scale(sc, sc * (.86 + .1 * Math.cos(p * 18)));
    X.drawImage(spriteAereo(), -34, -33, 68, 66);
    X.restore();

    if (!distruzione && p > .991) {
      const caduta = Math.min(1, (p - .991) / .009), tx = q[0] + 4, ty = y + alt * caduta ** 2;
      X.fillStyle = "#e7b46e";
      X.beginPath(); X.ellipse(tx, ty, 1.6, 4.1, -.38, 0, Math.PI * 2); X.fill();
    }
    return true;
  }

  function disegnaAbbattimento(P, esito, at) {
    const e = Math.max(0, (at - esito.at) / 1000), { volo, avanzamento } = esito;
    const q = P(esito.ll);
    if (!q || e > 3.3) return;
    const y = q[1] - quotaAereo(avanzamento), scoppio = .58, terra = P(volo.target);
    disegnaAereo(P, volo, avanzamento, Math.min(1, Math.max(0, e - scoppio)));
    X.save(); X.globalCompositeOperation = "lighter";
    for (let i = 0; i < 10; i++) {
      const f = (e - i * .039) / scoppio;
      if (f < 0 || f > 1) continue;
      const origine = terra && Math.hypot(terra[0] - q[0], terra[1] - y) > 25 ? terra : [q[0] + 95, y + 125];
      const punto = (t) => [origine[0] + (q[0] - origine[0]) * t + Math.sin(t * Math.PI) * (i - 4.5) * 4,
        origine[1] + (y - origine[1]) * t];
      X.strokeStyle = i % 3 ? "#ffbe66" : "#f7e6c1";
      X.lineWidth = i % 3 ? 1.3 : 2;
      X.beginPath(); X.moveTo(...punto(Math.max(0, f - .17))); X.lineTo(...punto(f)); X.stroke();
    }
    const t = e - scoppio;
    if (t >= 0) {
      const r = 9 + Math.min(t, 1.5) * 40, lampo = X.createRadialGradient(q[0], y, 0, q[0], y, r);
      lampo.addColorStop(0, `rgba(255,244,214,${Math.max(0, 1 - t * 1.6)})`);
      lampo.addColorStop(.4, `rgba(245,124,43,${Math.max(0, .86 - t * .6)})`);
      lampo.addColorStop(1, "transparent");
      X.fillStyle = lampo; X.fillRect(q[0] - r, y - r, 2 * r, 2 * r);
      for (let i = 0; i < 19; i++) {
        const a = i * 2.39996, d = (26 + i * 2.4) * t;
        const px = q[0] + Math.cos(a) * d, py = y + Math.sin(a) * d + 70 * t * t;
        X.globalAlpha = Math.max(0, 1 - t * .8);
        X.fillStyle = i % 2 ? "#ffd692" : "#e98438";
        X.fillRect(px, py, i % 2 ? 2 : 1, 2.6);
      }
    }
    X.restore();
  }

  function disegnaAzioniLive(proj, path, at) {
    if (!(lanciLive.size || esitiLive.size || scudiLive.size || deviazioniLive.size ||
          invitiLive.size || unioniLive.size || sostegniLive.size || Object.keys(zoneNucleari).length)) return false;
    const P = (ll) => punto(proj, ll);
    const contorno = (ids, colore, riempi = false) => {
      X.beginPath();
      for (const id of ids) if (feats[id]) path(feats[id]);
      X.strokeStyle = colore; X.lineWidth = 2;
      if (riempi) { X.fillStyle = colore; X.globalAlpha = 0.17; X.fill(); X.globalAlpha = 1; }
      X.stroke();
    };
    const cerchio = (q, r, col) => {
      if (!q) return;
      X.beginPath(); X.arc(q[0], q[1], r, 0, 2 * Math.PI); X.strokeStyle = col; X.lineWidth = 2; X.stroke();
    };
    const arco = (a, b, col, tratto = []) => {
      if (!a || !b) return;
      X.beginPath(); path({ type: "LineString", coordinates: [a, b] });
      X.setLineDash(tratto); X.lineWidth = 2; X.strokeStyle = col; X.stroke(); X.setLineDash([]);
    };
    X.save();
    let animato = false;
    for (const [id, z] of Object.entries(zoneNucleari)) if (z.fino > at) contorno([id], "#f2ae54", true);
    for (const [o, scudo] of scudiLive) {
      const ids = G.ownedBy(o);
      if (!ids.length) continue;
      contorno(ids, at - scudo.luce < 2200 ? "#b6f7ff" : "#62bfff");
      cerchio(P(terraLive(territorioLive(o))), at - scudo.luce < 2200 ? 18 : 10, "#62bfff");
    }
    for (const [da, lista] of invitiLive) for (const [o, stato] of lista) {
      if (stato === "no") continue;
      arco(terraLive(territorioLive(da)), terraLive(territorioLive(o)), stato === "si" ? "#73e7bc" : "#ffd782", stato === "attesa" ? [5, 4] : []);
    }
    for (const rec of unioniLive.values()) {
      if (at - rec.at >= 8000) continue;
      const ids = rec.ids.length ? rec.ids : rec.membri.flatMap((o) => G.ownedBy(o));
      contorno(ids, "#9ff1c8", true);
      const q = ids.map((id) => P(CEN[id])).find(Boolean);
      if (!q) continue;
      const src = window.FLAG_DATA?.[rec.bandiera] || rec.bandiera;
      const flag = src && M.flagEntry(src);
      if (flag?.ready) X.drawImage(flag.img, ...M.fitFlag(flag.img, q[0] - 14, q[1] - 30, 28, 18));
      if (rec.nome) { X.font = "bold 12px system-ui"; X.textAlign = "center"; X.fillStyle = "#e4fff0"; X.fillText(rec.nome, q[0], q[1] - 34); }
    }
    for (const [k, rec] of sostegniLive) {
      if (at - rec.at >= 4500) { sostegniLive.delete(k); continue; }
      const latoD = ["d", "dif", "difesa", "difensore", "defender", rec.d, G.state.owner[rec.d]].includes(rec.lato);
      const t = latoD ? rec.d : rec.a, coord = terraLive(t), opposto = terraLive(latoD ? rec.a : rec.d);
      const col = latoD ? "#70dcff" : "#ffae78";
      contorno([t], col, true);
      arco(coord, d3.geoInterpolate(coord, opposto)(0.43), col);
    }
    for (const rec of deviazioniLive.values()) {
      if (at - rec.at > 15000) continue;
      cerchio(P(terraLive(rec.meta)), 12, "#ffdb75");
    }
    for (const [id, rec] of lanciLive) {
      const esito = esitiLive.get(id);
      if (esito || at < rec.parte || at > rec.arriva) continue;
      const p = Math.min(1, (at - rec.parte) / (rec.arriva - rec.parte));
      if (rec.aereo) {
        animato = disegnaAereo(P, rec, p) || animato;
        continue;
      }
      const q = P(rec.gi(p));
      const col = rec.tipo === "nucleare" ? "#ffd073" : "#ff9470";
      // Andrea 23/11 ("il lancio non dev'essere una freccia ma un missile"): scia di fumo che sfuma, razzo con ogiva,
      // alette e fiamma di coda; la testata è più grande, con fasce gialle e nere
      for (let i = 14; i >= 1; i--) {
        const s = P(rec.gi(Math.max(0, p - i * 0.012)));
        if (!s) continue;
        X.globalAlpha = 0.5 * (1 - i / 15);
        X.fillStyle = i < 3 ? "#ffd9a8" : "#d9dde4";
        X.beginPath(); X.arc(s[0], s[1], 1.2 + i * 0.35, 0, Math.PI * 2); X.fill();
      }
      X.globalAlpha = 1;
      if (!q) continue;
      const prima = P(rec.gi(Math.max(0, p - 0.015)));
      const nuke = rec.tipo === "nucleare", L0 = nuke ? 15 : 11, r0 = nuke ? 3.4 : 2.5;
      X.save(); X.translate(q[0], q[1]);
      if (prima && p > 0) X.rotate(Math.atan2(q[1] - prima[1], q[0] - prima[0]));
      const fl = 3 + Math.random() * 3; // fiamma che tremola
      X.fillStyle = "#ffb347"; X.beginPath(); X.moveTo(-L0, 0); X.lineTo(-L0 - fl, -r0 * 0.8); X.lineTo(-L0 - fl * 1.6, 0); X.lineTo(-L0 - fl, r0 * 0.8); X.closePath(); X.fill();
      X.fillStyle = "#3a3f4a"; X.beginPath(); X.moveTo(-L0 + 2, -r0); X.lineTo(-L0 - 1, -r0 * 2.4); X.lineTo(-L0 + 4, -r0); X.moveTo(-L0 + 2, r0); X.lineTo(-L0 - 1, r0 * 2.4); X.lineTo(-L0 + 4, r0); X.fill();
      X.fillStyle = nuke ? "#f4f1e6" : "#e8ebf0"; X.fillRect(-L0, -r0, L0 * 1.5, r0 * 2);
      if (nuke) { X.fillStyle = "#1c1c1c"; X.fillRect(-L0 + 3, -r0, 2, r0 * 2); X.fillStyle = "#f0c419"; X.fillRect(-L0 + 6, -r0, 2, r0 * 2); }
      X.fillStyle = nuke ? "#f0c419" : "#d8423a"; X.beginPath(); X.moveTo(L0 * 0.5, -r0); X.lineTo(L0 * 0.5 + r0 * 2.6, 0); X.lineTo(L0 * 0.5, r0); X.closePath(); X.fill();
      X.restore();
      const secondi = Math.max(0, Math.ceil((rec.arriva - at) / 1000));
      const label = Math.floor(secondi / 60) + ":" + String(secondi % 60).padStart(2, "0");
      X.font = "600 12px system-ui"; X.textAlign = "center"; X.lineWidth = 3; X.strokeStyle = "#101525"; X.strokeText(label, q[0], q[1] - 10);
      X.fillStyle = col; X.fillText(label, q[0], q[1] - 10);
    }
    for (const rec of esitiLive.values()) {
      if (rec.volo?.aereo && rec.esito === "intercettato" && at - rec.at < 3300) {
        disegnaAbbattimento(P, rec, at);
        animato = true;
        continue;
      }
      const f = (at - rec.at) / 2200;
      if (!rec.ll || f >= 1) continue;
      X.globalAlpha = 1 - f;
      cerchio(P(rec.ll), 6 + 23 * f, rec.esito === "intercettato" ? "#94ecff" : "#ffaf78");
    }
    X.restore();
    return animato && !reduce;
  }

  setInterval(() => {
    const at = Date.now();
    for (const [id, rec] of lanciLive) if (at > rec.arriva + 3600000) lanciLive.delete(id);
    for (const [id, esito] of esitiLive) if (at - esito.at > 3600000) esitiLive.delete(id);
    for (const [id, rec] of deviazioniLive) if (at - rec.at > 3600000) deviazioniLive.delete(id);
    for (const [id, rec] of unioniLive) if (at - rec.at > 3600000) unioniLive.delete(id);
    if (document.hidden || !on) return;
    const vivo = [...lanciLive].some(([id, v]) => !esitiLive.has(id) && at >= v.parte && at <= v.arriva + 300) ||
      [...esitiLive.values()].some((v) => at - v.at < 2500) ||
      [...unioniLive.values()].some((v) => at - v.at < 8300) ||
      [...deviazioniLive.values()].some((v) => at - v.at < 15300) || sostegniLive.size;
    if (vivo) render();
  }, reduce ? 250 : 80);

  // territori come geometrie, uniti per impero quando cambia la partita
  function geo() {
    const topo = window.GEO_DATA.topology;
    if (topo === topoFeats) return;
    topoFeats = topo;
    feats = {};
    limitiTerritori = null;
    ordine = null;
    for (const f of topojson.feature(topo, topo.objects.countries).features) feats[f.id] = f;
  }
  const statoKey = () => { const st = G.state; return st.round + "|" + st.total + "|" + (st.fight || 0) + "|" + Object.keys(st.owner).length + "|" + Object.values(st.owner).join(","); };
  function imperi() {
    const key = statoKey();
    if (emp.key === key) return emp.list;
    const st = G.state, topo = window.GEO_DATA.topology, per = {};
    for (const g of topo.objects.countries.geometries) { const o = st.owner[g.id]; if (o != null) (per[o] = per[o] || []).push(g); }
    const list = [];
    // un impero con pezzi lontani (Regno Unito con le isole dall'altra parte del mondo, conquiste sparse) non ha una
    // bandiera sola stirata su tutto il riquadro (Andrea 17/11: "Regno Unito e Francia rosse"): i territori si raggruppano
    // in blocchi vicini (confinanti o a meno di ~900 km) e ogni blocco ha la sua bandiera intera
    const CEN = window.GD_CENTRI || {}, rad = Math.PI / 180;
    for (const o in per) {
      const gs = per[o], n = gs.length, pad = gs.map((_, i) => i);
      const trova = (i) => (pad[i] === i ? i : (pad[i] = trova(pad[i])));
      const idx = new Map(gs.map((g, i) => [g.id, i]));
      for (let i = 0; i < n; i++) {
        const madre = idx.get(M.idVisibile(gs[i].id));
        if (madre != null) pad[trova(i)] = trova(madre);
        for (const d of G.adj[gs[i].id] || []) { const j = idx.get(d); if (j != null) pad[trova(i)] = trova(j); }
        const ci = CEN[gs[i].id];
        if (ci) for (let j = i + 1; j < n; j++) { const cj = CEN[gs[j].id]; if (cj && d3.geoDistance(ci, cj) < 8 * rad) pad[trova(i)] = trova(j); }
      }
      const blocchi = {};
      for (let i = 0; i < n; i++) (blocchi[trova(i)] = blocchi[trova(i)] || []).push(gs[i]);
      for (const k in blocchi) {
        const b = blocchi[k], g = b.length === 1 ? topojson.feature(topo, b[0]) : topojson.merge(topo, b);
        list.push({ o, geo: g, n: b.length, bb: d3.geoBounds(g) }); // bb: riquadro in gradi (gestisce l'antimeridiano)
      }
    }
    emp = { key, list };
    return list;
  }
  // forma di un blocco con meno punti, solo per i contorni colorati (annuncio e battaglia): un punto ogni ~0,1° (~10 km)
  // lungo ogni anello, calcolata una volta per blocco (emp si rifà quando cambia la mappa)
  const TOLL_CONTORNO = 0.1;
  const cacheFronte = { cv: null, chiave: "" };
  function semplice(e) {
    if (e.semp) return e.semp;
    const anello = (r) => {
      const out = [r[0]];
      for (let i = 1; i < r.length - 1; i++) {
        const q = out[out.length - 1], c = r[i];
        if (Math.abs(c[0] - q[0]) >= TOLL_CONTORNO || Math.abs(c[1] - q[1]) >= TOLL_CONTORNO) out.push(c);
      }
      out.push(r[r.length - 1]);
      return out.length >= 4 ? out : r;
    };
    const g = e.geo.geometry || e.geo, poli = (P) => P.map(anello);
    const geom = g.type === "Polygon" ? { type: "Polygon", coordinates: poli(g.coordinates) }
      : g.type === "MultiPolygon" ? { type: "MultiPolygon", coordinates: g.coordinates.map(poli) } : g;
    return (e.semp = { type: "Feature", properties: {}, geometry: geom });
  }
  // altezza dei continenti sopra l'oceano (frazione del raggio): la terra si vede sulla sfera 1 + ELEV, quindi bordi,
  // simboli, tratte e clic usano quella scala (combaciano con la terra; navi e porti stanno "sul ciglio", non si nota)
  const ELEV = 0.014;
  // da vicino il rilievo resta di pochi pixel (Andrea 18/11: "problema nelle ombre, non si capiscono le isole": con
  // l'altezza fissa, a zoom alto l'ombra si staccava di decine di pixel e sotto le isole piccole sembrava un'altra isola)
  const elev = () => Math.min(ELEV, 7 / Math.max(1, R0 * zoom));
  const alza = () => (gl && !M.territoriGlobo ? 1 + elev() : 1);
  function proiezione() {
    return d3.geoOrthographic().translate([CX, CY]).scale(R0 * zoom * alza()).rotate(rot).clipAngle(90).precision(0.6);
  }
  // [lon, lat] → schermo, null se dall'altra parte del globo
  function punto(proj, ll) {
    if (!ll) return null;
    const c = proj.invert([CX, CY]);
    if (c && d3.geoDistance(ll, c) > Math.PI / 2 - 0.02) return null;
    return proj(ll);
  }
  const wrap180 = (x) => ((((x + 180) % 360) + 360) % 360) - 180;

  // ---------- cartina fisica (Andrea 22/11: "al posto delle bandiere la cartina fisica") ----------
  // Blue Marble della NASA (pubblico dominio, equirettangolare 4096x2048): sulle terre al posto delle bandiere, con i
  // confini degli imperi sopra; sul mare (fondali) nello shader al posto del blu uniforme. Pulsante sotto lo zoom per
  // tornare alle bandiere; la scelta resta nel browser.
  const VISTA = "alea.globo.vista";
  let fisica = true, terraOk = false, fondoOk = false;
  try { fisica = localStorage.getItem(VISTA) !== "bandiere"; } catch (e) { /* niente */ }
  const terra = new Image();
  terra.onload = () => { terraOk = true; texKey = ""; det = null; render(); };
  terra.src = "img/terra-r.jpg"; // Blue Marble con il rilievo di Natural Earth (build/rilievo-tasselli.py)
  // stessa immagine nella texture del mare (unità 2), una volta sola
  function caricaFondo() {
    if (!gl || !terraOk || fondoOk) return;
    let src = terra;
    if (terra.naturalWidth > TW) { src = document.createElement("canvas"); src.width = TW; src.height = TH; src.getContext("2d").drawImage(terra, 0, 0, TW, TH); }
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, texFis);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.generateMipmap(gl.TEXTURE_2D);
    fondoOk = true;
  }
  function cambiaVista(v) {
    fisica = !!v;
    try { localStorage.setItem(VISTA, fisica ? "fisica" : "bandiere"); } catch (e) { /* niente */ }
    texKey = ""; det = null;
    const b = document.getElementById("bVista");
    if (b) titoloVista(b);
    render();
  }
  function titoloVista(b) {
    let en = false;
    try { en = (localStorage.getItem("alea.lang") || (/^it/i.test(navigator.language || "") ? "it" : "en")) === "en"; } catch (e) { /* niente */ }
    const t = M.mappaAlternativa
      ? on ? (en ? "Show flat map" : "Mostra mappa piatta") : (en ? "Show globe" : "Mostra il globo")
      : fisica ? (en ? "Show flags" : "Mostra le bandiere") : (en ? "Show physical map" : "Mostra la cartina fisica");
    b.title = t; b.setAttribute("aria-label", t); b.setAttribute("aria-pressed", String(M.mappaAlternativa ? !on : !fisica));
  }

  // ---------- rilievo ad alta risoluzione (build/rilievo-tasselli.py) ----------
  // Tasselli equirettangolari 675x675 in img/rilievo/<L>/<x>-<y>.jpg: livello 3 = 15 px/grado, 4 = 30, 5 = 60.
  // Colori della Blue Marble, rilievo e fiumi di Natural Earth. Si caricano solo quelli della zona inquadrata da vicino.
  const TAS = new Map(), PXG = { 3: 15, 4: 30, 5: 60 };
  let tasTimer = 0, forzaDet = false;
  function tassello(L, x, y) {
    const k = L + "/" + x + "-" + y;
    let t = TAS.get(k);
    if (!t) {
      t = { img: new Image(), ok: false };
      t.img.onload = () => { t.ok = true; clearTimeout(tasTimer); tasTimer = setTimeout(() => { forzaDet = true; forseDettaglio(); }, 250); }; // il dettaglio vecchio resta finché il nuovo è pronto
      t.img.src = "img/rilievo/" + k + ".jpg";
      TAS.set(k, t);
      if (TAS.size > 160) TAS.delete(TAS.keys().next().value);
    }
    return t;
  }
  function tasselli(C, W, H, f) {
    const L = f.k <= 18 ? 3 : f.k <= 36 ? 4 : 5, nx = 2 ** L, ny = 2 ** (L - 1), tw = 360 / nx, th = 180 / ny;
    const bot = f.t - H / f.k, i0 = Math.floor((f.c - f.hw + 180) / tw), i1 = Math.floor((f.c + f.hw + 180) / tw);
    const j0 = Math.max(0, Math.floor((90 - f.t) / th)), j1 = Math.min(ny - 1, Math.floor((90 - bot) / th));
    let manca = false;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const t = tassello(L, ((i % nx) + nx) % nx, j);
      if (!t.ok) { manca = true; continue; }
      const x = (-180 + i * tw - f.c + f.hw) * f.k, y = (f.t - (90 - j * th)) * f.k;
      C.drawImage(t.img, x, y, tw * f.k + 0.6, th * f.k + 0.6);
    }
    return manca;
  }

  // ---------- planisfero con le bandiere (texture) ----------
  // Una "finestra" equirettangolare: centro in longitudine c, mezza larghezza hw, latitudine in alto t, k pixel per grado.
  // Il planisfero intero è la finestra { c: 0, hw: 180, t: 90 }.
  const lodBig = new Map(); // bandiere a 1024 px per i planisferi (quelle a 256 le tiene la mappa)
  function flagImg(fe, px) {
    if (px <= 300 && fe.lods[256]) return fe.lods[256];
    if (px > 1100) return fe.img; // vettoriale: nitida a qualunque misura (solo nel dettaglio)
    let c = lodBig.get(fe);
    if (!c) {
      c = document.createElement("canvas"); c.width = 1024; c.height = Math.max(1, Math.round(1024 / fe.ar));
      const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(fe.img, 0, 0, c.width, c.height);
      lodBig.set(fe, c);
      if (lodBig.size > 60) lodBig.delete(lodBig.keys().next().value);
    }
    return c;
  }
  function dipingi(C, W, H, f, list, spessore) {
    const proj = d3.geoEquirectangular().rotate([-f.c, 0]).scale((f.k * 180) / Math.PI).translate([f.hw * f.k, f.t * f.k]).precision(0.25);
    const path = d3.geoPath(proj, C);
    const latB = f.t - H / f.k;
    let manca = false;
    C.setTransform(1, 0, 0, 1, 0, 0);
    C.clearRect(0, 0, W, H);
    C.lineJoin = "round";
    // imperi fuori dalla finestra: saltati (in longitudine si prova anche un giro prima e dopo)
    const fuori = (e) => {
      const b = e.bb;
      if (b[1][1] < latB || b[0][1] > f.t) return true;
      if (f.hw >= 180) return false;
      const s = b[1][0] >= b[0][0] ? b[1][0] - b[0][0] : b[1][0] + 360 - b[0][0], a = wrap180(b[0][0] - f.c);
      return ![0, -360, 360].some((o) => a + o <= f.hw && a + o + s >= -f.hw);
    };
    const vis = list.filter((e) => !fuori(e));
    const fis = fisica && terraOk;
    if (fis) {
      // cartina fisica ritagliata sulle terre (tutti gli imperi insieme, un solo disegno; ripetuta oltre l'antimeridiano)
      C.beginPath(); for (const e of vis) path(e.geo);
      C.save(); C.clip();
      const x0 = (-180 - f.c + f.hw) * f.k, y = (f.t - 90) * f.k, iw = 360 * f.k, ih = 180 * f.k;
      for (const dx of [0, -iw, iw]) { const x = x0 + dx; if (x < W && x + iw > 0) C.drawImage(terra, x, y, iw, ih); }
      if (f.k > (TW / 360) * 1.15) manca = tasselli(C, W, H, f) || manca; // da vicino: rilievo ad alta risoluzione
      C.restore();
    }
    for (const e of fis ? [] : vis) {
      const fe = M.flagEntry(G.flagSrc(e.o));
      C.beginPath(); path(e.geo);
      if (!fe.ready) { manca = true; C.fillStyle = fe.dom || fe.avg || "#6a8a5a"; C.fill(); continue; }
      // bandiera stesa sul riquadro dell'impero in gradi: identica nel planisfero e nel dettaglio
      const b = e.bb, span = b[1][0] >= b[0][0] ? b[1][0] - b[0][0] : b[1][0] + 360 - b[0][0];
      const bw = Math.max(1, span * f.k), bh = Math.max(1, (b[1][1] - b[0][1]) * f.k), y = (f.t - b[1][1]) * f.k;
      const x0 = (wrap180(b[0][0] - f.c) + f.hw) * f.k, img = flagImg(fe, Math.max(bw, bh * fe.ar));
      C.save(); C.clip();
      for (const dx of [0, -360 * f.k, 360 * f.k]) { const x = x0 + dx; if (x < W && x + bw > 0) C.drawImage(img, x, y, bw, bh); }
      C.restore();
    }
    // confini sopra tutte le bandiere (un impero dipinto dopo non copre il bordo del vicino)
    // isole minuscole (Andrea 18/11: "non si capiscono le isole"): bordo sottile e chiaro, se no il nero copre la bandiera
    const piccolo = (e) => { const b = e.bb, w = b[1][0] >= b[0][0] ? b[1][0] - b[0][0] : b[1][0] + 360 - b[0][0]; return Math.max(w, b[1][1] - b[0][1]) * f.k < 14 * spessore; };
    for (const e of vis) {
      const pk = piccolo(e);
      if (fis) { C.strokeStyle = pk ? "rgba(255,255,255,0.35)" : "rgba(255,255,255,0.6)"; C.lineWidth = pk ? spessore * 0.35 : spessore * 0.8; }
      else { C.strokeStyle = pk ? "rgba(10,20,30,0.4)" : "rgba(10,20,30,0.75)"; C.lineWidth = pk ? spessore * 0.35 : spessore; }
      C.beginPath(); path(e.geo); C.stroke();
    }
    return manca;
  }

  // ---------- WebGL: la sfera ----------
  let gl = null, glc = null, prog = null, U = {}, texBase = null, texDet = null, texFis = null, derivate = false;
  let coloriGlobo = null, versioneColori = -1, dprGL = 1;
  let TW = 4096, TH = 2048, texCv = null, texKey = "", texManca = false, texTimer = 0;
  let det = null, detCv = null, detTimer = 0; // det: { f, key, kScreen } finestra dipinta a piena risoluzione
  const VS = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
  // Rilievo (Andrea 17/11, come jordglobe): i continenti stanno su una sfera un po' più grande (1 + H) dell'oceano.
  // Per ogni pixel: tetto della terra sulla sfera esterna; se lì c'è mare, il raggio scende fino all'oceano e se attraversa
  // terra (5 campioni) disegna la parete laterale, più scura; sull'oceano l'ombra della terra verso il basso a destra.
  const FS = (der) => `${der ? "#extension GL_OES_standard_derivatives : enable\n" : ""}precision highp float;
uniform vec2 res;uniform vec2 cen;uniform float R;uniform vec2 rot;uniform sampler2D tb;uniform sampler2D td;uniform vec4 db;uniform float don;uniform float H;uniform sampler2D tf;uniform float fis;
const float PI=3.14159265359;
float cP,sP;bool sw;
float wpi(float a){return a-2.*PI*floor((a+PI)/(2.*PI));}
vec2 ll(vec3 v){return vec2(wpi(atan(v.x,v.z*cP+v.y*sP)-rot.x),asin(clamp(v.y*cP-v.z*sP,-1.,1.)));}
vec4 camp(vec3 v){
  vec2 q=ll(v);float u=(q.x+PI)/(2.*PI);if(sw)u=fract(u+.5)-.5;
  vec4 t=texture2D(tb,vec2(u,(PI/2.-q.y)/PI));
  float du=(wpi(q.x-db.x)+db.y)/(2.*db.y),dv=(db.z-q.y)/db.w;
  vec4 d=texture2D(td,vec2(clamp(du,0.,1.),clamp(dv,0.,1.)));
  float in1=don*step(0.,du)*step(du,1.)*step(0.,dv)*step(dv,1.);
  return mix(t,d,in1);
}
void main(){
  vec2 s=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y);
  float x=(s.x-cen.x)/R,y=-(s.y-cen.y)/R,r2=x*x+y*y,Ro=1.+H;
  if(r2>Ro*Ro){discard;}
  cP=cos(rot.y);sP=sin(rot.y);sw=false;
  float zo=sqrt(Ro*Ro-r2);vec3 vo=vec3(x,y,zo)/Ro;
  vec2 qt=ll(vo);float ut=(qt.x+PI)/(2.*PI);
  ${der ? "float u2=fract(ut+.5)-.5;sw=fwidth(ut)>fwidth(u2)+.0001;" : ""}
  vec4 top=camp(vo);
  float dentro=step(r2,1.),zi=sqrt(max(0.,1.-r2));
  vec4 muro=vec4(0.);float colpo=0.;
  for(int i=1;i<=8;i++){float z=mix(zo,zi*dentro,float(i)/8.);vec4 c=camp(normalize(vec3(x,y,z)));float l=step(.5,c.a)*(1.-colpo);muro+=c*l;colpo=max(colpo,step(.5,c.a));}
  vec3 vi=vec3(x,y,zi);vec2 qi=ll(vi);
  float d=length(vec2(x,y)-vec2(-.35,.35)),k=clamp((d-.1)/.9,0.,1.);
  vec3 sea=mix(vec3(.184,.561,.878),vec3(.043,.247,.541),k);
  if(fis>.5){float uf=(qi.x+PI)/(2.*PI);if(sw)uf=fract(uf+.5)-.5;sea=texture2D(tf,vec2(uf,(PI/2.-qi.y)/PI)).rgb*mix(1.15,.8,k);}
  float xs=x-H*.9,ys=y+H*.9;vec4 om=camp(normalize(vec3(xs,ys,sqrt(max(0.,Ro*Ro-xs*xs-ys*ys)))));
  sea*=1.-.3*step(.5,om.a);
  ${der ? "vec2 g=vec2((qi.x+PI)/(2.*PI)*36.,qi.y*18./PI);if(sw)g.x=(fract((qi.x+PI)/(2.*PI)+.5)-.5)*36.;vec2 gg=abs(fract(g-.5)-.5)/fwidth(g);float gr=1.-min(min(gg.x,gg.y),1.);sea=mix(sea,vec3(1.),.06*gr);" : ""}
  float aO=clamp((1.-sqrt(r2))*R,0.,1.)*dentro;
  vec4 c=vec4(sea*aO,aO);
  vec3 mc=muro.rgb/max(muro.a,.001)*.52;
  c=vec4(mc,1.)*colpo+c*(1.-colpo);
  float aT=clamp((Ro-sqrt(r2))*R,0.,1.);
  vec4 tc=top*aT;
  c=tc+c*(1.-tc.a);
  float d2=length(vec2(x,y)-vec2(-.4,.4)),q=clamp((d2-.2)/.82,0.,1.);
  vec3 cc=c.rgb;
  if(q<.65)cc=mix(cc,vec3(c.a),.10*(1.-q/.65));else cc=mix(cc,vec3(0.,0.,.118)*c.a,.45*(q-.65)/.35);
  gl_FragColor=vec4(cc,c.a);
}`;
  // Imperium Mundi usa la cartina fisica e i colori dei territori in due texture.
  const FS_POTENZA = `precision highp float;
uniform vec2 res,cen,rot;uniform float R,fis,don;
uniform vec4 db;
uniform sampler2D tf,tb,td;
const float PI=3.14159265359;
void main(){
  vec2 p=(vec2(gl_FragCoord.x,res.y-gl_FragCoord.y)-cen)/R;
  p.y=-p.y;
  float r2=dot(p,p);
  if(r2>1.)discard;
  float z=sqrt(1.-r2), cp=cos(rot.y), sp=sin(rot.y);
  float lng=atan(p.x,z*cp+p.y*sp)-rot.x;
  float lat=asin(clamp(p.y*cp-z*sp,-1.,1.));
  vec2 uv=vec2(fract(lng/(2.*PI)+.5),.5-lat/PI);
  vec3 terra=fis>.5?texture2D(tf,uv).rgb:vec3(.055,.15,.28);
  if(don>.5){
    float dl=lng-db.x;
    dl-=2.*PI*floor((dl+PI)/(2.*PI));
    vec2 dettaglio=vec2((dl+db.y)/(2.*db.y),(db.z-lat)/db.w);
    if(all(greaterThanEqual(dettaglio,vec2(0.)))&&all(lessThanEqual(dettaglio,vec2(1.)))){
      vec4 rilievo=texture2D(td,dettaglio);
      terra=rilievo.rgb+terra*(1.-rilievo.a);
    }
  }
  vec4 colore=texture2D(tb,uv);
  vec3 rgb=colore.rgb+terra*(1.-colore.a);
  float luce=clamp(1.12-.34*length(p-vec2(-.35,.35)),.64,1.08);
  float a=clamp((1.-sqrt(r2))*R,0.,1.);
  gl_FragColor=vec4(rgb*luce*a,a);
}`;
  function avviaGL() {
    glc = document.createElement("canvas");
    glc.style.cssText = "position:fixed;inset:0;width:100%;height:100%;display:none;pointer-events:none";
    try { gl = glc.getContext("webgl", { premultipliedAlpha: true, alpha: true, antialias: false, preserveDrawingBuffer: false }); } catch (e) { gl = null; }
    if (!gl) return false;
    derivate = !!gl.getExtension("OES_standard_derivatives");
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return gl.getShaderParameter(o, gl.COMPILE_STATUS) ? o : null; };
    const vs = sh(gl.VERTEX_SHADER, VS);
    const potenza = !!M.territoriGlobo;
    let fs = sh(gl.FRAGMENT_SHADER, potenza ? FS_POTENZA : FS(derivate));
    if (!fs && !potenza && derivate) { derivate = false; fs = sh(gl.FRAGMENT_SHADER, FS(false)); }
    if (!vs || !fs) { gl = null; return false; }
    prog = gl.createProgram(); gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { gl = null; return false; }
    gl.useProgram(prog);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    for (const n of ["res", "cen", "R", "rot", "tb", "td", "db", "don", "H", "tf", "fis"]) U[n] = gl.getUniformLocation(prog, n);
    const max = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096;
    TW = Math.min(4096, max); TH = TW / 2;
    const nuova = (unit, mip) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, mip ? gl.REPEAT : gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); return t; };
    texBase = nuova(0, true); texDet = nuova(1, false); texFis = nuova(2, true);
    gl.uniform1i(U.tb, 0); gl.uniform1i(U.td, 1); gl.uniform1i(U.tf, 2);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    const ext = gl.getExtension("EXT_texture_filter_anisotropic");
    if (ext) for (const u of [0, 2]) { gl.activeTexture(gl.TEXTURE0 + u); gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); }
    glc.addEventListener("webglcontextlost", (e) => { e.preventDefault(); gl = null; glc.style.display = "none"; texKey = ""; render(); });
    if (!potenza) {
      texCv = document.createElement("canvas"); texCv.width = TW; texCv.height = TH;
    }
    return true;
  }
  // planisfero: rifatto quando cambia la partita o arriva una bandiera che mancava (al massimo ogni 400 ms)
  function aggiornaTex() {
    const key = statoKey();
    if (key === texKey) {
      // stessa partita: se mancava qualche bandiera si ridipinge più tardi, una volta sola (mai a ogni fotogramma)
      if (texManca && !texTimer) texTimer = setTimeout(() => { texTimer = 0; if (gl && on) { dipingiTex(statoKey()); render(); } }, 800);
      return;
    }
    dipingiTex(key);
  }
  function dipingiTex(key) {
    const t0 = performance.now();
    texManca = dipingi(texCv.getContext("2d"), TW, TH, { c: 0, hw: 180, t: 90, k: TW / 360 }, imperi(), Math.max(1.2, TW / 3000));
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texBase);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, texCv);
    gl.generateMipmap(gl.TEXTURE_2D);
    if (key !== texKey) det = null; // il dettaglio della partita di prima non vale più
    texKey = key;
    if (window.GD_GLOBO) window.GD_GLOBO.msTex = Math.round(performance.now() - t0);
  }
  // dettaglio: la zona inquadrata a piena risoluzione, quando il globo è fermo e vicino
  function finestraVista() {
    const proj = proiezione(), c = proj.invert([CX, CY]), R = R0 * zoom;
    const x0 = Math.max(0, CX - R), x1 = Math.min(w, CX + R), y0 = Math.max(0, CY - R), y1 = Math.min(h, CY + R);
    let a = 0, la = 90, lb = -90, n = 0;
    for (let i = 0; i <= 14; i++) for (let j = 0; j <= 14; j++) {
      const p = [x0 + ((x1 - x0) * i) / 14, y0 + ((y1 - y0) * j) / 14];
      if (Math.hypot(p[0] - CX, p[1] - CY) > R * 0.999) continue;
      const ll = proj.invert(p); if (!ll) continue;
      n++; a = Math.max(a, Math.abs(wrap180(ll[0] - c[0]))); la = Math.min(la, ll[1]); lb = Math.max(lb, ll[1]);
    }
    if (!n) return null;
    const m = 0.12;
    const hw = Math.min(180, a * (1 + m) + 1), t = Math.min(90, lb + (lb - la) * m + 0.5), bot = Math.max(-90, la - (lb - la) * m - 0.5);
    const kScreen = (R * dpr * Math.PI) / 180; // pixel di schermo per grado al centro
    const DM = gl ? Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE) || 2048) : 2048; // dettaglio più grande: più nitido da vicino
    const k = Math.min(kScreen * 1.1, DM / (2 * hw), DM / (t - bot));
    return { c: c[0], hw, t, bot, k, kScreen };
  }
  function coperta(f) {
    if (!det || det.key !== texKey) return false;
    const d = det.f;
    return Math.abs(wrap180(f.c - d.c)) + f.hw <= d.hw + 0.01 && f.t <= d.t + 0.01 && f.bot >= d.t - d.H / d.k - 0.01 && d.k >= Math.min(f.kScreen * 0.75, 2048 / (2 * d.hw));
  }
  // un solo controllo in attesa alla volta: i ridisegni continui (mezzi, bandiere, satelliti) non lo rimandano all'infinito
  function forseDettaglio() {
    if (detTimer || !gl || zoom < 1.8) return;
    detTimer = setTimeout(() => {
      detTimer = 0;
      if (!on || !gl || anim || dragging || performance.now() - lastTouch < 250) return forseDettaglio();
      const f = finestraVista();
      if (!f || f.k < (TW / 360) * 1.3 || (!forzaDet && coperta(f))) return;
      forzaDet = false;
      const W = Math.max(2, Math.ceil(2 * f.hw * f.k)), H = Math.max(2, Math.ceil((f.t - f.bot) * f.k));
      if (!detCv) detCv = document.createElement("canvas");
      detCv.width = W; detCv.height = H;
      const ctx = detCv.getContext("2d");
      if (M.territoriGlobo) tasselli(ctx, W, H, f);
      else dipingi(ctx, W, H, f, imperi(), Math.max(1, dpr * 0.9));
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texDet);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, detCv);
      det = { f: { ...f, H }, key: texKey };
      render();
    }, 260);
  }
  function disegnaGL() {
    if (M.territoriGlobo) aggiornaColoriGlobo();
    else aggiornaTex();
    const R = R0 * zoom * dprGL;
    gl.viewport(0, 0, glc.width, glc.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(U.res, glc.width, glc.height);
    gl.uniform2f(U.cen, CX * dprGL, CY * dprGL);
    gl.uniform1f(U.R, R);
    gl.uniform1f(U.H, elev());
    caricaFondo();
    gl.uniform1f(U.fis, fisica && fondoOk ? 1 : 0);
    gl.uniform2f(U.rot, (rot[0] * Math.PI) / 180, (rot[1] * Math.PI) / 180);
    const dOn = det && det.key === texKey;
    gl.uniform1f(U.don, dOn ? 1 : 0);
    if (dOn) { const d = det.f, r = Math.PI / 180; gl.uniform4f(U.db, d.c * r, d.hw * r, d.t * r, (d.H / d.k) * r); }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function aggiornaColoriGlobo() {
    const { versione, disegna } = M.territoriGlobo;
    if (versione === versioneColori && coloriGlobo?.topo === topoFeats) return;
    const accorpate = M.formeAccorpate();
    if (coloriGlobo?.topo !== topoFeats || coloriGlobo.accorpate !== accorpate) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.min(TW, 2048); canvas.height = canvas.width / 2;
      const ctx = canvas.getContext("2d");
      const proietta = d3.geoEquirectangular().scale(canvas.width / (2 * Math.PI))
        .translate([canvas.width / 2, canvas.height / 2]).precision(0.5);
      const path = d3.geoPath(proietta);
      const forme = new Map(Object.values(feats).filter((f) => M.idVisibile(f.id) === f.id)
        .map((f) => [f.id, new Path2D(path(accorpate.get(f.id) || f))]));
      coloriGlobo = { topo: topoFeats, accorpate, canvas, ctx, forme };
    }
    const { canvas, ctx, forme } = coloriGlobo;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    disegna(ctx, forme);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texBase);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.generateMipmap(gl.TEXTURE_2D);
    versioneColori = versione;
  }

  // ---------- tele 2D: sfondo (stelle, alone) e sopra (fronte, impero scelto, simboli) ----------
  let bg = null, BX = null, bgR = -1;
  function resize() {
    dpr = Math.min(M.territoriGlobo && !gl ? 1.25 : 2, window.devicePixelRatio || 1);
    dprGL = M.territoriGlobo ? Math.min(dpr, 1.25) : dpr;
    w = innerWidth; h = innerHeight; CY = cyObiettivo(); CX = cxObiettivo();
    for (const c of [cv, glc, bg]) if (c) {
      const scala = c === glc ? dprGL : dpr;
      c.width = Math.round(w * scala); c.height = Math.round(h * scala);
    }
    R0 = Math.min(w, h) * 0.38;
    stars = null; bgR = -1; det = null;
    render();
  }
  // Spazio realistico (Andrea 22/11: "un blu profondo per simulare lo spazio e le stelle realistiche"): fondo quasi nero
  // con un velo di blu profondo, Via Lattea come fascia diagonale tenue (nubi di gas e migliaia di stelline), stelle di
  // tre grandezze con i colori veri (bianco-azzurre, bianche, gialline, arancio), le più luminose con un piccolo alone e
  // le punte di diffrazione. Tutto disegnato una volta su una tela a parte.
  function cielo() {
    const c = document.createElement("canvas"); c.width = cv.width; c.height = cv.height;
    const x = c.getContext("2d"), W = c.width, H = c.height, area = (w * h) / 1e6;
    let s = 7;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const g = x.createRadialGradient(W * 0.5, H * 0.55, 0, W * 0.5, H * 0.55, Math.max(W, H) * 0.8);
    g.addColorStop(0, "#0b1433"); g.addColorStop(0.55, "#050a1c"); g.addColorStop(1, "#020409");
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    // Via Lattea: fascia diagonale con nubi tenui
    const ang = -0.42, cxm = W * 0.5, cym = H * 0.45, lung = Math.hypot(W, H), larg = Math.min(W, H) * 0.22;
    x.save(); x.translate(cxm, cym); x.rotate(ang);
    for (let i = 0; i < 90; i++) {
      const px = (rnd() - 0.5) * lung, py = (rnd() + rnd() + rnd() - 1.5) * larg * 0.6, r = larg * (0.25 + rnd() * 0.5);
      const ng = x.createRadialGradient(px, py, 0, px, py, r), tinta = rnd() < 0.7 ? "120,140,200" : rnd() < 0.5 ? "200,170,210" : "150,190,220";
      ng.addColorStop(0, `rgba(${tinta},${(0.025 + rnd() * 0.03).toFixed(3)})`); ng.addColorStop(1, `rgba(${tinta},0)`);
      x.fillStyle = ng; x.fillRect(px - r, py - r, r * 2, r * 2);
    }
    // polvere scura che spezza la fascia
    for (let i = 0; i < 25; i++) { const px = (rnd() - 0.5) * lung, py = (rnd() - 0.5) * larg * 0.3, r = larg * (0.1 + rnd() * 0.2); const dg = x.createRadialGradient(px, py, 0, px, py, r); dg.addColorStop(0, "rgba(2,4,10,0.35)"); dg.addColorStop(1, "rgba(2,4,10,0)"); x.fillStyle = dg; x.fillRect(px - r, py - r, r * 2, r * 2); }
    // stelline fitte nella fascia
    for (let i = 0; i < 2600 * area; i++) { const px = (rnd() - 0.5) * lung, py = (rnd() + rnd() + rnd() + rnd() - 2) * larg * 0.45; x.fillStyle = `rgba(225,232,255,${(0.15 + rnd() * 0.35).toFixed(2)})`; x.fillRect(px, py, dpr * 0.8, dpr * 0.8); }
    x.restore();
    // stelle: tante deboli, alcune medie, poche luminose; colore secondo la temperatura
    const COL = [[170, 195, 255], [205, 220, 255], [255, 255, 255], [255, 244, 225], [255, 222, 180], [255, 196, 150]];
    const tinta = () => COL[Math.min(COL.length - 1, Math.floor(Math.pow(rnd(), 1.6) * COL.length + (rnd() < 0.5 ? 0 : 1)))];
    for (let i = 0; i < 900 * area; i++) { const c0 = tinta(); x.fillStyle = `rgba(${c0[0]},${c0[1]},${c0[2]},${(0.25 + rnd() * 0.45).toFixed(2)})`; x.fillRect(rnd() * W, rnd() * H, dpr * 0.9, dpr * 0.9); }
    for (let i = 0; i < 160 * area; i++) { const c0 = tinta(), px = rnd() * W, py = rnd() * H; x.fillStyle = `rgba(${c0[0]},${c0[1]},${c0[2]},${(0.6 + rnd() * 0.4).toFixed(2)})`; x.beginPath(); x.arc(px, py, (0.7 + rnd() * 0.6) * dpr, 0, Math.PI * 2); x.fill(); }
    for (let i = 0; i < 14 * area; i++) {
      const c0 = tinta(), px = rnd() * W, py = rnd() * H, r = (1.1 + rnd() * 0.8) * dpr;
      const hg = x.createRadialGradient(px, py, 0, px, py, r * 6); hg.addColorStop(0, `rgba(${c0[0]},${c0[1]},${c0[2]},0.35)`); hg.addColorStop(1, `rgba(${c0[0]},${c0[1]},${c0[2]},0)`);
      x.fillStyle = hg; x.fillRect(px - r * 6, py - r * 6, r * 12, r * 12);
      x.strokeStyle = `rgba(${c0[0]},${c0[1]},${c0[2]},0.35)`; x.lineWidth = 0.6 * dpr; x.beginPath(); x.moveTo(px - r * 5, py); x.lineTo(px + r * 5, py); x.moveTo(px, py - r * 5); x.lineTo(px, py + r * 5); x.stroke();
      x.fillStyle = "#fff"; x.beginPath(); x.arc(px, py, r, 0, Math.PI * 2); x.fill();
    }
    return c;
  }
  function sfondo(C, R) {
    if (!stars) stars = cielo();
    C.setTransform(1, 0, 0, 1, 0, 0);
    C.drawImage(stars, 0, 0);
    C.setTransform(dpr, 0, 0, dpr, 0, 0);
    // atmosfera: bordo azzurro sottile e luminoso (come nelle foto dallo spazio) e un alone tenue che si spegne presto
    const cx = CX, cy = CY;
    const halo = C.createRadialGradient(cx, cy, R * 0.97, cx, cy, R * 1.12);
    halo.addColorStop(0, "rgba(120,190,255,0.55)"); halo.addColorStop(0.25, "rgba(80,160,255,0.28)"); halo.addColorStop(1, "rgba(60,120,255,0)");
    C.fillStyle = halo; C.beginPath(); C.arc(cx, cy, R * 1.12, 0, Math.PI * 2); C.fill();
  }

  let confiniNotizia = null, conquistaGlobo = null;
  function mostraConquista(ids, prima, origine, contro) {
    geo();
    const paesi = [...new Set(ids)].filter((id) => feats[id] && G.state.owner[id] != null && prima[id] !== G.state.owner[id]);
    if (!paesi.length) return;
    const obiettivo = paesi[0], vincitore = G.state.owner[obiettivo];
    conquistaGlobo = {
      paesi, obiettivo, vincitore, t0: performance.now(),
      confine: origine ? window.GD_FX?.puntiConfine(origine, obiettivo) : null,
      colore: contro ? "#66dedc" : "#ffae82",
    };
    render();
  }

  // Conquista (Andrea 04/12: "migliorerei l'animazione della conquista"): il colore del vincitore si allarga sul territorio
  // partendo dal punto del confine, come una macchia, con il bordo luminoso davanti; poi la bandiera nuova viene piantata
  // al centro con un piccolo rimbalzo e il territorio resta bordato per un attimo prima di sfumare.
  function disegnaConquista(proj, path, now, R) {
    const c = conquistaGlobo;
    if (!c) return;
    const eta = Math.max(0, now - c.t0), FINE = 3900, ALLARGA = 1500;
    if (eta >= FINE) { conquistaGlobo = null; return; }
    const fade = Math.min(1, (FINE - eta) / 700);
    const k = reduce ? 1 : Math.min(1, eta / ALLARGA), allarga = 1 - (1 - k) ** 3;
    const coppia = (c.confine || []).map((ll) => punto(proj, ll));
    X.save();
    X.beginPath(); X.arc(CX, CY, R, 0, 2 * Math.PI); X.clip();
    for (const id of c.paesi) {
      const f = feats[id], [[x0, y0], [x1, y1]] = path.bounds(f);
      if (!Number.isFinite(x0) || x1 < 0 || x0 > w || y1 < 0 || y0 > h) continue;
      // punto da cui parte la macchia: il confine con chi attacca (o il centro, se non c'è)
      const o = id === c.obiettivo && coppia[1] ? coppia[1] : [(x0 + x1) / 2, (y0 + y1) / 2];
      const raggio = Math.max(...[[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y]) => Math.hypot(x - o[0], y - o[1]))) + 4;
      X.save(); X.beginPath(); path(f); X.clip();
      X.fillStyle = c.colore;
      X.globalAlpha = (k < 1 ? 0.5 : 0.5 - 0.3 * Math.min(1, (eta - ALLARGA) / 1200)) * fade;
      X.beginPath(); X.arc(o[0], o[1], raggio * allarga, 0, 2 * Math.PI); X.fill();
      if (k < 1) { // bordo luminoso della macchia che avanza
        X.globalAlpha = 0.9 * (1 - k * 0.5); X.strokeStyle = "#fff4d6"; X.lineWidth = 3;
        X.beginPath(); X.arc(o[0], o[1], raggio * allarga, 0, 2 * Math.PI); X.stroke();
      }
      X.restore();
      X.save(); X.beginPath(); path(f);
      X.strokeStyle = X.shadowColor = c.colore; X.globalAlpha = 0.95 * fade * Math.min(1, k * 1.5);
      X.lineWidth = 2.5; X.shadowBlur = 8; X.stroke();
      X.restore();
    }
    // bandiera piantata: cade dall'alto quando la macchia ha quasi coperto il territorio, rimbalza e si ferma
    const inVista = (q) => q && q[0] > 25 && q[0] < w - 25 && q[1] > 45 && q[1] < h - 10;
    const centro = punto(proj, CEN[c.obiettivo]);
    const pt = inVista(centro) ? centro : coppia[1];
    const entry = M.flagEntry(G.flagSrc(c.vincitore));
    const tb = (eta - ALLARGA * 0.7) / 520;
    if (!M.saltoBandiera && inVista(pt) && entry.ready && tb > 0) { // con M.saltoBandiera cade la bandierina vera del territorio
      const t = Math.min(1, tb), salto = t < 1 ? Math.abs(Math.cos(t * Math.PI * 1.5)) * (1 - t) : 0;
      const sc = t < 0.25 ? t / 0.25 : 1, [x, y] = pt, asta = 22, fw = 26, fh = 17;
      const yb = y - salto * 18;
      X.globalAlpha = fade;
      X.fillStyle = "rgba(0,0,0,0.35)"; X.beginPath(); X.ellipse(x, y + 1, 5 * sc, 2 * sc, 0, 0, 2 * Math.PI); X.fill();
      X.strokeStyle = "#d8dde3"; X.lineWidth = 1.6; X.beginPath(); X.moveTo(x, yb); X.lineTo(x, yb - asta * sc); X.stroke();
      X.fillStyle = "#f0b54a"; X.beginPath(); X.arc(x, yb - asta * sc, 1.8, 0, 2 * Math.PI); X.fill();
      const flag = M.fitFlag(entry.img, x + 1, yb - asta * sc, fw * sc, fh * sc);
      X.drawImage(entry.lods[256] || entry.img, ...flag);
      X.strokeStyle = "rgba(0,0,0,0.45)"; X.lineWidth = 0.6; X.strokeRect(...flag);
    }
    X.restore();
  }
  function evidenziaNotizia(ids, colore) {
    if (!ids.length) return null;
    const topo = window.GEO_DATA.topology, selezione = new Set(ids.map(M.idVisibile));
    const geometrie = topo.objects.countries.geometries.filter((g) => selezione.has(M.idVisibile(g.id)));
    if (!geometrie.length) return null;
    const perPaese = new Map();
    for (const g of geometrie) {
      const o = G.state?.owner[g.id] ?? g.id;
      if (!perPaese.has(o)) perPaese.set(o, []);
      perPaese.get(o).push(g);
    }
    const forme = [...perPaese.values()].map((gruppo) => gruppo.length === 1 ? topojson.feature(topo, gruppo[0]) : topojson.merge(topo, gruppo));
    const notizia = { forme, colore };
    confiniNotizia = notizia;
    render();
    return () => {
      if (confiniNotizia !== notizia) return;
      confiniNotizia = null;
      render();
    };
  }

  function render() { if (on && !raf) raf = requestAnimationFrame(disegna); }
  function disegna(now) {
    raf = 0;
    if (!on || !G.state) return;
    geo();
    // niente rotazione automatica (Andrea 17/11): il globo si muove solo se lo muovi tu o se segue una battaglia
    const inseguito = aereoSeguito && lanciLive.get(aereoSeguito);
    const adesso = Date.now();
    if (inseguito && !dragging && adesso - ultimoInseguimento >= 800) {
      ultimoInseguimento = adesso;
      const p = Math.max(0, Math.min(1, (adesso - inseguito.parte) / (inseguito.arriva - inseguito.parte)));
      const [lon, lat] = inseguito.gi(posizioneAereo(p));
      nuovoFX.vista({ lon, lat });
    }
    let zoomVa = false;
    if (anim) {
      const t = Math.max(0, Math.min(1, (now - anim.t0) / anim.dur)), e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      rot = [anim.r0[0] + (anim.r1[0] - anim.r0[0]) * e, anim.r0[1] + (anim.r1[1] - anim.r0[1]) * e, 0];
      zoom = zoomT = anim.z0 + (anim.z1 - anim.z0) * e;
      if (t >= 1) anim = null;
    } else if (Math.abs(zoomT - zoom) > zoom * 0.002) { zoom += (zoomT - zoom) * (reduce ? 1 : 0.22); zoomVa = true; } // zoom morbido verso l'obiettivo
    else zoom = zoomT;
    const cyT = cyObiettivo(), cxT = cxObiettivo(), cyVa = Math.abs(cyT - CY) > 0.5 || Math.abs(cxT - CX) > 0.5;
    CY = cyVa && !reduce ? CY + (cyT - CY) * 0.14 : cyT;
    CX = cyVa && !reduce ? CX + (cxT - CX) * 0.14 : cxT;
    const R = R0 * zoom, proj = proiezione(), path = d3.geoPath(proj, X);
    // fw = coppia coi confini colorati (battaglia in corso o annunciata); inBattaglia = solo la battaglia vera: rotte, voli e
    // simboli in modalità battaglia per tutti i 3 minuti dell'annuncio raddoppiavano il costo del disegno (Andrea 03/12: scatti)
    const fr = (M.fightOwners && M.fightOwners()) || null, inBattaglia = !!fr;
    const fw = fr || (M.annuncioOwners && M.annuncioOwners()) || null;
    if (gl) {
      if (bgR !== R + "|" + Math.round(CY) + "|" + Math.round(CX)) { sfondo(BX, R * alza()); bgR = R + "|" + Math.round(CY) + "|" + Math.round(CX); }
      disegnaGL();
      X.setTransform(1, 0, 0, 1, 0, 0); X.clearRect(0, 0, cv.width, cv.height);
      X.setTransform(dpr, 0, 0, dpr, 0, 0);
      // I membri dello stesso patto condividevano il colore del bordo: tolto (Andrea 06/12, un paese "sempre azzurro" che si
      // confondeva col blu di chi difende)
      if (false) {
        const colori = new Map(G.state.blocchi.flatMap((b) => b.membri.map((o) => [o, b.colore])));
        X.lineWidth = 1.65;
        X.lineJoin = "round";
        for (const e of imperi()) if (colori.has(e.o)) {
          X.beginPath();
          path(e.geo);
          X.strokeStyle = colori.get(e.o);
          X.stroke();
        }
      }
      // sopra la sfera: bordo dell'impero scelto e del fronte
      // contorno semplificato (Andrea 03/12: "va molto a scatti"): con i confini dell'annuncio accesi sempre, riproiettare
      // le coste a piena risoluzione di due imperi grandi portava ogni disegno da ~10 a ~23 ms
      const bordo = (o, col, lw) => { for (const e of imperi()) if (e.o === o) { X.beginPath(); path(semplice(e)); X.strokeStyle = col; X.lineWidth = lw; X.lineJoin = "round"; X.stroke(); } };
      // impero sotto il mouse (bianco) e impero scelto col clic (giallo): velo leggero + bordo con alone (Andrea 22/11)
      const evidenzia = (o, col, velo, lw) => {
        X.beginPath(); for (const e of imperi()) if (e.o === o) path(e.geo);
        X.fillStyle = velo; X.fill();
        X.save(); X.shadowColor = col; X.shadowBlur = 10; X.strokeStyle = col; X.lineWidth = lw; X.lineJoin = "round"; X.stroke(); X.restore();
      };
      const inFw = (o) => fw && (o === fw[0] || o === fw[1]);
      if (hovO != null && hovO !== spot && !inFw(hovO)) evidenzia(hovO, "rgba(255,255,255,0.95)", "rgba(255,255,255,0.12)", 2);
      if (spot != null && !spotTerritorio && !inFw(spot)) evidenzia(spot, "#ffd36b", "rgba(255,211,107,0.16)", 3);
      // annuncio (non la battaglia vera): mentre trascini o il globo gira da solo i contorni si nascondono e tornano a
      // globo fermo, così il movimento resta fluido
      if (fw && (inBattaglia || !(dragging || anim))) {
        // i due contorni si ricalcolano solo quando cambia la vista o la mappa; a globo fermo (rotte e bandiere animate) si
        // riusa l'immagine già pronta (Andrea 03/12: scatti con l'annuncio acceso)
        const chiave = [fw[0], fw[1], rot[0].toFixed(2), rot[1].toFixed(2), rot[2].toFixed(2), zoom.toFixed(4), Math.round(CX), Math.round(CY), cv.width, cv.height, emp.key].join("|");
        if (!cacheFronte.cv) cacheFronte.cv = document.createElement("canvas");
        const C = cacheFronte.cv;
        if (cacheFronte.chiave !== chiave) {
          if (C.width !== cv.width || C.height !== cv.height) { C.width = cv.width; C.height = cv.height; }
          // forma già a punti fitti (semplice): niente ricampionamento adattivo della proiezione, che costava più del tratto
          const Xc = C.getContext("2d"), pathC = d3.geoPath(proiezione().precision(0), Xc);
          Xc.setTransform(1, 0, 0, 1, 0, 0); Xc.clearRect(0, 0, C.width, C.height); Xc.setTransform(dpr, 0, 0, dpr, 0, 0);
          // Andrea 06/12 ("confini che sembrano rotti"): ogni contorno si disegna solo dentro il suo paese, così sul confine in
          // comune rosso e blu stanno affiancati e nessuno copre l'altro
          for (const [o, col] of [[fw[0], "#ff4b4b"], [fw[1], "#4d8dff"]]) for (const e of imperi()) if (e.o === o) {
            Xc.save(); Xc.beginPath(); pathC(semplice(e)); Xc.clip();
            Xc.strokeStyle = col; Xc.lineWidth = 4.4; Xc.lineJoin = "round"; Xc.stroke(); Xc.restore();
          }
          cacheFronte.chiave = chiave;
        }
        X.save(); X.setTransform(1, 0, 0, 1, 0, 0); X.drawImage(C, 0, 0); X.restore();
      }
      evidenziaTerritorio(proj, path);
      if (risVista && G.risorse) { colpi = []; risorseGlobo(proj, R); }
      if (livelli.satelliti) satelliti(now);
    } else {
      disegna2d(now, R, proj, path, fw);
      evidenziaTerritorio(proj, path);
    }
    if (M.overlayGlobo) {
      const centro = proj.invert([CX, CY]), punti = new Map();
      const proietta = (ll) => ll && d3.geoDistance(ll, centro) <= Math.PI / 2 - 0.02 ? proj(ll) : null;
      const puntoId = (id) => {
        if (!punti.has(id)) punti.set(id, proietta(CEN[id]));
        return punti.get(id);
      };
      const forme = new Map();
      const accorpate = M.formeAccorpate();
      const forma = (id) => {
        id = M.idVisibile(id);
        if (!forme.has(id) && feats[id]) {
          const poligono = new Path2D();
          d3.geoPath(proj, poligono)(accorpate.get(id) || feats[id]);
          forme.set(id, poligono);
        }
        return forme.get(id);
      };
      M.overlayGlobo(X, puntoId, forma, proietta, !!gl);
    }
    // tratte commerciali sul globo (web/js/rotte.js): navi, aerei, convogli; quelli dietro la Terra non si vedono
    if (window.GD_ROTTE && window.GD_ROTTE.drawGlobe) { const c = proj.invert([CX, CY]); if (c) window.GD_ROTTE.drawGlobe(X, { proj, c, R, now, fight: inBattaglia, livelli, selezionato: spot }); }
    if (!(gl && risVista && G.risorse)) bandierine(proj, R, now, !M.bandieraGlobo && (!gl || !fisica || !terraOk));
    const cVoli = proj.invert([CX, CY]), at = Date.now();
    if (cVoli) voliLive(X, { proj, c: cVoli, R, now, fight: inBattaglia, livelli }, at);
    // simboli (monumenti da vicino, trincee, stretti chiusi, Mondiali): stesse regole della mappa piatta
    if (window.GD_SIMBOLI) window.GD_SIMBOLI.draw(X, 1, now, inBattaglia, (ll) => punto(proj, ll), Math.max(1, zoom * 1.4));
    // effetti della battaglia (web/js/battaglia.js): artiglieria, fumo, fuoco, truppe
    if (anteprima.length) {
      X.save(); X.strokeStyle = "#ff9b72"; X.lineWidth = 2.3; X.setLineDash([5, 4]);
      for (const [a, b] of anteprima) {
        if (!CEN[a] || !CEN[b]) continue;
        X.beginPath(); path({ type: "LineString", coordinates: [CEN[a], CEN[b]] }); X.stroke();
      }
      X.restore();
    }
    const fx = window.GD_FX;
    if (fx) fx.centro = [CX, CY];
    if (fx?.attivo?.()) fx.draw(X, (ll) => punto(proj, ll), now, R);
    const azioniAnimate = disegnaAzioniLive(proj, path, at);
    if (conquistaGlobo) disegnaConquista(proj, path, now, R);
    if (confiniNotizia) {
      X.save(); X.beginPath();
      for (const forma of confiniNotizia.forme) path(forma);
      X.strokeStyle = confiniNotizia.colore; X.lineWidth = 3;
      X.lineJoin = "round"; X.shadowBlur = 9; X.shadowColor = confiniNotizia.colore;
      X.stroke(); X.restore();
    }
    const fermo = now - lastTouch > 160;
    const vivo = anim || zoomVa || cyVa || (!gl && !fermo) || dragging || conquistaGlobo || azioniAnimate || fx?.attivo?.();
    if (vivo) render();
    else { if (!gl && !fermo) setTimeout(render, 170); forseDettaglio(); }
  }
  // senza WebGL: come prima, bandiere a globo fermo e tinta unita mentre gira
  function evidenziaTerritorio(proj, path) {
    // pagina da zero (Andrea 04/12): tocchi una nazione e si illumina tutto il suo territorio, non la sola regione
    // (M.evidenziaImpero dà l'insieme delle nazioni da illuminare: una o più, durante la scelta delle alleanze)
    // insieme in oro (velo + bordo); con { oro, bianco } anche una nazione col solo bordo bianco (chi agisce)
    const ev = M.evidenziaImpero?.(spot);
    if (ev) {
      const oro = ev instanceof Set ? ev : ev.oro || new Set(), bianco = ev instanceof Set ? null : ev.bianco;
      geo();
      const forme = M.formeAccorpate();
      const traccia = (insieme) => {
        const fatti = new Set();
        X.beginPath();
        for (const [id, o] of Object.entries(G.state.owner)) {
          if (!insieme.has(o)) continue;
          const t = M.idVisibile(id), f = forme.get(t) || feats[t];
          if (!f || fatti.has(t)) continue;
          fatti.add(t); path(f);
        }
      };
      X.save();
      if (bianco && bianco.size) { traccia(bianco); X.strokeStyle = X.shadowColor = "#ffffff"; X.lineWidth = 2; X.shadowBlur = 6; X.stroke(); }
      const rosso = ev instanceof Set ? null : ev.rosso;
      if (rosso && rosso.size) { traccia(rosso); X.fillStyle = "rgba(217, 68, 47, 0.25)"; X.fill(); X.strokeStyle = X.shadowColor = "#ff6b5b"; X.lineWidth = 2.5; X.shadowBlur = 8; X.stroke(); }
      if (oro.size) { traccia(oro); X.fillStyle = "rgba(255, 211, 107, 0.3)"; X.fill(); X.strokeStyle = X.shadowColor = "#ffd36b"; X.lineWidth = 2.5; X.shadowBlur = 8; X.stroke(); }
      X.restore();
      return;
    }
    if (!spotTerritorio) return;
    geo();
    const t = M.idVisibile(spotTerritorio), f = M.formeAccorpate().get(t) || feats[t], p = punto(proj, CEN[t]);
    if (!f || !p) return;
    X.save();
    X.strokeStyle = X.shadowColor = "#ffd36b";
    X.lineWidth = 2.5;
    X.shadowBlur = 9;
    X.beginPath(); path(f); X.stroke();
    const [[x0, y0], [x1, y1]] = path.bounds(f);
    if (Math.max(x1 - x0, y1 - y0) < 18) {
      X.beginPath(); X.arc(p[0], p[1], 9, 0, Math.PI * 2); X.stroke();
    }
    X.restore();
  }
  function disegna2d(now, R, proj, path, fw) {
    const colori = new Map((G.state?.blocchi || []).flatMap((b) => b.membri.map((o) => [o, b.colore])));
    const fermo = now - lastTouch > 160;
    sfondo(X, R);
    const cx = CX, cy = CY;
    const sea = X.createRadialGradient(cx - R * 0.35, cy - R * 0.35, R * 0.1, cx, cy, R);
    sea.addColorStop(0, "#2f8fe0"); sea.addColorStop(1, "#0b3f8a");
    X.fillStyle = sea; X.beginPath(); X.arc(cx, cy, R, 0, Math.PI * 2); X.fill();
    X.beginPath(); path(d3.geoGraticule10()); X.strokeStyle = "rgba(255,255,255,0.06)"; X.lineWidth = 0.6; X.stroke();
    for (const e of M.territoriGlobo ? [] : imperi()) {
      const src = G.flagSrc(e.o), fe = M.flagEntry(src);
      X.beginPath(); path(e.geo);
      const b = path.bounds(e.geo);
      if (!isFinite(b[0][0]) || b[1][0] - b[0][0] < 0.5) continue;
      if (fermo && fe.ready && b[1][0] - b[0][0] > 6) { X.save(); X.clip(); X.drawImage(fe.lods[256] || fe.img, b[0][0], b[0][1], b[1][0] - b[0][0], b[1][1] - b[0][1]); X.restore(); }
      else { X.fillStyle = fe.dom || fe.avg || "#6a8a5a"; X.fill(); }
      X.beginPath(); path(e.geo);
      const inF = fw && (e.o === fw[0] || e.o === fw[1]);
      X.strokeStyle = inF ? (e.o === fw[0] ? "#ff4b4b" : "#4d8dff") : e.o === spot && !spotTerritorio ? "#ffd36b" : "rgba(10,20,30,0.75)";
      X.lineWidth = inF ? 4.4 : e.o === spot && !spotTerritorio ? 2.4 : 0.7; X.lineJoin = "round";
      if (inF) { X.save(); X.clip(); X.stroke(); X.restore(); } else X.stroke(); // contorno del fronte solo dentro il paese
    }
    const sh = X.createRadialGradient(cx - R * 0.4, cy - R * 0.4, R * 0.2, cx, cy, R * 1.02);
    sh.addColorStop(0, "rgba(255,255,255,0.10)"); sh.addColorStop(0.65, "rgba(0,0,0,0)"); sh.addColorStop(1, "rgba(0,0,30,0.45)");
    X.fillStyle = sh; X.beginPath(); X.arc(cx, cy, R, 0, Math.PI * 2); X.fill();
  }

  // ---------- comandi: trascina per girare, rotella o due dita per avvicinarsi ----------
  function comandi() {
    let drag = null;
    const pts = new Map();
    // Imperium Mundi (Andrea 01/12): dal proprio territorio il trascinamento dà un ordine invece di girare il globo
    // (M.gestoImperium, web/js/potenza.js); con due dita si torna a girare e zoomare.
    const gestoI = () => M.gestoImperium;
    const idSotto = (e) => M.bersaglioGlobo?.(e.clientX, e.clientY) || trova(e.clientX, e.clientY);
    cv.addEventListener("pointerdown", (e) => {
      if (!drag && gestoI() && !e.button && gestoI().giu(idSotto(e), e)) { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); drag = { gesto: true, x: e.clientX, y: e.clientY, r: rot.slice(), z: zoom, d: null, moved: 0, t0: performance.now(), multi: false }; return; }
      if (drag?.gesto) { gestoI()?.annulla(); drag.gesto = false; }
    });
    cv.addEventListener("pointerdown", (e) => { if (drag?.gesto) return; cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); if (drag) drag.multi = true; else drag = { x: e.clientX, y: e.clientY, r: rot.slice(), z: zoom, d: null, moved: 0, t0: performance.now(), multi: false }; anim = null; lastTouch = performance.now(); });
    cv.addEventListener("pointermove", (e) => {
      if (drag?.gesto) { if (!gestoI()?.muovi(idSotto(e), e)) drag.gesto = false; else { drag.moved = Math.max(drag.moved, Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y)); return; } }
      if (!drag) { hover(e); return; }
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      lastTouch = performance.now();
      if (pts.size >= 2) {
        drag.multi = true;
        const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (!drag.d) drag.d = d / zoom;
        zoom = zoomT = Math.max(ZMIN, Math.min(ZMAX, d / drag.d));
      } else {
        const k = 0.25 / zoom, dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        drag.moved = Math.max(drag.moved, Math.abs(dx) + Math.abs(dy));
        rot = [drag.r[0] + dx * k, Math.max(-85, Math.min(85, drag.r[1] - dy * k)), 0];
      }
      dragging = drag.moved >= 5 || pts.size >= 2;
      render();
    });
    const fine = (e) => {
      if (drag?.gesto) {
        pts.delete(e.pointerId);
        const fatto = e.type === "pointerup" && gestoI()?.su(idSotto(e), e);
        if (e.type !== "pointerup") gestoI()?.annulla();
        if (fatto || e.type !== "pointerup") { if (!pts.size) { drag = null; dragging = false; } lastTouch = performance.now(); render(); return; }
        drag.moved = 0; drag.gesto = false; // tocco semplice: prosegue come clic normale
      }
      pts.delete(e.pointerId);
      // tocchi involontari dal telefono (Andrea 23/11): niente clic dopo un pizzico, se il dito si è mosso (12 px col
      // dito, 5 col mouse) o se è rimasto giù più di 0,6 s
      const soglia = e.pointerType === "touch" ? 12 : 5;
      if (e.type === "pointerup" && drag && !drag.multi && drag.moved < soglia && performance.now() - drag.t0 < 600 && pts.size === 0) {
        const bandiera = bandieraIn(e.clientX, e.clientY), id = M.bersaglioGlobo?.(e.clientX, e.clientY) || bandiera || trova(e.clientX, e.clientY);
        let gestito = false, v;
        if (!window.GD_SITO?.inMira?.()) {
          v = livelli.voli && window.GD_MILITARI?.voloIn(e.clientX, e.clientY);
          const rotta = !bandiera && !v && window.GD_ROTTE?.rottaIn(e.clientX, e.clientY, e.pointerType === "touch" ? 10 : 6);
          const evento = new CustomEvent("alea:tocco-globo", { cancelable: true, detail: { id, rotta, volo: v, fronte: fronteLive } });
          gestito = !window.dispatchEvent(evento);
        }
        if (!gestito && !(v && window.GD_ADESSO?.apriVolo(v)) && onClick) onClick(id, e);
      }
      if (!pts.size) { drag = null; dragging = false; }
      lastTouch = performance.now(); render();
    };
    cv.addEventListener("pointerup", fine);
    cv.addEventListener("pointercancel", fine);
    cv.addEventListener("pointerleave", () => { cv.style.cursor = "grab"; });
    // trackpad (Andrea 17/11: "lo zoom dal trackpad è difficile"): due dita = gira il globo, pizzico = zoom;
    // rotella del mouse (scatti grossi o a righe) = zoom a passi morbidi
    cv.addEventListener("wheel", (e) => {
      e.preventDefault(); anim = null; lastTouch = performance.now();
      const f = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1, dx = e.deltaX * f, dy = e.deltaY * f;
      const rotella = e.deltaMode !== 0 || (dx === 0 && Math.abs(dy) >= 50 && Number.isInteger(e.deltaY));
      if (e.ctrlKey) zooma(zoomT * Math.exp(-dy * 0.012));
      else if (rotella) zooma(zoomT * (dy > 0 ? 1 / 1.35 : 1.35));
      else { const k = 0.22 / zoom; rot = [rot[0] - dx * k, Math.max(-85, Math.min(85, rot[1] + dy * k)), 0]; }
      render();
    }, { passive: false });
  }
  // zoom con obiettivo: il disegno ci arriva in modo morbido (anche dai pulsanti + e −)
  function zooma(z) { anim = null; zoomT = Math.max(ZMIN, Math.min(ZMAX, z)); lastTouch = performance.now(); render(); }
  // Andrea 23/11: i livelli del globo sono indipendenti e si ricordano su questo dispositivo.
  let anteprima = [];
  function anteprimaFronti(coppie) { anteprima = coppie; render(); }
  const predefiniti = { aria: false, mare: false, terra: false, voli: false, satelliti: false, militari: false };
  const livelli = { ...predefiniti };
  try {
    const salvati = JSON.parse(localStorage.getItem("alea.livelli"));
    for (const k of Object.keys(livelli)) if (typeof salvati?.[k] === "boolean") livelli[k] = salvati[k];
  } catch (e) { /* nessuna preferenza */ }
  const checkLivelli = new Map();
  function salvaLivelli() {
    try { localStorage.setItem("alea.livelli", JSON.stringify(livelli)); } catch (e) { /* senza memoria */ }
    for (const [k, input] of checkLivelli) input.checked = livelli[k];
    M.render();
  }
  function seguiVolo(v) {
    if (!livelli.voli) { livelli.voli = true; salvaLivelli(); }
    window.GD_MILITARI?.seleziona(v);
    verso([v.da, v.a], 900);
  }
  function controlliLivelli(barra, en) {
    const L = (it, enText) => en ? enText : it;
    const b = document.createElement("button"), menu = document.createElement("section");
    b.type = "button"; b.id = "bLivelli";
    b.title = L("Livelli della mappa", "Map layers"); b.setAttribute("aria-label", b.title);
    b.setAttribute("aria-controls", "livelliMappa"); b.setAttribute("aria-expanded", "false");
    b.append(window.GD_ICO ? window.GD_ICO.el("livelli") : "≡");
    menu.id = "livelliMappa"; menu.hidden = true; menu.setAttribute("aria-label", b.title);
    const tit = document.createElement("h2"); tit.textContent = L("Livelli", "Layers");
    menu.append(tit);
    const viste = [
      [L("Globo", "Globe"), []],
      [L("Guerre", "Wars"), ["voli", "militari"]],
      [L("Traffico e spazio", "Traffic & space"), ["aria", "mare", "terra", "satelliti"]],
    ];
    const preset = document.createElement("div"); preset.className = "viste";
    for (const [nome, attivi] of viste) {
      const t = document.createElement("button"); t.type = "button"; t.textContent = nome;
      t.onclick = () => { for (const k of Object.keys(livelli)) livelli[k] = attivi.includes(k); salvaLivelli(); };
      preset.append(t);
    }
    menu.append(preset);
    const nomi = { aria: L("Tratte aeree", "Air routes"), mare: L("Tratte navali", "Sea routes"), terra: L("Tratte terrestri", "Land routes"),
      voli: L("Voli presidenziali", "Presidential flights"), satelliti: L("Satelliti", "Satellites"), militari: L("Rotte militari", "Military routes") };
    for (const [k, nome] of Object.entries(nomi)) {
      const lab = document.createElement("label"), x = document.createElement("input");
      x.type = "checkbox"; x.checked = livelli[k]; x.name = k;
      x.onchange = () => { livelli[k] = x.checked; salvaLivelli(); };
      checkLivelli.set(k, x);
      lab.append(x, nome);
      const campione = document.createElement("i");
      campione.className = "campione-rotta " + k;
      campione.setAttribute("aria-hidden", "true");
      lab.append(campione);
      menu.append(lab);
    }
    const apri = (v) => { menu.hidden = !v; b.setAttribute("aria-expanded", String(v)); };
    b.onclick = () => apri(menu.hidden);
    document.addEventListener("pointerdown", (e) => {
      if (menu.parentNode === document.body && !menu.hidden && !menu.contains(e.target) && !b.contains(e.target)) apri(false);
    });
    menu.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && menu.parentNode === document.body) { apri(false); b.focus(); e.stopPropagation(); }
    });
    barra.append(b);
    return { menu, livello: b, apri };
  }
  function pannelloMappaMobile(barra, { menu, livello, apri }, en) {
    const mobile = matchMedia("(max-width: 760px)"), tab = document.createElement("button"), dialog = document.createElement("dialog");
    const testo = en ? "Map" : "Mappa";
    tab.id = "bMappaMobile"; tab.type = "button";
    tab.setAttribute("aria-controls", "mappaComandi");
    tab.setAttribute("aria-haspopup", "dialog");
    tab.setAttribute("aria-expanded", "false");
    const etichetta = document.createElement("span"); etichetta.textContent = testo;
    tab.append(window.GD_ICO ? window.GD_ICO.el("mappa") : "", etichetta);
    dialog.id = "mappaComandi"; dialog.setAttribute("aria-labelledby", "titoloMappaComandi");
    const contenuto = document.createElement("div"), header = document.createElement("header");
    const titolo = document.createElement("h2"); titolo.id = "titoloMappaComandi"; titolo.textContent = testo;
    const x = document.createElement("button"); x.type = "button"; x.textContent = "×"; x.autofocus = true;
    x.setAttribute("aria-label", en ? "Close map controls" : "Chiudi comandi mappa");
    x.onclick = () => dialog.close();
    header.append(titolo, x); contenuto.append(header); dialog.append(contenuto);
    tab.onclick = () => { dialog.showModal(); tab.setAttribute("aria-expanded", "true"); };
    dialog.addEventListener("close", () => { if (!dialog.open) tab.setAttribute("aria-expanded", "false"); });
    dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
    document.body.append(tab, dialog);
    const sistema = () => {
      if (dialog.open) dialog.close();
      tab.hidden = !mobile.matches;
      livello.hidden = mobile.matches;
      apri(mobile.matches);
      if (mobile.matches) contenuto.append(barra, menu);
      else document.body.append(barra, menu);
    };
    mobile.addEventListener("change", sistema);
    sistema();
    const hud = document.getElementById("hud");
    const posizione = () => {
      document.body.style.setProperty("--sotto-stagione", Math.ceil(hud.getBoundingClientRect().bottom + 9) + "px");
    };
    new ResizeObserver(posizione).observe(document.querySelector(".top"));
    addEventListener("resize", posizione);
    posizione();
  }
  function pulsantiZoom() {
    const b = document.createElement("div"); b.className = "zoomb";
    let en = false;
    try { en = (localStorage.getItem("alea.lang") || (/^it/i.test(navigator.language || "") ? "it" : "en")) === "en"; } catch (e) { /* niente */ }
    for (const [t, k, lab] of [["+", 1.6, en ? "Zoom in" : "Avvicina"], ["−", 1 / 1.6, en ? "Zoom out" : "Allontana"]]) {
      const x = document.createElement("button"); x.type = "button"; x.textContent = t; x.setAttribute("aria-label", lab); x.title = lab;
      x.onclick = () => on ? zooma(zoomT * k) : M.zoomBy(k);
      b.append(x);
    }
    // cartina fisica ↔ bandiere (solo con WebGL: senza, il globo resta a bandiere)
    if (gl || M.mappaAlternativa) {
      const v = document.createElement("button"); v.type = "button"; v.id = "bVista";
      if (window.GD_ICO) v.append(window.GD_ICO.el("mappa")); else v.textContent = "◐";
      titoloVista(v);
      v.onclick = () => M.mappaAlternativa ? set(!on) : cambiaVista(!fisica);
      b.append(v);
    }
    // vista Risorse (23/11)
    if (G.risorse) {
      const rv = document.createElement("button"); rv.type = "button"; rv.id = "bRisorse"; rv.setAttribute("aria-pressed", "false");
      if (window.GD_ICO) rv.append(window.GD_ICO.el("pacco")); else rv.textContent = "◆";
      const lab = en ? "Resources" : "Risorse"; rv.title = lab; rv.setAttribute("aria-label", lab);
      rv.onclick = cambiaRisorse;
      b.append(rv);
    }
    // schermo intero, solo nel Risiko (Andrea 29/11)
    const schermo = M.pulsanteSchermo?.();
    if (schermo) b.append(schermo);
    if (M.overlayGlobo) document.body.append(b);
    else pannelloMappaMobile(b, controlliLivelli(b, en), en);
  }
  // territorio sotto il puntatore
  function trova(x, y) {
    // fuori dal disco del globo non c'è nessun paese (Andrea 17/11: col puntatore nello spazio si apriva l'Australia):
    // lì la proiezione inversa dà coordinate non valide e il controllo sulla distanza non le scartava
    if (Math.hypot(x - CX, y - CY) > R0 * zoom * alza()) return null;
    const proj = proiezione(), ll = proj.invert([x, y]);
    if (!ll || !isFinite(ll[0]) || !isFinite(ll[1])) return null;
    if (!(d3.geoDistance(ll, proj.invert([CX, CY])) <= Math.PI / 2)) return null;
    if (M.territoriGlobo) {
      limitiTerritori ??= Object.values(feats).map((f) => [f, d3.geoBounds(f)]);
      const [lon, lat] = ll;
      for (const [f, [[ovest, sud], [est, nord]]] of limitiTerritori) {
        const nellaLongitudine = ovest <= est ? lon >= ovest && lon <= est : lon >= ovest || lon <= est;
        if (G.state.owner[f.id] != null && lat >= sud && lat <= nord && nellaLongitudine && d3.geoContains(f, ll)) return M.idVisibile(f.id);
      }
      return null;
    }
    for (const id in feats) if (G.state.owner[id] != null && d3.geoContains(feats[id], ll)) return M.idVisibile(id);
    return null;
  }
  let hv = 0, hovO = null, hovF = null, hovT = 0;
  // bandierina sotto il puntatore (le ultime disegnate stanno sopra)
  function bandieraIn(x, y) { for (let i = colpi.length - 1; i >= 0; i--) { const c = colpi[i]; if (x >= c[0] && x <= c[2] && y >= c[1] && y <= c[3]) return c[4]; } return null; }
  function hover(e) {
    if (hv) return;
    hv = requestAnimationFrame(() => {
      hv = 0;
      // Andrea 23/11: "l'hover lo toglierei proprio": passando col mouse non si apre più la scheda, non si evidenzia
      // l'impero e non compare il riquadro; resta solo la manina sulle bandierine (si apre tutto col clic)
      const f = bandieraIn(e.clientX, e.clientY);
      const v = livelli.voli && window.GD_MILITARI?.voloIn(e.clientX, e.clientY);
      const gioco = M.bersaglioGlobo?.(e.clientX, e.clientY) || (M.overlayGlobo ? f || trova(e.clientX, e.clientY) : null);
      cv.style.cursor = f || v || gioco ? "pointer" : "grab";
      if (M.overlayGlobo) onHover?.(gioco, e);
    });
  }

  // ---------- vista Risorse (Andrea 23/11: "magari cliccando da qualche parte una vista dedicata") ----------
  // Al posto delle bandierine, sopra ogni territorio le sue risorse (js/risorse.js) come piccoli dischi colorati con un
  // simbolo; legenda in basso con il filtro per risorsa. Si accende dal pulsante sotto lo zoom.
  let risVista = false, risFiltro = null, risLeg = null;
  function glifo(k, x, y, r) {
    X.save(); X.translate(x, y); X.fillStyle = "#fff"; X.strokeStyle = "#fff"; X.lineWidth = Math.max(1, r * 0.18);
    const s = r * 0.55;
    X.beginPath();
    if (k === "petrolio" || k === "acqua") { X.moveTo(0, -s); X.quadraticCurveTo(s * 0.95, s * 0.2, 0, s); X.quadraticCurveTo(-s * 0.95, s * 0.2, 0, -s); X.fill(); }
    else if (k === "gas") { X.moveTo(0, -s); X.quadraticCurveTo(s, 0, s * 0.45, s); X.lineTo(-s * 0.45, s); X.quadraticCurveTo(-s, 0, 0, -s); X.fill(); }
    else if (k === "cereali") { X.moveTo(0, s); X.lineTo(0, -s); X.stroke(); for (const t of [-0.5, 0, 0.5]) { X.beginPath(); X.ellipse(-s * 0.32, t * s, s * 0.28, s * 0.16, -0.6, 0, 7); X.ellipse(s * 0.32, t * s, s * 0.28, s * 0.16, 0.6, 0, 7); X.fill(); } }
    else if (k === "uranio") { X.arc(0, 0, s * 0.22, 0, 7); X.fill(); for (let i = 0; i < 3; i++) { const a = (i * 2 * Math.PI) / 3 - Math.PI / 2; X.beginPath(); X.moveTo(0, 0); X.arc(0, 0, s, a - 0.45, a + 0.45); X.closePath(); X.fill(); } }
    else { X.moveTo(0, -s); X.lineTo(s * 0.75, 0); X.lineTo(0, s); X.lineTo(-s * 0.75, 0); X.closePath(); X.fill(); }
    X.restore();
  }
  function risorseGlobo(proj, R) {
    geo();
    if (!ordine) ordine = Object.keys(feats).filter((id) => CEN[id]).sort((a, b) => d3.geoArea(feats[b]) - d3.geoArea(feats[a]));
    const T = G.RISORSE, r = Math.max(6, Math.min(12, R * 0.02)), presi = [];
    for (const id of ordine) {
      if (G.state.owner[id] == null || M.idVisibile(id) !== id) continue;
      let ks = G.risorse(id);
      if (risFiltro) ks = ks.filter((k) => k === risFiltro);
      if (!ks.length) continue;
      const p = punto(proj, CEN[id]);
      if (!p) continue;
      const w = ks.length * r * 2.1, x0 = p[0] - w / 2 + r, box = [x0 - r - 2, p[1] - r - 2, x0 + w + 2, p[1] + r + 2];
      if (presi.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) continue;
      presi.push(box);
      ks.forEach((k, i) => {
        const x = x0 + i * r * 2.1;
        X.fillStyle = "rgba(0,0,0,0.45)"; X.beginPath(); X.arc(x + 0.8, p[1] + 1.2, r, 0, 7); X.fill();
        X.fillStyle = T[k].col; X.beginPath(); X.arc(x, p[1], r, 0, 7); X.fill();
        X.strokeStyle = "rgba(255,255,255,0.85)"; X.lineWidth = 1; X.stroke();
        glifo(k, x, p[1], r);
      });
    }
  }
  function legendaRisorse() {
    const en = (() => { try { return (localStorage.getItem("alea.lang") || (/^it/i.test(navigator.language || "") ? "it" : "en")) === "en"; } catch (e) { return false; } })();
    if (!risLeg) { risLeg = document.createElement("div"); risLeg.className = "rileg"; document.body.append(risLeg); }
    risLeg.hidden = !risVista;
    if (!risVista) return;
    const conta = {};
    for (const id in G.state.owner) if (G.state.owner[id] != null) for (const k of G.risorse(id)) conta[k] = (conta[k] || 0) + 1;
    const kids = [];
    for (const k in G.RISORSE) {
      const b = document.createElement("button"); b.type = "button"; b.setAttribute("aria-pressed", String(risFiltro === k));
      const c = document.createElement("canvas"); c.width = c.height = 36; c.className = "rigl";
      const x = c.getContext("2d"); x.fillStyle = G.RISORSE[k].col; x.beginPath(); x.arc(18, 18, 16, 0, 7); x.fill();
      const salva = X; X = x; glifo(k, 18, 18, 16); X = salva;
      b.append(c, document.createTextNode(`${en ? G.RISORSE[k].en : G.RISORSE[k].it} · ${conta[k] || 0}`));
      const px = G.prezzo && G.MERCI && G.MERCI[k] ? G.prezzo(k) : null;
      if (px != null && Math.abs(px - 100) >= 5) { const sp = document.createElement("b"); sp.className = px > 100 ? "su" : "giu"; sp.textContent = ` ${px > 100 ? "▲ +" : "▼ "}${px - 100}%`; sp.title = en ? "world price" : "prezzo mondiale"; b.append(sp); }
      b.onclick = () => { risFiltro = risFiltro === k ? null : k; legendaRisorse(); render(); };
      kids.push(b);
    }
    risLeg.replaceChildren(...kids);
  }
  function cambiaRisorse() {
    risVista = !risVista; risFiltro = null;
    const b = document.getElementById("bRisorse"); if (b) { b.setAttribute("aria-pressed", String(risVista)); b.classList.toggle("on", risVista); }
    legendaRisorse(); render();
  }

  // bandierine (Andrea 22/11): sopra ogni territorio la bandiera attuale di chi lo possiede ("se la Russia conquista l'Italia
  // ci dovrà essere la bandiera russa"), piccola; con la cartina fisica.
  // Prima i territori più grandi; quelle che si sovrappongono a una già messa si saltano (avvicinando ne compaiono di più).
  let ordine = null, miniTimer = 0;
  const META = (window.GEO_DATA && window.GEO_DATA.meta) || {};
  const mini = new Map();
  function miniImg(src) {
    let c = mini.get(src);
    if (c) return c;
    const fe = M.flagEntry(src);
    if (!fe.ready) return null;
    c = document.createElement("canvas"); c.height = 48; c.width = Math.max(24, Math.round(48 * fe.ar));
    const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(fe.lods[256] || fe.img, 0, 0, c.width, c.height);
    c.sagoma = !!fe.sagoma;
    mini.set(src, c);
    return c;
  }
  // Andrea 22/11: "le bandiere con l'asta, piantate, modello simile ad aerei, navi e treni": asta metallica con pomolo
  // dorato piantata sul centro del territorio (ombra a terra), telo attaccato in cima che sventola (strisce spostate da
  // un'onda, con pieghe chiare e scure). Da lontano il telo è fermo (meno lavoro); quella puntata col mouse si ingrandisce.
  let colpi = []; // [x0, y0, x1, y1, id] delle bandierine disegnate, per mouse e tocchi
  let isolePiccole;
  const spostamentiBandiera = Array.from({ length: 8 }, (_, i) => {
    const d = i + 1, anello = [[0, -d], [-d, 0], [d, 0], [0, d]];
    for (let k = 1; k <= d; k++) {
      anello.push([-k, -d], [k, -d], [-k, d], [k, d]);
      if (k < d) anello.push([-d, -k], [d, -k], [-d, k], [d, k]);
    }
    return anello.sort(([x, y], [a, b]) => (x * x + y * y) - (a * a + b * b));
  });
  const SPOSTAMENTO_MAX = 0; // Andrea 04/12: niente bandierine spostate con l asta storta: senza posto compare zoomando
  // Andrea 01/12: le bandiere di un impero non devono comparire e sparire a caso muovendo o zoomando. I posti sono
  // decisi dalla geografia, non dai pixel: 0 = capitale (sempre), 1 = il territorio più popoloso di ogni area
  // geografica dell'impero (sottoregione di Natural Earth), 2 = tutti gli altri, solo da vicino (R >= R_TUTTE).
  const R_TUTTE = 1400;
  // Andrea 01/12: niente bandiere sul bordo o dietro il globo. Si vedono solo i territori ben rivolti verso chi guarda
  // (entro ~70° dal centro della vista); tra 62° e 70° sfumano.
  const BANDIERE_LIM = 70 * Math.PI / 180, BANDIERE_SFUMA = 62 * Math.PI / 180;
  let rangoCache = { chiave: "", rango: new Map() };
  function rangoBandiere(own) {
    const chiave = G.state.round + "|" + G.state.total + "|" + Object.keys(own).length;
    if (rangoCache.chiave === chiave) return rangoCache.rango;
    const rango = new Map(), per = new Map();
    for (const id in own) { const o = own[id]; if (o == null || M.idVisibile(id) !== id) continue; if (!per.has(o)) per.set(o, []); per.get(o).push(id); }
    const pop = (id) => META[id]?.pop || 0;
    for (const [o, ids] of per) {
      let cap = null;
      try { cap = G.capital?.(o); } catch (e) { cap = null; }
      if (!cap || own[cap] !== o || M.idVisibile(cap) !== cap) cap = ids.slice().sort((a, b) => pop(b) - pop(a) || a.localeCompare(b))[0];
      rango.set(cap, 0);
      const aree = new Map();
      for (const id of ids) { const a = META[id]?.sub || "?"; if (!aree.has(a)) aree.set(a, []); aree.get(a).push(id); }
      const areaCap = META[cap]?.sub || "?";
      for (const [a, lista] of aree) {
        if (a === areaCap) continue;
        rango.set(lista.slice().sort((x, y) => pop(y) - pop(x) || x.localeCompare(y))[0], 1);
      }
    }
    rangoCache = { chiave, rango };
    return rango;
  }
  function bandierine(proj, R, now, soloIsole) {
    geo();
    if (!ordine) ordine = Object.keys(feats).filter((id) => CEN[id]).sort((a, b) => d3.geoArea(feats[b]) - d3.geoArea(feats[a]));
    isolePiccole ||= new Set(ordine.filter((id) => META[id]?.land?.length === 0 && d3.geoArea(feats[id]) < 0.0003));
    const compatto = w < 600 && R < 270;
    const fh0 = Math.max(compatto ? 6 : 8, Math.min(15, R * 0.02)), disegna = [];
    const margine = compatto ? 2 : 3;
    const fasciaBordo = Math.max(16, Math.min(32, R * 0.1));
    const brand = document.querySelector(".brand")?.getBoundingClientRect();
    let manca = false;
    const own = G.state.owner, gruppi = new Map(), stessi = new Map(), dimensioni = new Map();
    for (const o of Object.values(own)) dimensioni.set(o, (dimensioni.get(o) || 0) + 1);
    const candidati = soloIsole ? isolePiccole : ordine;
    const centroVista = proj.invert([CX, CY]);
    const prioritari = spotTerritorio ? [spotTerritorio, ...Array.from(candidati).filter((id) => id !== spotTerritorio)] : candidati;
    for (const id of prioritari) {
      // regioni indipendentiste ancora dentro il paese madre (Scozia, Padania…): niente bandierina finché non si staccano
      if (M.idVisibile(id) !== id) continue;
      if (own[id] == null || M.bandieraGlobo?.(id) === false) continue;
      const ang = centroVista ? d3.geoDistance(CEN[id], centroVista) : 0;
      if (ang > BANDIERE_LIM) continue;
      const rg = rangoBandiere(own).get(id) ?? 2;
      if (rg === 2 && R < R_TUTTE && id !== spotTerritorio && !isolePiccole.has(id)) continue;
      const p = punto(proj, CEN[id]);
      if (!p || p[0] < 0 || p[0] > w || p[1] < 0 || p[1] > h) continue;
      const img = miniImg(G.flagSrc(own[id]));
      if (!img) { manca = true; continue; }
      const isola = isolePiccole.has(id), su = id === hovF || id === spotTerritorio;
      const fh = (isola ? Math.max(6, fh0 * 0.78) : fh0) * (su ? 1.25 : 1);
      const o = own[id], fw = fh * (img.width / img.height), asta = fh * 2.1;
      if (!gruppi.has(o)) gruppi.set(o, []);
      gruppi.get(o).push({ id, o, p, img, fh, fw, asta, su, rg, vis: ang > BANDIERE_SFUMA ? Math.max(0, (BANDIERE_LIM - ang) / (BANDIERE_LIM - BANDIERE_SFUMA)) : 1 });
    }
    // dentro ogni impero l'ordine è fisso: puntata, capitale, aree (le più popolose prima), poi gli altri
    for (const g of gruppi.values()) g.sort((a, b) => Number(b.su) - Number(a.su) || a.rg - b.rg || (META[b.id]?.pop || 0) - (META[a.id]?.pop || 0) || a.id.localeCompare(b.id));

    function prova(d, dx, dy) {
      const x = d.p[0] + dx, y = d.p[1] - d.asta + dy;
      const box = [x - margine, y - margine, x + d.fw + margine + 1, y + d.fh + margine];
      if (box[0] < 0 || box[2] > w || box[1] < 0 || box[3] > h) return false;
      if (brand && box[0] < brand.right + 5 && box[2] > brand.left - 5 && box[1] < brand.bottom + 4 && box[3] > brand.top - 4) return false;
      const bx = Math.max(Math.abs(box[0] - CX), Math.abs(box[2] - CX));
      const by = Math.max(Math.abs(box[1] - CY), Math.abs(box[3] - CY));
      const alpha = Math.min(1, (R - Math.hypot(bx, by) - 3) / fasciaBordo) * (d.vis ?? 1);
      if (alpha < 0.35) return false;
      if (disegna.some(({ box: b }) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) return false;
      if (!stessi.has(d.o)) stessi.set(d.o, []);
      stessi.get(d.o).push({ p: d.p, x, y });
      disegna.push({ ...d, x, y, box, alpha });
      return true;
    }

    // I due assi usano passi diversi: il telo è più largo che alto.
    const ordina = [...gruppi.entries()].sort(([a, aa], [b, bb]) =>
      Number(bb[0].id === spotTerritorio) - Number(aa[0].id === spotTerritorio) ||
      dimensioni.get(a) - dimensioni.get(b) || aa.length - bb.length);
    const senza = [];
    for (const [, gruppo] of ordina) {
      const prima = gruppo[0];
      if (prova(prima, 0, 0)) continue;
      let inserita = false;
      // Andrea 01/12: spostamento corto (al massimo due bandierine di distanza), sennò aste lunghissime che
      // attraversano il globo e non si capisce più di chi è la bandiera. Senza posto vicino compare zoomando.
      for (let distanza = 1; distanza <= SPOSTAMENTO_MAX && !inserita; distanza++) {
        if (distanza === 2 && prima.id !== spotTerritorio) {
          inserita = gruppo.slice(1).some(d => prova(d, 0, 0));
          if (inserita) break;
        }
        inserita = spostamentiBandiera[distanza - 1].some(([x, y]) =>
          prova(prima, x * (prima.fw + 2 * margine + 2), y * (prima.fh + 2 * margine + 1)));
      }
      if (!inserita) senza.push(prima);
    }
    if (false && senza.length) { // niente più "primo posto libero del globo" (Andrea 01/12)
      // Sul telefono a zoom minimo restano piccoli spazi tra i teli gi? disegnati.
      const posti = [], lato = R - fasciaBordo * 0.35;
      for (let y = Math.max(0, CY - lato); y <= Math.min(h, CY + lato); y += 5) {
        for (let x = Math.max(0, CX - lato); x <= Math.min(w, CX + lato); x += 5) {
          if (Math.hypot(x - CX, y - CY) <= lato) posti.push([x, y]);
        }
      }
      for (const d of senza) {
        const [px, py] = d.p, top = py - d.asta;
        const distanza = ([x, y]) => (x - px) ** 2 + (y - top) ** 2;
        posti.sort((a, b) => distanza(a) - distanza(b));
        posti.some(([x, y]) => prova(d, x - px, y - top));
      }
    }
    for (const [o, gruppo] of ordina) {
      const mie = stessi.get(o);
      if (!mie) continue;
      for (const d of gruppo) {
        if (mie.some(({ p }) => p === d.p)) continue; // già disegnata (eventualmente spostata)
        prova(d, 0, 0);
      }
    }
    // dall'alto in basso: quelle più in basso (più vicine) coprono le altre; la puntata per ultima
    disegna.sort((a, b) => (a.su - b.su) || a.p[1] - b.p[1]);
    // conquista (Andrea 05/12): la bandierina definitiva del territorio cade dall'alto, rimbalza e resta lì
    if (M.saltoBandiera) for (let i = disegna.length - 1; i >= 0; i--) {
      const sb = M.saltoBandiera(disegna[i].id); if (!sb) continue;
      if (sb.nascosta) { disegna.splice(i, 1); continue; }
      const d = disegna[i]; disegna[i] = { ...d, p: [d.p[0], d.p[1] - sb.dy], y: d.y - sb.dy, alpha: d.alpha * sb.a };
    }
    colpi = [];
    const onda = fh0 >= 9;
    X.save();
    // Le aste stanno sotto tutti i teli, anche quando si incrociano.
    for (const { p, x: px, y: top, alpha } of disegna) {
      X.globalAlpha = alpha;
      // ombra a terra e base
      X.fillStyle = "rgba(0,0,0,0.35)"; X.beginPath(); X.ellipse(p[0] + 2, p[1] + 0.5, 3.2, 1.1, 0, 0, Math.PI * 2); X.fill();
      // asta metallica cilindrica
      const ga = X.createLinearGradient(px - 1, 0, px + 1.2, 0); ga.addColorStop(0, "#6f747c"); ga.addColorStop(0.45, "#f2f4f7"); ga.addColorStop(1, "#5a5f67");
      X.strokeStyle = Math.abs(px - p[0]) > 1 ? "#c4c9d1" : ga;
      X.lineWidth = 1.5; X.beginPath(); X.moveTo(p[0], p[1]); X.lineTo(px, top); X.stroke();
      X.fillStyle = "#e8c45a"; X.beginPath(); X.arc(px + 0.05, top - 0.6, 1.4, 0, Math.PI * 2); X.fill();
    }
    for (const d of disegna) {
      const { img, fh, fw, alpha, x: px, y: top } = d;
      X.globalAlpha = alpha;
      // telo che sventola: strisce verticali spostate da un'onda che cresce allontanandosi dall'asta
      const x0 = px + 0.9, y0 = top + 0.6;
      if (onda || d.su) {
        const n = 7, sw = img.width / n, w = fw / n, fase = now / 420 + (d.id.charCodeAt(0) + d.id.charCodeAt(1)) * 0.7;
        for (let i = 0; i < n; i++) {
          const k = i / (n - 1), dy = Math.sin(fase - i * 0.9) * fh * 0.09 * k;
          X.drawImage(img, i * sw, 0, sw + 0.5, img.height, x0 + i * w, y0 + dy, w + 0.6, fh);
          const lum = Math.cos(fase - i * 0.9) * 0.16 * k;
          if (img.sagoma) continue; // le pieghe chiare/scure colorerebbero anche il vuoto della sagoma
          X.fillStyle = lum > 0 ? `rgba(255,255,255,${lum.toFixed(3)})` : `rgba(0,0,0,${(-lum).toFixed(3)})`;
          X.fillRect(x0 + i * w, y0 + dy, w + 0.6, fh);
        }
      } else X.drawImage(img, x0, y0, fw, fh);
      if (!img.sagoma) { X.strokeStyle = d.su ? "rgba(255,211,107,0.95)" : "rgba(0,0,0,0.35)"; X.lineWidth = d.su ? 1.2 : 0.5; X.strokeRect(x0, y0, fw, fh); }
      if (alpha >= 0.22) colpi.push([...d.box, d.id]);
    }
    X.restore();
    // bandiere ancora in arrivo: un nuovo disegno tra poco (una volta sola)
    if (manca && !miniTimer) miniTimer = setTimeout(() => { miniTimer = 0; render(); }, 600);
  }

  // satelliti e stazioni orbitali (web/js/tecnologie.js): in orbita intorno al globo, nascosti quando passano dietro.
  // Modellini disegnati una volta (corpo dorato, pannelli solari blu) e solo ruotati.
  let SAT = null, orb = { t: 0, l: [] };
  function modelliSat() {
    if (SAT) return SAT;
    const mk = (w, h, f) => { const c = document.createElement("canvas"); c.width = w * 4; c.height = h * 4; const x = c.getContext("2d"); x.scale(4, 4); f(x); return c; };
    const pannello = (x, px, py, w, h) => { const g = x.createLinearGradient(px, py, px, py + h); g.addColorStop(0, "#3b6fd0"); g.addColorStop(1, "#16336e"); x.fillStyle = g; x.fillRect(px, py, w, h); x.strokeStyle = "rgba(200,220,255,0.45)"; x.lineWidth = 0.15; x.beginPath(); for (let i = 1; i < w / 1.2; i++) { x.moveTo(px + i * 1.2, py); x.lineTo(px + i * 1.2, py + h); } x.moveTo(px, py + h / 2); x.lineTo(px + w, py + h / 2); x.stroke(); };
    SAT = {
      sat: mk(20, 6, (x) => { pannello(x, 0, 1.5, 7, 3); pannello(x, 13, 1.5, 7, 3); x.fillStyle = "#8a8f98"; x.fillRect(6.5, 2.8, 7, 0.4); const g = x.createLinearGradient(0, 1, 0, 5); g.addColorStop(0, "#f6dc8a"); g.addColorStop(1, "#a87a1e"); x.fillStyle = g; x.fillRect(8, 1, 4, 4); x.fillStyle = "#eee"; x.beginPath(); x.arc(10, 3, 0.9, 0, 7); x.fill(); }),
      stazione: mk(28, 16, (x) => { for (const [px, py] of [[0, 1], [0, 10], [19, 1], [19, 10]]) pannello(x, px, py, 9, 5); x.fillStyle = "#b9bec6"; x.fillRect(8.6, 7.4, 10.8, 1.2); x.fillRect(13.4, 2, 1.2, 12); const g = x.createLinearGradient(0, 5, 0, 11); g.addColorStop(0, "#ffffff"); g.addColorStop(1, "#9aa1ab"); x.fillStyle = g; x.fillRect(11, 5.5, 6, 5); }),
    };
    return SAT;
  }
  function satelliti(now) {
    if (!window.GD_TECH) return;
    if (now - orb.t > 2000) orb = { t: now, l: window.GD_TECH.orbite() };
    if (!orb.l.length) return;
    const M3 = modelliSat(), ruota = d3.geoRotation(rot), R = R0 * zoom, rad = Math.PI / 180;
    const pos = (o, t) => {
      const th = (o.fase + (t / 60000) * 360 * o.vel) * rad, i = o.inc * rad;
      const lat = Math.asin(Math.sin(i) * Math.sin(th)), lon = o.nodo * rad + Math.atan2(Math.cos(i) * Math.sin(th), Math.cos(th));
      const q = ruota([lon / rad, lat / rad]), l = q[0] * rad, f = q[1] * rad, k = R * (1 + o.alt);
      const x = Math.cos(f) * Math.sin(l), y = -Math.sin(f), z = Math.cos(f) * Math.cos(l);
      return { x: CX + k * x, y: CY + k * y, vis: z > 0 || (x * x + y * y) * (1 + o.alt) * (1 + o.alt) > 1 };
    };
    const sz = Math.max(9, Math.min(26, R * 0.03));
    for (const o of orb.l) {
      const a = pos(o, now);
      if (!a.vis) continue;
      // scia dell'orbita: arco corto e tenue dietro al satellite
      X.strokeStyle = "rgba(200,225,255,0.18)"; X.lineWidth = 0.8; X.beginPath(); X.moveTo(a.x, a.y);
      for (let j = 1; j <= 10; j++) { const b = pos(o, now - j * 900 / o.vel); if (!b.vis) break; X.lineTo(b.x, b.y); }
      X.stroke();
      const b = pos(o, now + 400), ang = Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2;
      const img = o.tipo === "stazione" ? M3.stazione : M3.sat, w = o.tipo === "stazione" ? sz * 1.6 : sz, h = (w * img.height) / img.width;
      X.save(); X.translate(a.x, a.y); X.rotate(ang); X.drawImage(img, -w / 2, -h / 2, w, h); X.restore();
      // riflesso del sole sui pannelli ogni tanto
      if (((now / 1000 + o.fase) % 7) < 0.12) { X.fillStyle = "rgba(255,255,255,0.9)"; X.beginPath(); X.arc(a.x, a.y, 2.2, 0, Math.PI * 2); X.fill(); }
    }
  }

  // gira il globo verso dei territori (battaglie, notizie, scheda dell'impero)
  function verso(ids, dur = 900, z) {
    return versoCoordinate((ids || []).map((id) => CEN[id]).filter(Boolean), dur, z);
  }
  function versoCoordinate(pts, dur, z) {
    if (!pts.length) return;
    const medio = d3.geoCentroid({ type: "MultiPoint", coordinates: pts });
    const c = Number.isFinite(medio[0]) ? medio : pts[0];
    let spread = 0;
    for (const p of pts) spread = Math.max(spread, d3.geoDistance(p, c));
    const z1 = z || Math.max(1, Math.min(4, 0.9 / Math.max(0.2, spread * 1.6)));
    const r1 = [-c[0], -c[1], 0];
    // giro più corto in longitudine
    let d0 = r1[0] - rot[0]; d0 = ((d0 + 540) % 360) - 180; r1[0] = rot[0] + d0;
    anim = { t0: performance.now(), dur: reduce ? 1 : dur, r0: rot.slice(), r1, z0: zoom, z1 };
    const rotazione = anim;
    lastTouch = performance.now();
    render();
    return () => anim !== rotazione;
  }

  function set(v) {
    on = !!v;
    if (M.mappaAlternativa) {
      M.mappaAlternativa.salva(on);
      const b = document.getElementById("bVista");
      if (b) titoloVista(b);
    } else try { localStorage.setItem(KEY, on ? "1" : "0"); } catch (e) { /* niente */ }
    for (const c of [cv, glc, bg]) if (c) c.style.display = on ? "block" : "none";
    if (!gl && glc) glc.style.display = "none";
    const b = document.getElementById("bGlobe");
    if (b) { b.setAttribute("aria-pressed", String(on)); b.classList.toggle("on", on); }
    if (on) { resize(); render(); }
    else M.render();
  }

  // aggancio alla mappa: stessi clic e passaggi del mouse della mappa piatta, e il globo segue le inquadrature
  const init0 = M.init;
  M.init = function (canvas, click, hov) {
    onClick = click; onHover = hov;
    init0.call(M, canvas, click, hov);
    // sfondo (stelle) → sfera (WebGL) → sopra (fronte, simboli; riceve i tocchi)
    bg = document.createElement("canvas");
    bg.style.cssText = "position:fixed;inset:0;width:100%;height:100%;display:none;pointer-events:none";
    cv = document.createElement("canvas");
    cv.id = "globo";
    cv.setAttribute("aria-label", "Globo con gli imperi");
    cv.style.cssText = "position:fixed;inset:0;width:100%;height:100%;display:none;touch-action:none;cursor:grab";
    const conGL = avviaGL();
    if (conGL) { BX = bg.getContext("2d"); canvas.after(bg); bg.after(glc); glc.after(cv); }
    else { bg = null; canvas.after(cv); }
    X = cv.getContext("2d");
    comandi();
    pulsantiZoom();
    let rs;
    window.addEventListener("resize", () => { clearTimeout(rs); rs = setTimeout(() => on && resize(), 120); });
    // nuova interfaccia (Andrea 17/11): solo il globo, la mappa piatta resta sotto come riserva
    if (M.mappaAlternativa) fisica = true;
    set(M.mappaAlternativa?.globo ?? true);
  };
  const focus0 = M.focus, render0 = M.render, home0 = M.home, spot0 = M.setSpot, setFight0 = M.setFight;
  M.setFight = function (f) { fronteLive = f; return setFight0.call(M, f); };
  const conquista0 = M.conquestFrom;
  M.conquestFrom = function (ids, prima, rettangoli, durata, scambio) {
    conquista0.call(M, ids, prima, rettangoli, durata);
    if (on && scambio) mostraConquista(ids, prima, scambio.origine, scambio.contro);
  };
  function zoomDominio(ids, opts) {
    const punti = ids.map((id) => CEN[id]).filter(Boolean);
    const [lon, lat] = d3.geoCentroid({ type: "MultiPoint", coordinates: punti });
    if (!Number.isFinite(lon)) return ZMIN;
    geo();
    const proj = d3.geoOrthographic().translate([0, 0]).scale(1).rotate([-lon, -lat]).clipAngle(90).precision(0.002);
    const forme = ids.map((id) => feats[id]).filter(Boolean);
    const [[x0, y0], [x1, y1]] = d3.geoPath(proj).bounds({ type: "FeatureCollection", features: forme });
    const cx = cxObiettivo(), cy = cyObiettivo();
    const fit = (spazio, bordo) => bordo > 0 ? Math.max(1, spazio - 16) / bordo : Infinity;
    const raggio = Math.min(fit(cx - (opts.left || 0), -x0), fit(w - cx, x1),
      fit(cy - (opts.top || 0), -y0), fit(h - cy - (opts.bottom || 0), y1));
    return Math.max(ZMIN, Math.min(opts.maxZoom || 14, raggio / (R0 * alza())));
  }

  M.focus = function (ids, dur, opts) {
    if (on) {
      const z = opts?.mantieniZoom ? zoom : opts?.dominio ? zoomDominio(ids, opts) : undefined;
      verso(ids, dur || 900, z);
    }
    return focus0.call(M, ids, dur, opts);
  };
  M.home = function (dur) { if (on) { anim = { t0: performance.now(), dur: dur || 900, r0: rot.slice(), r1: [rot[0], -20, 0], z0: zoom, z1: 1 }; render(); } return home0.call(M, dur); };
  // con il globo acceso la mappa piatta (nascosta sotto) non si ridisegna: niente lavoro inutile 25 volte al secondo
  M.render = function () { if (on && gl) { render(); return; } render0.call(M); if (on) render(); };
  if (spot0) M.setSpot = function (o, id) {
    spot = o ?? null;
    spotTerritorio = id ?? null;
    if (on) render();
    return spot0.call(M, o);
  };

  // pulsante 🌍 accanto alle tratte e tasto G
  function pulsante() {
    const r = document.getElementById("bRoutes");
    if (!r || document.getElementById("bGlobe")) return;
    const b = document.createElement("button");
    b.type = "button"; b.id = "bGlobe"; b.className = "mono"; b.textContent = "🌍";
    let en = false;
    try { en = (localStorage.getItem("alea.lang") || (/^it\b/i.test(navigator.language || "") ? "it" : "en")) === "en"; } catch (e) { /* niente */ }
    b.title = en ? "Globe (G)" : "Globo (G)"; b.setAttribute("aria-label", en ? "Globe view" : "Vista globo"); b.setAttribute("aria-pressed", String(on));
    b.onclick = () => set(!on);
    r.after(b);
  }
  // pulsante 🌍 e tasto G tolti con la nuova interfaccia (solo globo); pulsante() resta per un eventuale ritorno della mappa piatta
  void pulsante;

  window.GD_GLOBO = { spriteAereo, set, evidenziaNotizia, get on() { return on; }, verso, versoCoordinate,
    gira: (ids, dur) => verso(ids, dur, zoom), seguiVolo, anteprimaFronti, livello: (k) => livelli[k] !== false, accendi: (k, v = true) => { if (k in livelli) { livelli[k] = !!v; render(); } }, get gl() { return !!gl; } };
})();
