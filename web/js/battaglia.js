// Effetti delle battaglie sul globo (Andrea 17/11: "le animazioni durante le battaglie, la sensazione del casino"):
// lampi d'artiglieria dal territorio che attacca a quello che difende, crateri di luce, fumo nel vento, truppe che
// avanzano (e ripiegano se respinte), fuoco sui territori conquistati, esplosione e tremolio quando cade un impero.
//
// Leggero per ogni PC (Andrea: "accessibile a tutti"): particelle in un vettore a dimensione fissa, immagini sfumate
// disegnate una volta e poi solo copiate (niente shadowBlur), si disegna solo quello che è sul lato visibile del globo.
// La qualità si regola da sola: se i fotogrammi rallentano si dimezzano le particelle, se c'è margine si risale.
// Chi ha chiesto meno animazioni sul dispositivo vede solo il fronte che pulsa.
// API: GD_FX.inizio(a, d) · GD_FX.esito({ taken, vinto, elim, a, d }) · GD_FX.stop() · GD_FX.draw(X, P, now, R) · GD_FX.attivo()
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
    };
    return IMG;
  }

  // ---- particelle: { k, ll, ox, oy, vx, vy, t0, vita, s, ... } ----
  let P = [], fronte = null, fuochi = [], fine = 0, scossa = null, ultimoColpo = 0, dirTruppe = 1, esitoT = 0;
  const llDi = (id) => CEN[id] || null;
  const vicino = (ll, r) => [ll[0] + rnd(-r, r), ll[1] + rnd(-r, r) * 0.7];
  function aggiungi(p) { if (P.length >= MAXP[Q]) P.shift(); P.push(p); }

  function colpo(now, daDifesa) {
    const f = fronte, r = f.r;
    const da = vicino(daDifesa ? f.d : f.a, r * 0.7), a = vicino(daDifesa ? f.a : f.d, r);
    aggiungi({ k: "colpo", da, a, t0: now, vita: rnd(650, 1000), h: rnd(30, 60), dif: daDifesa });
  }
  function impatto(ll, now, forza) {
    aggiungi({ k: "lampo", ll, t0: now, vita: 260, s: 16 * forza });
    const n = Q === 0 ? 2 : Q === 1 ? 3 : 4;
    for (let i = 0; i < n * forza; i++) { const ang = rnd(0, TAU), v = rnd(20, 55) * forza; aggiungi({ k: "scintilla", ll, ox: 0, oy: 0, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v - 40, t0: now, vita: rnd(350, 650) }); }
    aggiungi({ k: "fumo", ll, ox: rnd(-4, 4), oy: 0, t0: now, vita: rnd(2200, 3400), s: rnd(9, 14) * forza, chiaro: false });
  }
  function truppe(now) {
    const f = fronte;
    if (!f || Q === 0) return;
    // avanzano dal territorio che attacca verso quello che difende (o tornano indietro se respinti)
    aggiungi({ k: "truppa", da: vicino(dirTruppe > 0 ? f.a : f.d, f.r * 0.5), a: vicino(dirTruppe > 0 ? f.d : f.a, f.r * 0.5), t0: now, vita: rnd(1800, 2600), col: dirTruppe > 0 ? "255,148,102" : "98,217,224" });
  }

  const FX = {
    attivo: () => !!(fronte || P.length || fuochi.length || scossa),
    inizio(a, d) {
      const la = llDi(a), ld = llDi(d);
      if (!la || !ld) { fronte = null; return; }
      const dist = Math.hypot(la[0] - ld[0], la[1] - ld[1]);
      fronte = { a: la, d: ld, r: Math.max(0.35, Math.min(2.2, dist * 0.35)), t0: performance.now() };
      fuochi = []; dirTruppe = 1; esitoT = 0; ultimoColpo = 0; fine = 0; // fine = 0: lo spegnimento dello scontro prima non vale più
      FX.colpi = 0;
    },
    esito(o) {
      if (!fronte) return;
      const now = performance.now();
      esitoT = now;
      if (o.taken && o.taken.length) {
        // fuoco sui territori presi (al massimo 10 punti), poi si spegne mentre arriva la nuova bandiera
        for (const id of o.taken.slice(0, 10)) { const ll = llDi(id); if (ll) fuochi.push({ ll, t0: now, vita: 2600 }); }
        dirTruppe = 1;
      } else dirTruppe = -1; // respinti: le truppe ripiegano
      if (o.elim) {
        const c = llDi(o.taken && o.taken[0]) || fronte.d;
        impatto(c, now, 2.4); impatto(vicino(c, 0.6), now + 120, 1.6);
        if (!reduce) scossa = { t0: now, vita: 700 };
      }
      fine = now + 3200;
    },
    stop() { fine = performance.now() + 1200; },
    // attacco nucleare: lampo enorme, onda d'urto, colonna di fumo che sale e si allarga a fungo, tremolio lungo
    nucleare(id) {
      const ll = llDi(id); if (!ll) return;
      const now = performance.now();
      aggiungi({ k: "lampo", ll, t0: now, vita: 900, s: 150 });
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
          if (now - ultimoColpo > RITMO[Q] * rnd(0.6, 1.4)) { ultimoColpo = now; const n = Q === 2 && Math.random() < 0.3 ? 2 : 1; for (let i = 0; i < n; i++) { colpo(now + i * 90, Math.random() < 0.3); FX.colpi++; } if (Math.random() < 0.4) truppe(now); }
          if (Math.random() < 0.025 * (Q + 1)) aggiungi({ k: "fumo", ll: vicino(fronte.d, fronte.r), ox: 0, oy: 0, t0: now, vita: rnd(2600, 3800), s: rnd(10, 16), chiaro: Math.random() < 0.4 });
        }
        if (!reduce && esitoT && dirTruppe < 0 && Math.random() < 0.05) truppe(now);
      }
      if (reduce) { P = []; fuochi = []; return; }
      // fuoco sui territori conquistati
      fuochi = fuochi.filter((f) => now - f.t0 < f.vita);
      for (const f of fuochi) if (Math.random() < 0.25 * (Q + 1)) aggiungi({ k: "fiamma", ll: vicino(f.ll, 0.35), ox: 0, oy: 0, t0: now, vita: rnd(500, 900), s: rnd(10, 18) });
      // particelle
      const vivi = [];
      X.save();
      for (const p of P) {
        const e = (now - p.t0) / p.vita;
        if (e >= 1) { if (p.k === "colpo") impatto(p.a, now, p.dif ? 0.8 : 1); continue; }
        vivi.push(p);
        if (e < 0) continue;
        if (p.k === "colpo") {
          const ll = [p.da[0] + (p.a[0] - p.da[0]) * e, p.da[1] + (p.a[1] - p.da[1]) * e], q = Pf(ll);
          if (!q) continue;
          const y = q[1] - Math.sin(Math.PI * e) * p.h * sc;
          const e2 = Math.max(0, e - 0.08), ll2 = [p.da[0] + (p.a[0] - p.da[0]) * e2, p.da[1] + (p.a[1] - p.da[1]) * e2], q2 = Pf(ll2);
          X.globalCompositeOperation = "lighter";
          if (q2) { X.strokeStyle = p.dif ? "rgba(140,230,255,0.55)" : "rgba(255,200,120,0.6)"; X.lineWidth = 1.1 * sc; X.beginPath(); X.moveTo(q2[0], q2[1] - Math.sin(Math.PI * e2) * p.h * sc); X.lineTo(q[0], y); X.stroke(); }
          X.globalAlpha = 1; const s = 4 * sc; X.drawImage(IM.lampo, q[0] - s, y - s, s * 2, s * 2);
          continue;
        }
        const q = Pf(p.ll || p.da);
        if (!q && p.k !== "truppa") continue;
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
          X.beginPath(); X.ellipse(q[0], q[1], 110 * sc * e, 55 * sc * e, 0, 0, TAU); X.stroke();
        } else if (p.k === "fungo") {
          // colonna che sale, poi il cappello che si allarga
          const sal = Math.min(1, e * 2.2), alto = 70 * sc * sal, cap = p.i >= 8, x = q[0] + (cap ? (p.i - 11) * 9 * sc * Math.min(1, e * 2) : 0);
          const y = q[1] - (cap ? alto : alto * (p.i / 8)), s = (cap ? 26 : 14) * sc * (0.6 + e);
          X.globalCompositeOperation = "source-over"; X.globalAlpha = Math.min(1, (1 - e) * 1.4);
          X.drawImage(e < 0.25 ? IM.fuoco : IM.fumoChiaro, x - s, y - s, s * 2, s * 2);
        } else if (p.k === "truppa") {
          const ll = [p.da[0] + (p.a[0] - p.da[0]) * e, p.da[1] + (p.a[1] - p.da[1]) * e], qa = Pf(ll), qb = Pf(p.a);
          if (!qa || !qb) continue;
          const ang = Math.atan2(qb[1] - qa[1], qb[0] - qa[0]), s = 7 * sc;
          X.globalCompositeOperation = "source-over"; X.globalAlpha = Math.min(1, Math.sin(Math.PI * e) * 1.6);
          X.strokeStyle = `rgb(${p.col})`; X.lineWidth = 2 * sc; X.lineCap = "round"; X.lineJoin = "round";
          X.save(); X.translate(qa[0], qa[1]); X.rotate(ang);
          X.beginPath(); X.moveTo(-s, -s * 0.8); X.lineTo(0, 0); X.lineTo(-s, s * 0.8); X.moveTo(-s * 2, -s * 0.8); X.lineTo(-s, 0); X.lineTo(-s * 2, s * 0.8); X.stroke();
          X.restore();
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
