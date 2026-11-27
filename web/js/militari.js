// Rotte militari e voli presidenziali sul globo (Andrea 23/11: "rotte militari con rarissimi movimenti segnalati dei
// presidenti (fuga di informazioni) con le quali si può interagire"; "l'aereo deve vedersi differente rispetto a quelli
// standard").
// - Rotte militari: per ogni guerra in corso, i rifornimenti dalla capitale di ciascuna parte al suo fronte (punto tra
//   due territori confinanti nemici): colonne di camion verde oliva se il fronte è vicino, aerei da trasporto grigi se è
//   lontano. Linea tratteggiata oliva che scorre verso il fronte.
// - Voli presidenziali (dati/ultimo.json → viaggi, server/interventi.js pianificaViaggi): orari veri di partenza e
//   arrivo; prima del decollo l'aereo aspetta in pista, poi vola sulla rotta trapelata (tratteggio dorato) con due caccia
//   di scorta in formazione; quadrimotore bianco e blu più grande dei voli di linea, etichetta con la bandiera.
// API: GD_MILITARI.drawGlobe(X, ctx) (da web/js/globo.js) · GD_MILITARI.voli() (voli trapelati, per "Adesso" e il TG)
(function () {
  "use strict";
  const GD = window.GD, G = GD && GD.game, CEN = window.GD_CENTRI || {};
  const d3 = window.d3, rad = Math.PI / 180, TAU = Math.PI * 2;
  const reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!G || !d3) return;

  // ---------- sagome (disegnate una volta a 4x, muso a destra) ----------
  function tela(w, h, fn) { const c = document.createElement("canvas"); c.width = w * 4; c.height = h * 4; const x = c.getContext("2d"); x.scale(4, 4); fn(x); return c; }
  // quadrimotore presidenziale visto dall'alto (unità 40×36): fusoliera bianca con la pancia azzurra, ali a freccia,
  // quattro motori, piani di coda; ombra = stessa sagoma nera
  function presidenziale(ombra) {
    return tela(40, 36, (x) => {
      const pieno = ombra ? "#000" : null;
      // ali
      x.fillStyle = pieno || "#e9edf2";
      x.beginPath(); x.moveTo(23, 16.6); x.lineTo(13, 1.5); x.lineTo(10, 1.5); x.lineTo(15, 16.6); x.closePath(); x.fill();
      x.beginPath(); x.moveTo(23, 19.4); x.lineTo(13, 34.5); x.lineTo(10, 34.5); x.lineTo(15, 19.4); x.closePath(); x.fill();
      // piani di coda
      x.beginPath(); x.moveTo(6.5, 17); x.lineTo(2.2, 10.5); x.lineTo(0.8, 10.5); x.lineTo(3, 17); x.closePath(); x.fill();
      x.beginPath(); x.moveTo(6.5, 19); x.lineTo(2.2, 25.5); x.lineTo(0.8, 25.5); x.lineTo(3, 19); x.closePath(); x.fill();
      // motori
      x.fillStyle = pieno || "#7d8794";
      for (const [mx, my] of [[18.6, 7.8], [15.4, 3.6], [18.6, 28.2], [15.4, 32.4]]) { x.beginPath(); x.ellipse(mx, my, 2.2, 0.9, 0, 0, TAU); x.fill(); }
      // fusoliera: bianca sopra, banda azzurra e pancia blu
      if (ombra) { x.beginPath(); x.ellipse(20, 18, 19.5, 2.6, 0, 0, TAU); x.fill(); return; }
      const g = x.createLinearGradient(0, 15.4, 0, 20.6); g.addColorStop(0, "#c9d3df"); g.addColorStop(0.25, "#ffffff"); g.addColorStop(0.6, "#f4f6f9"); g.addColorStop(0.72, "#7fb0dc"); g.addColorStop(1, "#1f4f8a");
      x.fillStyle = g; x.beginPath(); x.ellipse(20, 18, 19.5, 2.6, 0, 0, TAU); x.fill();
      x.fillStyle = "#1f4f8a"; x.beginPath(); x.ellipse(33.5, 18, 4, 1.4, 0, 0, TAU); x.fill(); // gobba del ponte superiore
      x.fillStyle = "#0f1d2e"; x.fillRect(37.4, 17.3, 1, 1.4); // cabina
      x.fillStyle = "#c8a548"; x.fillRect(4, 17.6, 3, 0.8); // stemma dorato in coda
    });
  }
  // caccia di scorta (unità 20×16)
  function caccia(ombra) {
    return tela(20, 16, (x) => {
      const g = x.createLinearGradient(0, 4, 0, 12); g.addColorStop(0, "#5f6872"); g.addColorStop(0.5, "#9aa3ad"); g.addColorStop(1, "#5f6872");
      x.fillStyle = ombra ? "#000" : g;
      x.beginPath(); x.moveTo(19.5, 8); x.lineTo(16, 7.1); x.lineTo(12, 7); x.lineTo(7, 1.2); x.lineTo(5, 1.2); x.lineTo(6.5, 7); x.lineTo(3.4, 7.1); x.lineTo(1.6, 4.4); x.lineTo(0.6, 4.4); x.lineTo(1.2, 7.4); x.lineTo(1.2, 8.6); x.lineTo(0.6, 11.6); x.lineTo(1.6, 11.6); x.lineTo(3.4, 8.9); x.lineTo(6.5, 9); x.lineTo(5, 14.8); x.lineTo(7, 14.8); x.lineTo(12, 9); x.lineTo(16, 8.9); x.closePath(); x.fill();
      if (!ombra) { x.fillStyle = "#1d2a38"; x.beginPath(); x.ellipse(14.8, 8, 1.8, 0.55, 0, 0, TAU); x.fill(); }
    });
  }
  // aereo da trasporto militare (unità 30×30): ala alta dritta, quattro eliche, grigio
  function trasporto(ombra) {
    return tela(30, 30, (x) => {
      x.fillStyle = ombra ? "#000" : "#7a8088";
      x.fillRect(14, 1, 3.6, 28); // ala
      x.fillRect(2, 10, 2.6, 10); // coda
      for (const y of [5, 9.5, 20.5, 25]) { x.fillRect(16.6, y - 0.8, 3, 1.6); }
      x.beginPath(); x.ellipse(15, 15, 13.5, 2.3, 0, 0, TAU); x.fill();
      if (!ombra) { x.fillStyle = "rgba(0,0,0,0.25)"; x.fillRect(2, 14.6, 26, 0.8); x.fillStyle = "#1b232c"; x.fillRect(27, 14.2, 1.2, 1.6); }
    });
  }
  // camion militare (unità 10×5)
  function camion() {
    return tela(10, 5, (x) => {
      x.fillStyle = "#2c2f22"; x.fillRect(0.3, 0.3, 9.4, 4.4);
      x.fillStyle = "#5d6640"; x.fillRect(0.6, 0.6, 6.4, 3.8); // telone
      x.fillStyle = "#4b5233"; x.fillRect(7.3, 0.8, 2.2, 3.4); // cabina
      x.fillStyle = "rgba(255,255,255,0.12)"; for (let i = 1.4; i < 7; i += 1.3) x.fillRect(i, 0.6, 0.3, 3.8);
    });
  }
  let IM = null;
  const imm = () => IM || (IM = { pres: presidenziale(false), presO: presidenziale(true), caccia: caccia(false), cacciaO: caccia(true), tras: trasporto(false), trasO: trasporto(true), camion: camion() });

  // ---------- voli presidenziali (dati/ultimo.json) ----------
  let voli = [];
  async function carica() {
    try {
      const u = await (await fetch("dati/ultimo.json", { cache: "no-store" })).json();
      voli = Array.isArray(u && u.viaggi) ? u.viaggi.filter((v) => v && CEN[v.da] && CEN[v.a] && v.parte && v.arriva) : [];
    } catch (e) { /* niente */ }
  }
  carica();
  setInterval(() => { if (!document.hidden) carica(); }, 60000);

  // ---------- rotte militari: dai fronti delle guerre in corso ----------
  let milKey = "", mil = [];
  function rotteMilitari() {
    const st = G.state, own = st && st.owner;
    if (!own) return [];
    const key = (st.total || 0) + "|" + st.round;
    if (key === milKey) return mil;
    const out = [], visti = new Set();
    if (Array.isArray(st.rif)) {
      for (const x of st.rif) {
        if (out.length >= 6) break;
        if (G.isSig && !G.isSig(x.o) && !G.isSig(x.q)) continue;
        if (!G.ownedBy(x.o).length || !G.ownedBy(x.q).length || !CEN[x.da]) continue;
        const cc = CEN[x.da], gradi = d3.geoDistance(cc, x.a) / rad;
        if (gradi < 0.5) continue;
        out.push({ id: x.o + "|" + x.q, s: x.o, da: cc, a: x.a, gradi, terra: gradi < 14, lontano: x.km >= 3500, gi: d3.geoInterpolate(cc, x.a) });
      }
      milKey = key; mil = out;
      return out;
    }
    for (const o of G.owners ? G.owners() : []) for (const q of G.wars ? G.wars(o) : []) {
      const k = String(o) < String(q) ? o + "|" + q : q + "|" + o;
      if (visti.has(k)) continue; visti.add(k);
      // solo le guerre di una grande potenza (Andrea 23/11: "cosa sono le tratte gialle e nere che appaiono sempre?")
      if (G.isSig && !G.isSig(o) && !G.isSig(q)) continue;
      for (const [s, n] of [[o, q], [q, o]]) {
        const cap = G.capital ? G.capital(s) : null, cc = cap != null && CEN[cap];
        if (!cc) continue;
        // il punto del fronte più vicino alla capitale
        let best = null, bd = 1e9;
        for (const a in own) {
          if (String(own[a]) !== String(s) || !CEN[a]) continue;
          for (const d of G.adj[a] || []) if (String(own[d]) === String(n) && CEN[d]) { const m = [(CEN[a][0] + CEN[d][0]) / 2, (CEN[a][1] + CEN[d][1]) / 2], dd = d3.geoDistance(cc, m); if (dd < bd) { bd = dd; best = m; } }
        }
        if (!best || bd < 0.5 * rad) continue;
        const gradi = bd / rad;
        out.push({ id: k + "|" + s, s, da: cc, a: best, gradi, terra: gradi < 14, gi: d3.geoInterpolate(cc, best) });
        if (out.length >= 6) break;
      }
      if (out.length >= 6) break;
    }
    milKey = key; mil = out;
    return out;
  }

  // ---------- disegno sul globo ----------
  const hh = (a, b) => { const x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return x - Math.floor(x); };
  const semeDi = (s) => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 9973; return h; };
  // Andrea 23/11: zona di tocco del volo appena disegnato e rotta selezionata.
  let colpiVoli = [], scelto = null;
  const chiaveVolo = (v) => [v.r, v.da, v.a].join(":");
  const voloIn = (x, y) => colpiVoli.find((p) => x >= p.x0 && x <= p.x1 && y >= p.y0 && y <= p.y1)?.v;
  function drawGlobe(X, ctx) {
    const { proj, now, R, livelli } = ctx;
    colpiVoli = [];
    const cl = ctx.c[0] * rad, cp = ctx.c[1] * rad, cx = Math.cos(cp) * Math.cos(cl), cy = Math.cos(cp) * Math.sin(cl), cz = Math.sin(cp);
    const vis = (ll) => { const l = ll[0] * rad, p = ll[1] * rad, cP = Math.cos(p); return cP * Math.cos(l) * cx + cP * Math.sin(l) * cy + Math.sin(p) * cz > 0.04; };
    const P = (ll) => (vis(ll) ? proj(ll) : null);
    const kz = Math.max(0.4, Math.min(1.6, 0.15 + R / 700)), I = imm(); // piccoli da lontano, crescono con lo zoom (23/11)
    const scalaMezzi = kz * 0.5, A0 = ctx.fight ? 0.35 : 1;
    X.save(); X.lineCap = "round"; X.lineJoin = "round";
    // linea di una rotta (archi sul globo), fino a e (0-1)
    const linea = (gi, n, e0, e1) => { X.beginPath(); let su = false; for (let i = 0; i <= n; i++) { const t = e0 + ((e1 - e0) * i) / n, q = P(gi(t)); if (!q) { su = false; continue; } if (su) X.lineTo(q[0], q[1]); else { X.moveTo(q[0], q[1]); su = true; } } X.stroke(); };
    const verso = (gi, t) => { const a = P(gi(Math.max(0, t - 0.004))), b = P(gi(Math.min(1, t + 0.004))); return a && b ? Math.atan2(b[1] - a[1], b[0] - a[0]) : 0; };

    // rotte militari
    for (const m of livelli?.militari === false ? [] : rotteMilitari()) {
      const n = Math.max(8, Math.round(m.gradi * 1.5));
      X.globalAlpha = A0;
      X.strokeStyle = "rgba(18,22,10,0.25)"; X.lineWidth = 2.2; linea(m.gi, n, 0, 1); // bordo scuro: si legge su ogni terreno
      X.setLineDash([2, 5]); X.lineDashOffset = reduce ? 0 : -(now / 70) % 7;
      X.strokeStyle = m.lontano ? "rgba(166,166,255,0.65)" : "rgba(166,166,255,0.5)"; X.lineWidth = 1.1; linea(m.gi, n, 0, 1);
      X.setLineDash([]); X.lineDashOffset = 0;
      if (reduce) continue;
      const sem = semeDi(m.id);
      if (m.terra) {
        // colonna di 4 camion che va verso il fronte, a ondate
        const T = 9000 + m.gradi * 1800, base = ((now + sem * 137) % T) / T;
        for (let j = 0; j < 4; j++) {
          const t = base - j * (0.035 + 0.01 * hh(sem, j));
          if (t <= 0 || t >= 1) continue;
          const q = P(m.gi(t)); if (!q) continue;
          const f = Math.min(1, t / 0.06, (1 - t) / 0.06);
          X.globalAlpha = A0 * f;
          const ang = verso(m.gi, t), w = 9 * scalaMezzi, h = 4.5 * scalaMezzi;
          X.save(); X.translate(q[0], q[1]); X.rotate(ang);
          X.fillStyle = "rgba(0,0,0,0.3)"; X.fillRect(-w / 2 + 0.8, -h / 2 + 1, w, h);
          X.drawImage(I.camion, -w / 2, -h / 2, w, h); X.restore();
        }
      } else {
        // aereo da trasporto: va al fronte, in quota, poi ne parte un altro
        const T = 14000 + m.gradi * 700, t = ((now + sem * 211) % T) / T;
        if (t > 0.92) continue; // tra un volo e l'altro
        const e = t / 0.92, q = P(m.gi(e)); if (!q) continue;
        const f = Math.min(1, e / 0.05, (1 - e) / 0.05), alt = Math.min(1, e / 0.15, (1 - e) / 0.15) * 14 * kz;
        const ang = verso(m.gi, e), L = 18 * scalaMezzi;
        X.globalAlpha = A0 * f * 0.3; X.save(); X.translate(q[0] + alt * 0.4, q[1] + alt * 0.6); X.rotate(ang); X.drawImage(I.trasO, -L / 2, -L / 2, L, L); X.restore();
        X.globalAlpha = A0 * f; X.save(); X.translate(q[0], q[1] - alt * 0.3); X.rotate(ang); X.drawImage(I.tras, -L / 2, -L / 2, L, L); X.restore();
      }
    }

    // voli presidenziali
    const ora = Date.now();
    for (const v of livelli?.voli === false ? [] : voli) {
      const t0 = new Date(v.parte).getTime(), t1 = new Date(v.arriva).getTime();
      if (ora < t0 - 15 * 60e3 || ora > t1 + 3 * 60e3) continue;
      const da = CEN[v.da], a = CEN[v.a], gi = v._gi || (v._gi = d3.geoInterpolate(da, a)), gradi = d3.geoDistance(da, a) / rad, n = Math.max(10, Math.round(gradi * 2));
      const e = Math.max(0, Math.min(1, (ora - t0) / Math.max(1, t1 - t0)));
      // rotta trapelata: tratteggio dorato, la parte già fatta più chiara
      X.globalAlpha = A0;
      const selezionato = chiaveVolo(v) === scelto;
      X.setLineDash([5, 5]); X.strokeStyle = selezionato ? "#ffe3a0" : "rgba(255,206,90,0.75)"; X.lineWidth = selezionato ? 3 : 1.6; linea(gi, n, e, 1);
      X.setLineDash([]); X.strokeStyle = "rgba(255,230,160,0.35)"; X.lineWidth = 1.2; if (e > 0) linea(gi, n, 0, e);
      const q = P(gi(e)); if (!q) continue;
      const ang = e > 0 && e < 1 ? verso(gi, e) : verso(gi, e <= 0 ? 0.01 : 0.99);
      const quota = e <= 0 || e >= 1 ? 0 : Math.min(1, e / 0.12, (1 - e) / 0.12), alt = quota * 22 * kz, L = 30 * scalaMezzi;
      // in pista: anello che pulsa
      if (e <= 0 || e >= 1) { const k = (now % 1600) / 1600; X.strokeStyle = `rgba(255,206,90,${(0.8 * (1 - k)).toFixed(2)})`; X.lineWidth = 1.5; X.beginPath(); X.arc(q[0], q[1], (6 + 14 * k) * kz, 0, TAU); X.stroke(); }
      // ombra a terra, scorta e aereo
      X.globalAlpha = A0 * 0.3; X.save(); X.translate(q[0] + alt * 0.4, q[1] + alt * 0.6); X.rotate(ang); X.drawImage(I.presO, -L / 2, -L * 0.45, L, L * 0.9); X.restore();
      const yq = q[1] - alt * 0.3;
      if (quota > 0.05) for (const lato of [-1, 1]) {
        const Lc = 11 * scalaMezzi, ox = -L * 0.55, oy = lato * L * 0.55 + Math.sin(now / 900 + lato) * 1.5 * kz;
        X.globalAlpha = A0 * quota; X.save(); X.translate(q[0], yq); X.rotate(ang); X.translate(ox, oy);
        X.globalCompositeOperation = "lighter"; X.fillStyle = "rgba(255,170,80,0.7)"; X.beginPath(); X.arc(-Lc / 2, 0, 1.3 * kz, 0, TAU); X.fill(); X.globalCompositeOperation = "source-over";
        X.drawImage(I.caccia, -Lc / 2, -Lc * 0.4, Lc, Lc * 0.8); X.restore();
      }
      X.globalAlpha = A0; X.save(); X.translate(q[0], yq); X.rotate(ang); X.drawImage(I.pres, -L / 2, -L * 0.45, L, L * 0.9); X.restore();
      // etichetta: bandiera e "Presidente"
      const fe = GD.map && GD.map.flagEntry && G.flagSrc ? GD.map.flagEntry(G.flagSrc(v.o)) : null;
      const testo = (document.documentElement.lang || "it").startsWith("en") ? "President" : "Presidente";
      X.font = `600 ${Math.round(10 * Math.min(1.3, kz))}px system-ui, sans-serif`; X.textBaseline = "middle";
      const tw = X.measureText(testo).width, bx = q[0] + 14 * kz, by = yq - 16 * kz, fw = fe && fe.ready ? 14 : 0, W = tw + fw + 12;
      X.fillStyle = "rgba(8,12,20,0.78)"; X.strokeStyle = "rgba(255,206,90,0.8)"; X.lineWidth = 1;
      X.beginPath(); if (X.roundRect) X.roundRect(bx, by - 8, W, 16, 5); else X.rect(bx, by - 8, W, 16); X.fill(); X.stroke();
      if (fw) X.drawImage(fe.lods[256] || fe.img, ...GD.map.fitFlag(fe.img, bx + 4, by - 4.5, 12, 9));
      X.fillStyle = "#ffe3a0"; X.fillText(testo, bx + 6 + fw, by + 0.5);
      if (ora <= t1) colpiVoli.unshift({ x0: q[0] - 18, x1: bx + W + 6, y0: by - 12, y1: yq + 18, v });
    }
    X.restore();
  }

  window.GD_MILITARI = { drawGlobe, voli: () => voli.slice(), aggiorna: carica, voloIn, seleziona: (v) => { scelto = chiaveVolo(v); } };
})();
