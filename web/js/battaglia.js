// Effetti delle battaglie sul globo (Andrea 17/11: "le animazioni durante le battaglie, la sensazione del casino"):
// lampi d'artiglieria dal territorio che attacca a quello che difende, crateri di luce, fumo nel vento, un'armata di
// carri armati e caccia che avanza (e ripiega se respinta), fuoco sui territori conquistati, esplosione e tremolio quando cade un impero.
//
// Leggero per ogni PC (Andrea: "accessibile a tutti"): particelle in un vettore a dimensione fissa, immagini sfumate
// disegnate una volta e poi solo copiate (niente shadowBlur), si disegna solo quello che è sul lato visibile del globo.
// La qualità si regola da sola: se i fotogrammi rallentano si dimezzano le particelle, se c'è margine si risale.
// Chi ha chiesto meno animazioni sul dispositivo vede solo il fronte che pulsa.
// Missili (Andrea 22/11: "molto più veri missili e le varie animazioni annesse"): razzi veri (corpo, ogiva, fiamma
// dell'ugello) su traiettoria balistica con scia di fumo che si allarga e svanisce; impatto con lampo, onda d'urto,
// detriti, fuoco e fumo; intercettazione in volo con il razzo della contraerea; testata nucleare che vola e poi il fungo.
// API: GD_FX.inizio(a, d) · GD_FX.esito({ taken, vinto, elim, a, d }) · GD_FX.stop() · GD_FX.draw(X, P, now, R) · GD_FX.attivo()
//      GD_FX.lancio(da, a, "missile" | "nucleare", colpito) · GD_FX.nucleare(id)
(function () {
  "use strict";
  const CEN = window.GD_CENTRI || {};
  const reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a);

  // ---- qualità automatica: 2 alta, 1 media, 0 bassa ----
  let Q = (navigator.hardwareConcurrency || 4) <= 2 ? 0 : 1, lento = 0, svelto = 0;
  const MAXP = [50, 90, 140];
  const RITMO = [650, 520, 440]; // millisecondi tra un colpo e l'altro (Andrea 18/11: "troppi missili, diventa un mappazzone")

  // ---- immagini sfumate (una volta sola) ----
  function bolla(r, stops) {
    const c = document.createElement("canvas"); c.width = c.height = r * 2;
    const x = c.getContext("2d"), g = x.createRadialGradient(r, r, 0, r, r, r);
    for (const [o, col] of stops) g.addColorStop(o, col);
    x.fillStyle = g; x.fillRect(0, 0, r * 2, r * 2);
    return c;
  }
  let IMG = null;
  function immagini() {
    if (IMG) return IMG;
    IMG = {
      lampo: bolla(32, [[0, "rgba(255,255,230,1)"], [0.25, "rgba(255,210,120,0.9)"], [0.6, "rgba(255,110,40,0.35)"], [1, "rgba(255,80,20,0)"]]),
      fuoco: bolla(24, [[0, "rgba(255,240,170,1)"], [0.35, "rgba(255,150,40,0.85)"], [0.75, "rgba(220,60,20,0.35)"], [1, "rgba(160,30,10,0)"]]),
      fumo: bolla(32, [[0, "rgba(70,70,78,0.55)"], [0.6, "rgba(60,60,66,0.28)"], [1, "rgba(50,50,56,0)"]]),
      fumoChiaro: bolla(32, [[0, "rgba(190,185,175,0.45)"], [0.6, "rgba(160,155,150,0.2)"], [1, "rgba(140,140,140,0)"]]),
      fiamma: bolla(16, [[0, "rgba(255,255,240,1)"], [0.3, "rgba(255,220,120,0.95)"], [0.65, "rgba(255,120,30,0.45)"], [1, "rgba(255,60,10,0)"]]),
      razzo: razzo(),
      scafoA: scafo("#5a6338", "#3c4224"), torrettaA: torretta("#626b3e", "#3c4224"),
      scafoD: scafo("#8a7f62", "#5c5340"), torrettaD: torretta("#968b6c", "#5c5340"),
      jet: jet(false), jetOmbra: jet(true),
      relitto: scafo("#2a2823", "#121110"), relittoT: torretta("#33302a", "#121110"),
    };
    return IMG;
  }
  // razzo visto di lato, muso a destra (unità 24×6, disegnato a 4x): corpo metallico cilindrico, ogiva rossa, alette, ugello
  function razzo() {
    const c = document.createElement("canvas"); c.width = 96; c.height = 24;
    const x = c.getContext("2d"); x.scale(4, 4);
    const g = x.createLinearGradient(0, 1.8, 0, 4.2); g.addColorStop(0, "#8d96a1"); g.addColorStop(0.35, "#ffffff"); g.addColorStop(0.7, "#cfd5dc"); g.addColorStop(1, "#5d6570");
    x.fillStyle = g; x.fillRect(3, 1.8, 15, 2.4);
    x.fillStyle = "rgba(40,45,55,0.35)"; x.fillRect(9, 1.8, 0.3, 2.4); x.fillRect(14, 1.8, 0.3, 2.4);
    const o = x.createLinearGradient(0, 1.8, 0, 4.2); o.addColorStop(0, "#8a2a22"); o.addColorStop(0.35, "#e0574a"); o.addColorStop(1, "#6e1f19");
    x.fillStyle = o; x.beginPath(); x.moveTo(18, 1.8); x.quadraticCurveTo(23.6, 2.3, 23.8, 3); x.quadraticCurveTo(23.6, 3.7, 18, 4.2); x.closePath(); x.fill();
    x.fillStyle = "#3a414c"; x.beginPath(); x.moveTo(3, 1.8); x.lineTo(0.8, 0.2); x.lineTo(2.2, 0.2); x.lineTo(6, 1.8); x.closePath(); x.moveTo(3, 4.2); x.lineTo(0.8, 5.8); x.lineTo(2.2, 5.8); x.lineTo(6, 4.2); x.closePath(); x.fill();
    x.fillStyle = "#1f242b"; x.fillRect(2.2, 2.1, 0.9, 1.8);
    return c;
  }

  // carro armato visto dall'alto, muso a destra (unità 16×10, centro = perno della torretta): cingoli, scafo, griglie
  // del motore dietro. Colori veri: verde oliva (chi attacca), sabbia (chi difende)
  function scafo(col, scuro) {
    const c = document.createElement("canvas"); c.width = 64; c.height = 40;
    const x = c.getContext("2d"); x.scale(4, 4);
    x.fillStyle = "#26261f"; x.fillRect(0.6, 0.6, 14.8, 2.2); x.fillRect(0.6, 7.2, 14.8, 2.2);
    x.fillStyle = "rgba(255,255,255,0.12)"; for (let i = 1.2; i < 15; i += 1.1) { x.fillRect(i, 0.6, 0.35, 2.2); x.fillRect(i, 7.2, 0.35, 2.2); }
    const g = x.createLinearGradient(0, 2.4, 0, 7.6); g.addColorStop(0, scuro); g.addColorStop(0.3, col); g.addColorStop(0.7, col); g.addColorStop(1, scuro);
    x.fillStyle = g; x.beginPath(); x.moveTo(1.4, 2.3); x.lineTo(14.2, 2.3); x.lineTo(15.4, 3.6); x.lineTo(15.4, 6.4); x.lineTo(14.2, 7.7); x.lineTo(1.4, 7.7); x.closePath(); x.fill();
    x.fillStyle = "rgba(0,0,0,0.3)"; for (let i = 0; i < 4; i++) x.fillRect(1.9 + i * 0.8, 3.2, 0.4, 3.6);
    return c;
  }
  function torretta(col, scuro) {
    const c = document.createElement("canvas"); c.width = 64; c.height = 40;
    const x = c.getContext("2d"); x.scale(4, 4);
    x.fillStyle = scuro; x.fillRect(9, 4.55, 6.8, 0.9); x.fillRect(14.6, 4.3, 1.2, 1.4);
    const g = x.createRadialGradient(7.4, 4.3, 0.3, 8, 5, 3.4); g.addColorStop(0, col); g.addColorStop(1, scuro);
    x.fillStyle = g; x.beginPath(); x.moveTo(5, 3.1); x.lineTo(9, 2.8); x.lineTo(10.4, 4); x.lineTo(10.4, 6); x.lineTo(9, 7.2); x.lineTo(5, 6.9); x.closePath(); x.fill();
    x.fillStyle = "rgba(0,0,0,0.45)"; x.beginPath(); x.arc(6.8, 4, 0.7, 0, TAU); x.fill();
    return c;
  }
  // caccia visto dall'alto, muso a destra (unità 20×16): ala a delta, derive, abitacolo; ombra = sagoma nera
  function jet(ombra) {
    const c = document.createElement("canvas"); c.width = 80; c.height = 64;
    const x = c.getContext("2d"); x.scale(4, 4);
    const g = x.createLinearGradient(0, 4, 0, 12); g.addColorStop(0, "#6f7780"); g.addColorStop(0.5, "#aab2ba"); g.addColorStop(1, "#6f7780");
    x.fillStyle = ombra ? "#000" : g;
    x.beginPath(); x.moveTo(19.5, 8); x.lineTo(16, 7.1); x.lineTo(12, 7); x.lineTo(7, 1.2); x.lineTo(5, 1.2); x.lineTo(6.5, 7); x.lineTo(3.4, 7.1); x.lineTo(1.6, 4.4); x.lineTo(0.6, 4.4); x.lineTo(1.2, 7.4); x.lineTo(1.2, 8.6); x.lineTo(0.6, 11.6); x.lineTo(1.6, 11.6); x.lineTo(3.4, 8.9); x.lineTo(6.5, 9); x.lineTo(5, 14.8); x.lineTo(7, 14.8); x.lineTo(12, 9); x.lineTo(16, 8.9); x.closePath(); x.fill();
    if (!ombra) { x.fillStyle = "#1d2a38"; x.beginPath(); x.ellipse(14.8, 8, 1.8, 0.55, 0, 0, TAU); x.fill(); x.fillStyle = "rgba(0,0,0,0.25)"; x.fillRect(1.2, 7.6, 13, 0.8); }
    return c;
  }

  // ---- particelle: { k, ll, ox, oy, vx, vy, t0, vita, s, ... } ----
  let P = [], fronte = null, fuochi = [], fine = 0, scossa = null, ultimoColpo = 0, dirTruppe = 1, esitoT = 0;
  const llDi = (id) => CEN[id] || null;
  const deltaLon = (a, b) => (b - a + 540) % 360 - 180;
  const fronti = new Map(), coste = new Map();
  let geometrie;
  function campioniCosta(id, topo) {
    if (coste.has(id)) return coste.get(id);
    const punti = window.topojson.mesh(topo, topo.objects.countries, (a, b) => a === b && a.id === id).coordinates.flat();
    const passo = Math.max(1, Math.ceil(punti.length / 500));
    const campioni = punti.filter((_, i) => i % passo === 0);
    coste.set(id, campioni);
    return campioni;
  }
  function puntiConfine(a, d) {
    const topo = window.GEO_DATA?.topology, tj = window.topojson, d3 = window.d3;
    if (!topo || !tj || !d3) return [llDi(a), llDi(d)];
    const key = a < d ? a + "|" + d : d + "|" + a;
    if (!fronti.has(key)) {
      const [x, y] = key.split("|");
      geometrie ||= new Map(tj.feature(topo, topo.objects.countries).features.map((f) => [f.id, f]));
      const confini = tj.mesh(topo, topo.objects.countries, (p, q) =>
        (p.id === x && q.id === y) || (p.id === y && q.id === x)).coordinates;
      let punti = null;
      if (confini.length) {
        const lunghezza = (coordinates) => d3.geoLength({ type: "LineString", coordinates });
        const linea = confini.reduce((b, l) => lunghezza(l) > lunghezza(b) ? l : b);
        const meta = lunghezza(linea) / 2;
        let percorsa = 0;
        for (let i = 1; i < linea.length; i++) {
          const p = linea[i - 1], q = linea[i], s = d3.geoDistance(p, q);
          if (!s || percorsa + s < meta) { percorsa += s; continue; }
          const c = d3.geoInterpolate(p, q)((meta - percorsa) / s);
          const fattore = Math.max(0.1, Math.cos(c[1] * Math.PI / 180));
          const dx = deltaLon(p[0], q[0]) * fattore, dy = q[1] - p[1], len = Math.hypot(dx, dy) || 1;
          const dentro = (id) => {
            for (const distanza of [0.35, 0.18, 0.08, 0.03, 0.008]) for (const lato of [1, -1]) {
              const lon = c[0] - lato * distanza * dy / (len * fattore);
              const punto = [((lon + 540) % 360) - 180, c[1] + lato * distanza * dx / len];
              if (d3.geoContains(geometrie.get(id), punto)) return punto;
            }
            return c;
          };
          punti = [dentro(x), dentro(y)];
          break;
        }
      }
      if (!punti) {
        let distanza = Infinity;
        for (const p of campioniCosta(x, topo)) for (const q of campioniCosta(y, topo)) {
          const s = d3.geoDistance(p, q);
          if (s < distanza) { distanza = s; punti = [p, q]; }
        }
      }
      if (fronti.size >= 240) fronti.delete(fronti.keys().next().value);
      fronti.set(key, punti || [llDi(x), llDi(y)]);
    }
    const [p, q] = fronti.get(key);
    return a < d ? [p, q] : [q, p];
  }
  const vicino = (ll, r) => [ll[0] + rnd(-r, r), ll[1] + rnd(-r, r) * 0.7];
  function aggiungi(p) { if (P.length >= MAXP[Q]) P.shift(); P.push(p); }

  function colpo(now, daDifesa) {
    const f = fronte, r = f.r;
    const da = vicino(daDifesa ? f.d : f.a, r * 0.7), a = vicino(daDifesa ? f.a : f.d, r);
    aggiungi({ k: "razzo", tipo: "art", da, a, gi: interp(da, a), t0: now, vita: rnd(750, 1100), h: rnd(30, 60), dif: daDifesa, fine: 1 });
  }
  function impatto(ll, now, forza) {
    aggiungi({ k: "lampo", ll, t0: now, vita: 260, s: 16 * forza });
    const n = Q === 0 ? 2 : Q === 1 ? 3 : 4;
    for (let i = 0; i < n * forza; i++) { const ang = rnd(0, TAU), v = rnd(20, 55) * forza; aggiungi({ k: "scintilla", ll, ox: 0, oy: 0, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v - 40, t0: now, vita: rnd(350, 650) }); }
    aggiungi({ k: "fumo", ll, ox: rnd(-4, 4), oy: 0, t0: now, vita: rnd(2200, 3400), s: rnd(9, 14) * forza, chiaro: false });
  }
  const interp = (a, b) => (window.d3 && d3.geoInterpolate ? d3.geoInterpolate(a, b) : (e) => [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e]);
  const gradi = (a, b) => (window.d3 && d3.geoDistance ? (d3.geoDistance(a, b) * 180) / Math.PI : Math.hypot(a[0] - b[0], a[1] - b[1]));
  // impatto di un missile vero: lampo forte, onda d'urto, detriti, fuoco che resta un po', fumo nero che sale.
  // alt > 0: esplosione in volo (abbattuto), senza onda né fuoco a terra
  function impattoGrande(ll, now, alt) {
    aggiungi({ k: "lampo", ll, t0: now, vita: 420, s: 42, alt });
    if (alt) {
      for (let i = 0; i < 10; i++) { const ang = rnd(0, TAU), v = rnd(40, 110); aggiungi({ k: "scintilla", ll, alt, ox: 0, oy: 0, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v - 20, t0: now, vita: rnd(500, 900) }); }
      aggiungi({ k: "fumo", ll, alt, ox: 0, oy: 0, t0: now + 80, vita: 2600, s: 12, chiaro: true });
      return;
    }
    aggiungi({ k: "onda", ll, t0: now, vita: 900, r: 34 });
    for (let i = 0; i < 14; i++) { const ang = rnd(0, TAU), v = rnd(40, 120); aggiungi({ k: "scintilla", ll, ox: 0, oy: 0, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v - 70, t0: now, vita: rnd(600, 1100) }); }
    for (let i = 0; i < 3; i++) aggiungi({ k: "fumo", ll: vicino(ll, 0.15), ox: rnd(-3, 3), oy: 0, t0: now + i * 160, vita: rnd(3600, 4800), s: rnd(14, 20), chiaro: false });
    fuochi.push({ ll, t0: now, vita: 4200 });
    if (!reduce) scossa = { t0: now, vita: 380 };
  }

  // ---- armata (Andrea 23/11: "al posto delle frecce un'armata, carri armati e jet; avanzamento reale, non tutti in un
  // punto e verso la stessa direzione; dinamici"). Carri sparsi su un fronte largo, ognuno con la sua strada curva, la sua
  // velocità e le sue soste (avanzano a sbalzi, si fermano a sparare, alzano polvere), torretta che punta il bersaglio;
  // pochi carri della difesa fermi davanti al territorio che rispondono al fuoco; caccia che passano in quota con l'ombra
  // a terra e ogni tanto colpiscono. Respinti: i carri fanno dietrofront. Territorio preso: saltano i carri della difesa.
  let armata = null;
  // Rifatta il 23/11 (Andrea: "animazione dei carri e jet pessima; il vincitore sembra che perda perché esplode di più e
  // il perdente avanza"). L'esito dello scontro è già noto quando parte (sito.js lo passa a inizio): la scena lo racconta.
  // Chi vince domina il fuoco e distrugge i mezzi dell'altro uno alla volta (relitti che bruciano); chi perde avanza
  // a fatica, si ferma prima e perde carri; all'esito chi attacca e vince sfonda, chi attacca e perde ripiega e la difesa
  // contrattacca. I caccia sono di chi vince e fanno picchiate di bombardamento sul nemico (file di esplosioni).
  const bez = (u, t) => { const k = 1 - t; return [k * k * u.S[0] + 2 * k * t * u.M[0] + t * t * u.E[0], k * k * u.S[1] + 2 * k * t * u.M[1] + t * t * u.E[1]]; };
  const angVerso = (a, b, f) => { let d = b - a; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; return a + d * f; };
  function creaArmata(a, d, r, now, vinceA) {
    const dx = d[0] - a[0], dy = d[1] - a[1], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, px = -uy, py = ux;
    const lar = Math.max(0.3, Math.min(1.8, r * 1.1)), pt = (b, f, l) => [b[0] + ux * f + px * l, b[1] + uy * f + py * l];
    const nT = [3, 5, 6][Q], nD = [2, 3, 4][Q], nJ = [1, 2, 2][Q], carri = [], difesa = [], jet = [];
    for (let i = 0; i < nT; i++) {
      // in linea, distanziati, ognuno con la sua strada leggermente curva
      const l = ((i + 0.5) / nT - 0.5) * 2 * lar + rnd(-0.08, 0.08) * lar;
      const S = pt(a, -rnd(0, 0.25) * lar, l), E = pt(d, rnd(-0.4, -0.05) * lar, l * 0.7 + rnd(-0.12, 0.12) * lar);
      const M = [(S[0] + E[0]) / 2 + px * rnd(-0.35, 0.35) * lar, (S[1] + E[1]) / 2 + py * rnd(-0.35, 0.35) * lar];
      const lim = vinceA === false ? rnd(0.4, 0.58) : rnd(0.7, 0.85);
      carri.push({ S, M, E, p: -rnd(0, 0.12), v: 1 / rnd(10000, 14000), per: rnd(1400, 2400), fase: rnd(0, TAU), ang: null, tor: null, prossimo: now + rnd(1200, 3000), sosta: 0, lampo: 0, rinc: 0, lim, morto: 0 });
    }
    for (let i = 0; i < nD; i++) {
      const l = ((i + 0.5) / nD - 0.5) * 1.6 * lar + rnd(-0.08, 0.08) * lar, ll = pt(d, -rnd(0.05, 0.25) * lar, l);
      difesa.push({ ll, base: ll, ang: null, tor: null, prossimo: now + rnd(1400, 3200), lampo: 0, rinc: 0, fase: rnd(0, TAU), morto: 0 });
    }
    // perdite durante lo scontro: le subisce chi perderà (una alla volta, tra il 4° e il 9° secondo)
    const vittime = vinceA === true ? difesa.slice(0, Math.max(1, nD - 1)) : vinceA === false ? carri.slice().sort(() => Math.random() - 0.5).slice(0, Math.min(2, nT - 1)) : [];
    vittime.forEach((u, k) => { u.morto = now + 3800 + k * rnd(1200, 2200) + rnd(0, 800); });
    for (let i = 0; i < nJ; i++) jet.push({ t0: now + 1500 + i * rnd(1800, 2800), dur: 0, daA: vinceA ?? (i % 2 === 0) });
    return { a, d, lar, ux, uy, px, py, pt, carri, difesa, jet, t0: now, ult: now, vinceA };
  }
  function passaggio(j, A, now) {
    // picchiata: i caccia di chi vince entrano dalle proprie retrovie, scendono sul nemico, sganciano e risalgono
    const daA = j.daA, base = daA ? A.a : A.d, bers = daA ? A.d : A.a, s = daA ? 1 : -1;
    const l = rnd(-0.7, 0.7) * A.lar, S = A.pt(base, -s * rnd(1.4, 2.2) * A.lar, l), E = A.pt(bers, s * rnd(1.4, 2.2) * A.lar, l * rnd(-0.5, 0.5));
    j.S = S; j.E = E; j.M = [(S[0] + E[0]) / 2 + A.px * rnd(-0.6, 0.6) * A.lar, (S[1] + E[1]) / 2 + A.py * rnd(-0.6, 0.6) * A.lar];
    j.t0 = now; j.dur = rnd(4200, 5600); j.bombe = 0; j.bers = bers;
  }
  function spara(da, a, now) { aggiungi({ k: "traccia", da, a, t0: now, vita: rnd(180, 260) }); }
  function carro(X, IM, q, u, Lc, sc, difesa, now) {
    X.save(); X.translate(q[0], q[1]);
    X.fillStyle = "rgba(0,0,0,0.28)"; X.beginPath(); X.ellipse(0.6 * sc, 0.9 * sc, Lc * 0.48, Lc * 0.28, u.ang, 0, TAU); X.fill();
    const rinc = now - u.rinc < 160 ? (1 - (now - u.rinc) / 160) * Lc * 0.06 : 0; // rinculo allo sparo
    X.rotate(u.ang); X.translate(-rinc * 0.4, 0); X.drawImage(difesa ? IM.scafoD : IM.scafoA, -Lc / 2, -Lc * 0.3125, Lc, Lc * 0.625);
    X.rotate(u.tor - u.ang); X.translate(-rinc, 0); X.drawImage(difesa ? IM.torrettaD : IM.torrettaA, -Lc / 2, -Lc * 0.3125, Lc, Lc * 0.625);
    if (now - u.lampo < 80) { X.globalCompositeOperation = "lighter"; const s = 3.5 * sc; X.drawImage(IM.lampo, Lc * 0.5 - s, -s, s * 2, s * 2); }
    X.restore();
  }
  // relitto: scafo annerito, torretta di traverso, fuoco che tremola e fumo
  function relitto(X, IM, q, u, Lc, sc, now) {
    X.save(); X.translate(q[0], q[1]); X.rotate(u.ang || 0);
    X.drawImage(IM.relitto, -Lc / 2, -Lc * 0.3125, Lc, Lc * 0.625);
    X.rotate(0.9); X.globalAlpha *= 0.85; X.drawImage(IM.relittoT, -Lc / 2 + Lc * 0.15, -Lc * 0.3125 + Lc * 0.1, Lc, Lc * 0.625);
    X.restore();
    const f = 0.6 + 0.4 * Math.sin(now / 90 + (u.fase || 0) * 5);
    X.save(); X.globalCompositeOperation = "lighter"; X.globalAlpha *= 0.8 * f; const s = 3.2 * sc; X.drawImage(IM.fuoco, q[0] - s, q[1] - s * 1.6, s * 2, s * 2.4); X.restore();
    if (Math.random() < 0.04 * (Q + 1)) aggiungi({ k: "fumo", ll: u.llMorto, ox: rnd(-1, 1), oy: 0, t0: now, vita: rnd(2200, 3200), s: rnd(5, 8), chiaro: false });
  }
  function disegnaArmata(X, Pf, now, sc, IM) {
    const A = armata, dt = Math.min(80, now - A.ult); A.ult = now;
    const svanisce = fine ? Math.max(0, Math.min(1, (fine - now) / 1400)) : 1, alpha = Math.min(1, (now - A.t0) / 600) * svanisce;
    if (alpha <= 0) return;
    const respinti = esitoT && dirTruppe < 0, presi = esitoT && dirTruppe > 0, parita = esitoT && dirTruppe === 0;
    const vivo = (u) => !u.morto || now < u.morto;
    const vivi = A.difesa.filter(vivo), Lc = 9 * sc;
    // morte di un mezzo all'ora stabilita: esplosione, poi relitto
    const muore = (u, ll) => { if (u.morto && now >= u.morto && !u.esploso) { u.esploso = true; u.llMorto = ll; impatto(ll, now, 1.15); aggiungi({ k: "onda", ll, t0: now, vita: 700, r: 16 }); } };
    X.save(); X.globalAlpha = alpha;
    // carri di chi attacca
    A.carri.forEach((u, i) => {
      if (u.esploso) { const q = Pf(u.llMorto); if (q) relitto(X, IM, q, u, Lc, sc, now); return; }
      const fermo = now < u.sosta;
      const mossa = fermo ? 0 : Math.max(0, Math.min(1, 0.55 + Math.sin(now / u.per + u.fase) * 0.6));
      if (respinti) u.p = Math.max(-0.2, u.p - u.v * dt * 1.4);
      else if (!parita) u.p = Math.min(presi ? 1 : u.lim, u.p + u.v * dt * mossa);
      if (u.p < 0) return;
      const ll = bez(u, u.p), q = Pf(ll), q2 = Pf(bez(u, Math.min(1, u.p + 0.01)));
      if (!q || !q2) return;
      if (u.morto && now >= u.morto) { u.ang = u.ang == null ? 0 : u.ang; muore(u, ll); return; }
      let ang = Math.atan2(q2[1] - q[1], q2[0] - q[0]); if (respinti) ang += Math.PI;
      u.ang = u.ang == null ? ang : angVerso(u.ang, ang, 0.05);
      const b = vivi.length ? vivi[(i + Math.floor(now / 4000)) % vivi.length].ll : A.d, qb = Pf(b);
      const at = qb ? Math.atan2(qb[1] - q[1], qb[0] - q[0]) : u.ang;
      u.tor = u.tor == null ? at : angVerso(u.tor, respinti ? u.ang : at, 0.05);
      // polvere solo quando si muove davvero
      if (mossa > 0.35 || respinti) for (let k = 1; k <= 3; k++) { const qd = Pf(bez(u, Math.max(0, u.p - (respinti ? -0.01 : 0.01) * k))); if (!qd) continue; const s = (2.2 + k * 1.2) * sc; X.globalAlpha = alpha * (0.26 - k * 0.07); X.drawImage(IM.fumoChiaro, qd[0] - s, qd[1] - s, s * 2, s * 2); }
      X.globalAlpha = alpha;
      carro(X, IM, q, u, Lc, sc, false, now);
      // sparo da fermo: sosta breve, lampo, rinculo, tracciante (chi perde spara meno)
      const ritmo = A.vinceA === false ? [2600, 4600] : [1500, 3000];
      if (!esitoT && now > u.prossimo && u.p > 0.1) { u.prossimo = now + rnd(ritmo[0], ritmo[1]); u.sosta = now + rnd(500, 1000); u.lampo = u.rinc = now; spara(ll, vicino(b, 0.05), now); }
    });
    // difesa: ferma (piccoli spostamenti), ruota verso i carri e risponde; contrattacca se respinge l'attacco
    const visti = A.carri.filter((c) => c.p > 0.05 && !c.esploso);
    for (const u of A.difesa) {
      if (u.esploso) { const q = Pf(u.llMorto); if (q) relitto(X, IM, q, u, Lc, sc, now); continue; }
      if (presi && !u.morto) u.morto = now + rnd(0, 1100);
      const avanti = respinti ? Math.min(0.35, (now - esitoT) / 9000) * A.lar : 0;
      const o = Math.sin(now / 2600 + u.fase) * 0.035 * A.lar, ll = [u.base[0] + A.px * o - A.ux * avanti, u.base[1] + A.py * o - A.uy * avanti]; u.ll = ll;
      const q = Pf(ll); if (!q) continue;
      if (u.morto && now >= u.morto) { muore(u, ll); continue; }
      const c = visti.length ? visti[Math.floor(now / 3000 + u.fase * 3) % visti.length] : null, bersaglio = c ? bez(c, c.p) : A.a, qb = Pf(bersaglio);
      const at = qb ? Math.atan2(qb[1] - q[1], qb[0] - q[0]) : 0;
      if (u.ang == null) u.ang = at;
      if (respinti) u.ang = angVerso(u.ang, at, 0.03);
      u.tor = u.tor == null ? at : angVerso(u.tor, at, 0.05);
      carro(X, IM, q, u, Lc, sc, true, now);
      const ritmo = A.vinceA === true ? [3200, 5200] : [1600, 3000];
      if (c && !esitoT && now > u.prossimo) { u.prossimo = now + rnd(ritmo[0], ritmo[1]); u.lampo = u.rinc = now; spara(ll, vicino(bersaglio, 0.05), now); }
    }
    // caccia di chi vince: picchiata sul nemico con una fila di bombe, poi risalgono
    const Lj = 12 * sc;
    for (const j of A.jet) {
      if (now < j.t0) continue;
      if (!j.dur || now > j.t0 + j.dur) { if (!esitoT) passaggio(j, A, now + rnd(600, 2400)); continue; }
      const e = (now - j.t0) / j.dur, ll = bez(j, e), q = Pf(ll), q2 = Pf(bez(j, Math.min(1, e + 0.01)));
      if (!q || !q2) continue;
      // quota: alta all'ingresso, bassa sul bersaglio (picchiata), di nuovo alta all'uscita
      const giu = Math.exp(-Math.pow((e - 0.5) / 0.16, 2)), H = (26 - 16 * giu) * sc, fa = Math.min(1, e * 8, (1 - e) * 8);
      const ang = Math.atan2(q2[1] - q[1], q2[0] - q[0]);
      X.globalAlpha = alpha * fa * (0.18 + 0.2 * giu); X.save(); X.translate(q[0] + H * 0.25, q[1] + H * 0.35); X.rotate(ang); X.drawImage(IM.jetOmbra, -Lj / 2, -Lj * 0.4, Lj, Lj * 0.8); X.restore();
      X.globalAlpha = alpha * fa; X.save(); X.translate(q[0], q[1] - H * 0.5); X.rotate(ang);
      X.globalCompositeOperation = "lighter"; const fl = Lj * rnd(0.22, 0.34); X.drawImage(IM.fiamma, -Lj / 2 - fl * 0.8, -fl * 0.3, fl, fl * 0.6); X.globalCompositeOperation = "source-over";
      X.drawImage(IM.jet, -Lj / 2, -Lj * 0.4, Lj, Lj * 0.8); X.restore();
      // sgancio: 4 bombe nel tratto più basso, esplosioni in fila sotto la rotta
      if (!esitoT && j.bombe < 4 && e > 0.44 + j.bombe * 0.035) { j.bombe++; const g = bez(j, Math.min(1, e + 0.03)); impatto(vicino(g, 0.04), now + 350, 0.75); }
    }
    X.restore();
  }

  const FX = {
    attivo: () => !!(fronte || P.length || fuochi.length || scossa),
    puntiConfine,
    inizio(a, d, opz) {
      const [la, difesa] = puntiConfine(a, d);
      if (!la || !difesa) { fronte = null; armata = null; return; }
      const ld = [la[0] + deltaLon(la[0], difesa[0]), difesa[1]];
      const dist = Math.hypot(la[0] - ld[0], la[1] - ld[1]);
      fronte = { a: la, d: ld, r: Math.max(0.35, Math.min(2.2, dist * 0.35)), t0: performance.now() };
      fuochi = []; dirTruppe = 1; esitoT = 0; ultimoColpo = 0; fine = 0; // fine = 0: lo spegnimento dello scontro prima non vale più
      fronte.vinceA = opz && typeof opz.vinceA === "boolean" ? opz.vinceA : null;
      armata = reduce ? null : creaArmata(la, ld, fronte.r, performance.now(), fronte.vinceA);
      FX.colpi = 0;
    },
    esito(o) {
      if (!fronte) return;
      const now = performance.now();
      esitoT = now;
      // fuoco sui territori passati di mano (sono sempre di chi perde), poi si spegne mentre arriva la nuova bandiera
      for (const id of (o.taken || []).slice(0, 10)) { const ll = llDi(id); if (ll) fuochi.push({ ll, t0: now, vita: 2600 }); }
      // chi ha vinto lo dice "vinto" (il difensore che respinge l'attacco può prendere il territorio da cui partiva: prima
      // l'animazione lo scambiava per una vittoria di chi attaccava, Andrea 23/11)
      dirTruppe = o.vinto === null ? 0 : typeof o.vinto === "boolean" ? (o.vinto ? 1 : -1) : o.taken?.length ? 1 : -1;
      if (o.elim) {
        const c = llDi(o.taken && o.taken[0]) || fronte.d;
        impatto(c, now, 2.4); impatto(vicino(c, 0.6), now + 120, 1.6);
        if (!reduce) scossa = { t0: now, vita: 700 };
      }
      fine = now + 3200;
    },
    stop() { fine = performance.now() + 1200; },
    // attacco nucleare: lampo enorme, onda d'urto, colonna di fumo che sale e si allarga a fungo, tremolio lungo
    // missile o testata da un territorio a un altro (da null: da fuori campo); colpito false = abbattuto in volo
    lancio(da, a, tipo, colpito) {
      const la = llDi(a); if (!la) return;
      const now = performance.now(), nuke = tipo === "nucleare";
      let ld = da && llDi(da);
      if (!ld || gradi(ld, la) < 1) ld = [la[0] - rnd(18, 28), Math.max(-70, Math.min(70, la[1] + rnd(-10, 10)))]; // da lontano
      if (reduce) { if (colpito) { if (nuke) FX.nucleare(a); else impattoGrande(la, now); } return; }
      const d = gradi(ld, la), vita = Math.max(1600, Math.min(3600, 1100 + d * 45)) * (nuke ? 1.25 : 1), h = Math.max(40, Math.min(120, 20 + d * 3));
      const fine = colpito ? 1 : 0.74;
      aggiungi({ k: "razzo", tipo: nuke ? "nuke" : "bal", da: ld, a: la, gi: interp(ld, la), t0: now, vita, h, fine, idA: a });
      if (!colpito) {
        // il razzo della contraerea parte dal bersaglio e arriva all'incontro insieme al missile
        const m = interp(ld, la)(fine), hm = h * 4 * fine * (1 - fine), vi = Math.max(700, vita * 0.32);
        aggiungi({ k: "razzo", tipo: "int", da: la, a: m, gi: interp(la, m), t0: now + vita * fine - vi, vita: vi, h: hm, fine: 1 });
      }
    },
    nucleare(id, llx) {
      const ll = llx || llDi(id); if (!ll) return;
      const now = performance.now();
      aggiungi({ k: "bianco", t0: now, vita: 650 });
      aggiungi({ k: "lampo", ll, t0: now, vita: 900, s: 150 });
      for (let i = 0; i < 12; i++) aggiungi({ k: "polvere", ll, t0: now + 120, vita: rnd(2600, 3400), ang: (i / 12) * TAU + rnd(-0.2, 0.2) });
      aggiungi({ k: "onda", ll, t0: now, vita: 1600 });
      if (reduce) return;
      for (let i = 0; i < 26; i++) { const ang = rnd(0, TAU), v = rnd(60, 160); aggiungi({ k: "scintilla", ll, ox: 0, oy: 0, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v - 60, t0: now, vita: rnd(500, 1000) }); }
      for (let i = 0; i < 14; i++) aggiungi({ k: "fungo", ll, t0: now + i * 70, vita: rnd(4500, 6500), i });
      scossa = { t0: now, vita: 1400 };
    },
    draw(X, Pf, now, R) {
      if (!FX.attivo()) return;
      const t0 = performance.now();
      const IM = immagini();
      // scala con l'ingrandimento: piccoli da lontano, più grandi da vicino (limiti per non coprire tutto)
      const sc = Math.max(0.8, Math.min(1.5, R / 400));
      if (fronte && fine && now > fine) { fronte = null; fine = 0; }
      // fronte che pulsa (anche con "meno animazioni")
      if (fronte) {
        const pa = Pf(fronte.a), pd = Pf(fronte.d);
        if (pd) {
          const k = 0.5 + 0.5 * Math.sin(now / 180);
          X.save(); X.globalCompositeOperation = "lighter"; X.globalAlpha = 0.15 + 0.15 * k;
          const s = 16 * sc * (1 + 0.2 * k); X.drawImage(IM.lampo, pd[0] - s, pd[1] - s, s * 2, s * 2); X.restore();
        }
        if (!reduce && pa && pd && !esitoT) {
          // il ritmo dei colpi segue la qualità; ogni tanto risponde la difesa
          // salve di 1–3 colpi (più fitte con più qualità); ogni tanto risponde la difesa
          if (now - ultimoColpo > RITMO[Q] * rnd(0.6, 1.4)) { ultimoColpo = now; const n = Q === 2 && Math.random() < 0.3 ? 2 : 1; for (let i = 0; i < n; i++) { colpo(now + i * 90, Math.random() < (fronte.vinceA === true ? 0.18 : fronte.vinceA === false ? 0.62 : 0.3)); FX.colpi++; } }
          if (Math.random() < 0.025 * (Q + 1)) aggiungi({ k: "fumo", ll: vicino(fronte.d, fronte.r), ox: 0, oy: 0, t0: now, vita: rnd(2600, 3800), s: rnd(10, 16), chiaro: Math.random() < 0.4 });
        }
      }
      if (reduce) { P = []; fuochi = []; return; }
      if (!fronte) armata = null;
      if (armata) disegnaArmata(X, Pf, now, Math.max(1, Math.min(2.2, R / 600)), IM); // i mezzi crescono un poco con lo zoom
      // fuoco sui territori conquistati
      fuochi = fuochi.filter((f) => now - f.t0 < f.vita);
      for (const f of fuochi) if (Math.random() < 0.25 * (Q + 1)) aggiungi({ k: "fiamma", ll: vicino(f.ll, 0.35), ox: 0, oy: 0, t0: now, vita: rnd(500, 900), s: rnd(10, 18) });
      // particelle
      const vivi = [];
      X.save();
      for (const p of P) {
        const e = (now - p.t0) / p.vita;
        if (p.k === "traccia") {
          if (e >= 1) { aggiungi({ k: "lampo", ll: p.a, t0: now, vita: 220, s: 7 }); if (Math.random() < 0.6) aggiungi({ k: "fumo", ll: p.a, ox: rnd(-2, 2), oy: 0, t0: now, vita: rnd(1400, 2200), s: rnd(4, 7), chiaro: true }); continue; }
          vivi.push(p);
          const qa = Pf(p.da), qb = Pf(p.a); if (!qa || !qb) continue;
          const e0 = Math.max(0, e - 0.3), x0 = qa[0] + (qb[0] - qa[0]) * e0, y0 = qa[1] + (qb[1] - qa[1]) * e0, x1 = qa[0] + (qb[0] - qa[0]) * e, y1 = qa[1] + (qb[1] - qa[1]) * e;
          X.globalCompositeOperation = "lighter"; X.globalAlpha = 0.95; X.strokeStyle = "rgb(255,214,140)"; X.lineWidth = 1.2 * sc; X.lineCap = "round";
          X.beginPath(); X.moveTo(x0, y0); X.lineTo(x1, y1); X.stroke();
          continue;
        }
        if (p.k === "razzo" && e >= p.fine) {
          if (p.tipo === "art") impatto(p.a, now, p.dif ? 0.8 : 1);
          else if (p.tipo === "bal" || p.tipo === "nuke") {
            if (p.fine >= 1) { if (p.tipo === "nuke") FX.nucleare(p.idA, p.a); else impattoGrande(p.a, now); }
            else impattoGrande(p.gi(p.fine), now, p.h * 4 * p.fine * (1 - p.fine)); // abbattuto in volo
          }
          continue;
        }
        if (e >= 1) continue;
        vivi.push(p);
        if (e < 0) continue;
        if (p.k === "bianco") { X.save(); X.setTransform(1, 0, 0, 1, 0, 0); X.globalCompositeOperation = "source-over"; X.globalAlpha = 0.75 * (1 - e) * (1 - e); X.fillStyle = "#fff8e8"; X.fillRect(0, 0, X.canvas.width, X.canvas.height); X.restore(); continue; }
        if (p.k === "razzo") {
          // posizione in quota: arco balistico (la contraerea sale in fretta e poi rallenta)
          const at = (t) => { const u = p.tipo === "int" ? 1 - (1 - t) * (1 - t) : t, q = Pf(p.gi(u)); return q ? [q[0], q[1] - (p.tipo === "int" ? p.h * u : p.h * 4 * u * (1 - u)) * sc] : null; };
          const q = at(e);
          if (!q) continue;
          // scia di fumo: dietro il razzo, si allarga e svanisce con l'età (balistici: lunga e persistente)
          const N = p.tipo === "art" ? 6 : 14, span = p.tipo === "art" ? 0.22 : 0.55;
          let prev = q;
          X.globalCompositeOperation = "source-over"; X.lineCap = "round";
          for (let i = 1; i <= N; i++) {
            const ti = e - (span * i) / N;
            if (ti < 0) break;
            const r = at(ti); if (!r) break;
            const f = i / N;
            X.globalAlpha = (1 - f) * (p.tipo === "art" ? 0.5 : 0.8);
            X.strokeStyle = p.tipo === "int" ? "rgb(225,235,245)" : "rgb(215,212,205)";
            X.lineWidth = (p.tipo === "art" ? 1 : 1.6 + f * 4) * sc;
            X.beginPath(); X.moveTo(prev[0], prev[1]); X.lineTo(r[0], r[1]); X.stroke();
            prev = r;
          }
          // corpo orientato come la traiettoria, fiamma dell'ugello che tremola
          const b = at(Math.max(0, e - 0.02)) || q, ang = Math.atan2(q[1] - b[1], q[0] - b[0]);
          const L = (p.tipo === "art" ? 8 : p.tipo === "int" ? 10 : p.tipo === "nuke" ? 18 : 15) * sc, Hh = L / 4;
          X.save(); X.translate(q[0], q[1]); X.rotate(ang);
          X.globalCompositeOperation = "lighter"; X.globalAlpha = 1;
          const fl = L * (0.55 + Math.random() * 0.35); X.drawImage(IM.fiamma, -L / 2 - fl * 0.9, -fl * 0.35, fl, fl * 0.7);
          X.globalCompositeOperation = "source-over";
          X.drawImage(IM.razzo, -L / 2, -Hh / 2, L, Hh);
          X.restore();
          continue;
        }
        const q0 = Pf(p.ll || p.da);
        if (!q0) continue;
        const q = q0 && p.alt ? [q0[0], q0[1] - p.alt * sc] : q0;
        if (p.k === "lampo") { X.globalCompositeOperation = "lighter"; X.globalAlpha = 1 - e; const s = p.s * sc * (0.6 + e); X.drawImage(IM.lampo, q[0] - s, q[1] - s, s * 2, s * 2); }
        else if (p.k === "scintilla") {
          const dt = (now - p.t0) / 1000, x = q[0] + (p.vx * dt) * sc, y = q[1] + (p.vy * dt + 120 * dt * dt) * sc;
          X.globalCompositeOperation = "lighter"; X.globalAlpha = 1 - e; X.fillStyle = "#ffd98a"; X.fillRect(x - 1, y - 1, 2.2 * sc, 2.2 * sc);
        } else if (p.k === "fumo") {
          // sale e piega col vento
          const x = q[0] + (p.ox + e * 18) * sc, y = q[1] - e * 34 * sc, s = p.s * sc * (0.6 + e * 1.4);
          X.globalCompositeOperation = "source-over"; X.globalAlpha = Math.min(1, (1 - e) * 1.3) * (e < 0.1 ? e * 10 : 1);
          X.drawImage(p.chiaro ? IM.fumoChiaro : IM.fumo, x - s, y - s, s * 2, s * 2);
        } else if (p.k === "fiamma") {
          const y = q[1] - e * 14 * sc, s = p.s * sc * (1 - e * 0.5);
          X.globalCompositeOperation = "lighter"; X.globalAlpha = (1 - e) * 0.9; X.drawImage(IM.fuoco, q[0] - s, y - s * 1.3, s * 2, s * 2.6);
        } else if (p.k === "onda") {
          X.globalCompositeOperation = "lighter"; X.globalAlpha = (1 - e) * 0.8; X.strokeStyle = "rgba(255,230,180,1)"; X.lineWidth = 3 * sc * (1 - e) + 0.5;
          const ro = (p.r || 110) * sc * (1 - (1 - e) * (1 - e));
          X.beginPath(); X.ellipse(q[0], q[1], ro, ro * 0.5, 0, 0, TAU); X.stroke();
        } else if (p.k === "polvere") {
          // anello di polvere che corre a terra intorno al fungo
          const d = 90 * sc * (1 - (1 - e) * (1 - e)), s = 16 * sc * (0.6 + e);
          X.globalCompositeOperation = "source-over"; X.globalAlpha = Math.min(1, (1 - e) * 1.2) * 0.8;
          X.drawImage(IM.fumoChiaro, q[0] + Math.cos(p.ang) * d - s, q[1] + Math.sin(p.ang) * d * 0.5 - s, s * 2, s * 2);
        } else if (p.k === "fungo") {
          // colonna che sale, poi il cappello che si allarga
          const sal = Math.min(1, e * 2.2), alto = 70 * sc * sal, cap = p.i >= 8, x = q[0] + (cap ? (p.i - 11) * 9 * sc * Math.min(1, e * 2) : 0);
          const y = q[1] - (cap ? alto : alto * (p.i / 8)), s = (cap ? 26 : 14) * sc * (0.6 + e);
          X.globalCompositeOperation = "source-over"; X.globalAlpha = Math.min(1, (1 - e) * 1.4);
          X.drawImage(e < 0.25 ? IM.fuoco : IM.fumoChiaro, x - s, y - s, s * 2, s * 2);
        }
      }
      X.restore();
      P = vivi;
      // tremolio dello schermo quando cade un impero
      if (scossa) {
        const e = (now - scossa.t0) / scossa.vita, tele = document.querySelectorAll("body > canvas");
        const a = (1 - e) * 7, tr = e >= 1 ? "" : `translate(${rnd(-a, a).toFixed(1)}px, ${rnd(-a, a).toFixed(1)}px)`;
        for (const c of tele) c.style.transform = tr;
        if (e >= 1) scossa = null;
      }
      // qualità automatica: tempo speso qui dentro e durata del fotogramma intero (PC senza scheda grafica: si alleggerisce)
      const dt = performance.now() - t0, giro = now - (FX._ult || now);
      FX._ult = now;
      if (dt > 6 || giro > 40) { lento++; svelto = 0; } else if (dt < 2 && giro < 22) { svelto++; lento = 0; }
      if (lento > 20 && Q > 0) { Q--; lento = 0; P = P.slice(-MAXP[Q]); }
      if (svelto > 240 && Q < 2) { Q++; svelto = 0; }
    },
    get qualita() { return Q; },
    colpi: 0, // colpi sparati nello scontro in corso (prove)
  };
  window.GD_FX = FX;
})();
