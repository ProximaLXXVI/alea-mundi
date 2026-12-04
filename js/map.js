// Alea Mundi — mappa su canvas: bandiere sugli imperi, camera fluida, evidenziazioni
// Prestazioni: il mondo intero è disegnato in un'immagine in cache ("bitmap").
// Da lontano si disegna solo quella; da vicino si aggiunge il dettaglio vettoriale delle zone visibili.
// Dopo una conquista si ridisegna solo il riquadro cambiato.
(function () {
  const GD = (window.GD = window.GD || {});
  const M = (GD.map = {});
  const regioni = window.GD_REGIONI_VISIBILI;
  M.idVisibile = (id) => regioni ? regioni.id(GD.META, GD.game.state?.owner || {}, id) : id;
  let formeAccorpate = new Map(), contorniAccorpati = new Map(), gruppiVisibili = new Map(), firmaRegioni = null, ultimoOwner;
  function aggiornaFormeVisibili(forza) {
    const own = GD.game.state?.owner || {};
    if (own === ultimoOwner && !forza) return;
    ultimoOwner = own;
    const ids = Object.keys(geomById);
    const firma = ids.filter((id) => M.idVisibile(id) !== id).join(",");
    if (firmaRegioni === firma) return;
    gruppiVisibili = regioni.gruppi(GD.META, own, ids);
    formeAccorpate = new Map();
    contorniAccorpati = new Map();
    for (const [id, membri] of gruppiVisibili) {
      if (membri.length === 1) continue;
      const forma = topojson.mergeArcs(topoRef, membri.map((t) => geomById[t]));
      const feature = topojson.feature(topoRef, { ...forma, id });
      formeAccorpate.set(id, feature);
      contorniAccorpati.set(id, new Path2D(gpath(feature)));
    }
    allPath = new Path2D([...gruppiVisibili.keys()].map((id) => formeAccorpate.has(id) ? gpath(formeAccorpate.get(id)) : C[id]?.str).join(""));
    firmaRegioni = firma;
    bmpFull = true;
  }
  M.formeAccorpate = () => {
    if (regioni && gpath) aggiornaFormeVisibili(false);
    return formeAccorpate;
  };
  const W0 = 2000;
  let H0 = 1000;

  let canvas, ctx, hitCtx, dpr = 1, sw = 0, sh = 0;
  let C = {}; // paesi: id -> geometria proiettata
  let allPath = null;
  let topoRef = null, gpath = null, geomById = {}; // per unire i territori di un impero in un'unica forma
  let zoom, sel, T = d3.zoomIdentity, baseK = 1;
  let clusters = [], clusterOf = {}, clusterCache = new Map(), clusterSet = new Set();
  let fight = null, hover = null, flash = null;
  let fades = [], pulses = [], stretches = [];
  let vmode = "flags", vcol = null; // vista: flags | ideo (colori per ideologia) | dip (alleanze e guerre)
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  let interacting = false, idleTimer = null, raf = 0;
  const flags = new Map();
  const lodQueue = new Set();

  // bitmap del mondo
  let bmp = null, bctx = null, S = 1;
  let bmpFull = true, bmpRects = [], bmpLastFull = 0, bmpTimer = 0;
  let sceneVer = 0;

  // ---------------- bandiere (cache a più risoluzioni) ----------------
  function aspectOf(src, img) {
    try {
      let svg = null;
      if (src.startsWith("data:image/svg+xml;base64,")) svg = atob(src.slice(26, 26 + 2400));
      else if (src.startsWith("data:image/svg+xml;utf8,")) svg = decodeURIComponent(src.slice(24, 4000).replace(/%[0-9a-f]?$/i, ""));
      if (svg) {
        const vb = svg.match(/viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i);
        if (vb) return +vb[1] / +vb[2];
        const w = svg.match(/<svg[^>]*\swidth\s*=\s*["']([\d.]+)/i), h = svg.match(/<svg[^>]*\sheight\s*=\s*["']([\d.]+)/i);
        if (w && h) return +w[1] / +h[1];
      }
    } catch (e) {}
    return img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 4 / 3;
  }
  function flagEntry(src) {
    let e = flags.get(src);
    if (e) return e;
    e = { img: new Image(), ready: false, ar: 4 / 3, lods: {}, used: {}, avg: "#55606a", hex: null, dom: null };
    e.img.onload = () => {
      e.ar = aspectOf(src, e.img);
      e.ready = true;
      makeLod(e, 256);
      try {
        const c = document.createElement("canvas"); c.width = c.height = 1;
        const x = c.getContext("2d"); x.drawImage(e.lods[256], 0, 0, 1, 1);
        const d = x.getImageData(0, 0, 1, 1).data;
        e.avg = `rgb(${d[0]},${d[1]},${d[2]})`;
        e.hex = "#" + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, "0")).join("");
        const c2 = document.createElement("canvas"); c2.width = 48; c2.height = 32;
        const x2 = c2.getContext("2d"); x2.drawImage(e.lods[256], 0, 0, 48, 32);
        const px = x2.getImageData(0, 0, 48, 32).data, hist = new Map();
        // bandiere sagomate (Nepal, code di rondine): pixel trasparenti → niente cornice o fondo rettangolare
        let vuoti = 0;
        for (let i = 3; i < px.length; i += 4) if (px[i] < 128) vuoti++;
        e.sagoma = vuoti > 15;
        for (let i = 0; i < px.length; i += 4) {
          if (px[i + 3] < 128) continue;
          const r = px[i] >> 4, g = px[i + 1] >> 4, b = px[i + 2] >> 4;
          const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
          const w = mx - mn > 3 || mx < 6 ? 1 : 0.35; // il bianco pesa meno
          const k = (r << 8) | (g << 4) | b;
          hist.set(k, (hist.get(k) || 0) + w);
        }
        let bk = 0, bv = -1;
        for (const [k, v] of hist) if (v > bv) { bv = v; bk = k; }
        e.dom = `rgb(${((bk >> 8) & 15) * 17},${((bk >> 4) & 15) * 17},${(bk & 15) * 17})`;
      } catch (err) {}
      invalidate();
    };
    e.img.onerror = () => { e.failed = true; };
    e.img.src = src;
    flags.set(src, e);
    return e;
  }
  function makeLod(e, w) {
    const c = document.createElement("canvas");
    c.width = w; c.height = Math.max(1, Math.round(w / e.ar));
    const x = c.getContext("2d");
    x.imageSmoothingQuality = "high";
    x.drawImage(e.img, 0, 0, c.width, c.height);
    e.lods[w] = c;
    return c;
  }
  const LODS = [256, 1024, 3072];
  const LIMIT = { 1024: 50, 3072: 8 };
  let paintingBitmap = false;
  function bestLod(e, px) {
    let want = LODS.find((l) => l >= px * 0.8) || 3072;
    if (paintingBitmap && want > 1024) want = 1024;
    if (!e.lods[want]) {
      lodQueue.add(e.img.src + "|" + want + (paintingBitmap ? "|b" : ""));
      let have = 256;
      for (const l of LODS) if (e.lods[l]) have = l;
      want = have;
    }
    e.used[want] = performance.now();
    return e.lods[want];
  }
  function processLods() {
    const _p0 = performance.now(); try { return processLods2(); } finally { if (M.trace) M.trace.push(["lod", performance.now() - _p0]); }
  }
  function processLods2() {
    if (interacting || !lodQueue.size) return;
    const t0 = performance.now();
    let made = false, forBmp = false;
    for (const key of [...lodQueue]) {
      lodQueue.delete(key);
      const isB = key.endsWith("|b"), k2 = isB ? key.slice(0, -2) : key;
      const i = k2.lastIndexOf("|");
      const e = flags.get(k2.slice(0, i)), w = +k2.slice(i + 1);
      if (!e || !e.ready || e.lods[w]) continue;
      makeLod(e, w);
      made = true; if (isB) forBmp = true;
      e.used[w] = performance.now();
      const all = [...flags.values()].filter((x) => x.lods[w]).sort((a, b) => (b.used[w] || 0) - (a.used[w] || 0));
      for (const x of all.slice(LIMIT[w] || 1e9)) delete x.lods[w];
      if (performance.now() - t0 > 12) break;
    }
    if (forBmp) invalidate(); else if (made) { sceneVer++; M.render(); }
    if (lodQueue.size) setTimeout(processLods, 60);
  }
  M.flagAvg = (id) => flagEntry(GD.game.flagSrc(id)).hex;
  GD.hintColor = (id) => { const e = flags.get(GD.game.flagSrc(id)); return e && e.hex ? e.hex : null; };

  // disegna la bandiera "a coprire" il rettangolo r; pxScale = pixel reali per unità
  // Ora serve solo per le icone (schede, elenchi); sulla mappa gli imperi usano fillFlag (bandiera stesa, mai tagliata).
  // stretch: deformazione massima ammessa; R (facoltativo) = rettangolo esterno coperto prolungando i bordi.
  function drawFlag(X, src, r, pxScale, stretch = 1, R = r) {
    const e = flagEntry(src);
    const rw = r[2] - r[0], rh = r[3] - r[1];
    if (!e.ready) { X.fillStyle = e.avg; X.fillRect(R[0], R[1], R[2] - R[0], R[3] - R[1]); return; }
    const ar = Math.max(e.ar / stretch, Math.min(e.ar * stretch, rw / rh));
    let w, h;
    if (rw / rh > ar) { h = rh; w = rh * ar; } else { w = rw; h = rw / ar; }
    const x = r[0] + (rw - w) / 2, y = r[1] + (rh - h) / 2;
    const L = bestLod(e, w * pxScale), cw = L.width, ch = L.height, k = 2; // k: pixel di margine per evitare l'antialias del bordo
    X.drawImage(L, x, y, w, h);
    const ov = 0.5 / pxScale; // mezzo pixel di sovrapposizione: niente righe sottili tra bandiera e prolungamento
    const x0 = Math.min(R[0], r[0]), y0 = Math.min(R[1], r[1]), x1 = Math.max(R[2], r[2]), y1 = Math.max(R[3], r[3]);
    const L0 = x - x0, R0 = x1 - (x + w), T0 = y - y0, B0 = y1 - (y + h);
    // lati: la prima e l'ultima colonna proseguono a sinistra e a destra, la prima e l'ultima riga sopra e sotto
    if (L0 > ov) X.drawImage(L, k, 0, 1, ch, x0, y, L0 + ov, h);
    if (R0 > ov) X.drawImage(L, cw - k - 1, 0, 1, ch, x + w - ov, y, R0 + ov, h);
    if (T0 > ov) X.drawImage(L, 0, k, cw, 1, x, y0, w, T0 + ov);
    if (B0 > ov) X.drawImage(L, 0, ch - k - 1, cw, 1, x, y + h - ov, w, B0 + ov);
    // angoli: il pixel d'angolo della bandiera
    if (L0 > ov && T0 > ov) X.drawImage(L, k, k, 1, 1, x0, y0, L0 + ov, T0 + ov);
    if (R0 > ov && T0 > ov) X.drawImage(L, cw - k - 1, k, 1, 1, x + w - ov, y0, R0 + ov, T0 + ov);
    if (L0 > ov && B0 > ov) X.drawImage(L, k, ch - k - 1, 1, 1, x0, y + h - ov, L0 + ov, B0 + ov);
    if (R0 > ov && B0 > ov) X.drawImage(L, cw - k - 1, ch - k - 1, 1, 1, x + w - ov, y + h - ov, R0 + ov, B0 + ov);
  }

  // Bandiera di un impero: stesa su tutto il riquadro r, allungata quanto serve, mai tagliata e senza colori aggiunti.
  // Niente più bordi prolungati né tinte unite ai lati (Messico sugli Stati Uniti con California verde e sud in
  // tinta unita; Andrea 13/11/2026: "piuttosto teniamole stretchate, ma nessun altro colore oltre alla bandiera").
  function fillFlag(X, src, r, pxScale) {
    const e = flagEntry(src), w = r[2] - r[0], h = r[3] - r[1];
    if (!(w > 0 && h > 0)) return;
    const ov = 0.75 / pxScale; // un pixel scarso di margine: niente orlo trasparente sulla costa al bordo del riquadro
    if (!e.ready) { X.fillStyle = e.avg; X.fillRect(r[0] - ov, r[1] - ov, w + 2 * ov, h + 2 * ov); return; }
    X.drawImage(bestLod(e, Math.max(w, h * e.ar) * pxScale), r[0] - ov, r[1] - ov, w + 2 * ov, h + 2 * ov);
  }

  // ---------------- proiezione e geometrie ----------------
  const MERC = { type: "MultiPoint", coordinates: [[-180, -57], [180, 83]] };
  function makeProjection(kind) {
    if (kind === "mercator") return d3.geoMercator().fitWidth(W0, MERC);
    if (kind === "equalEarth") return d3.geoEqualEarth().fitWidth(W0, { type: "Sphere" });
    return d3.geoNaturalEarth1().fitWidth(W0, { type: "Sphere" });
  }
  const union = (a, b) => (a ? [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])] : b.slice());
  const inside = (b, r, s) => b[0] >= r[0] - s && b[1] >= r[1] - s && b[2] <= r[2] + s && b[3] <= r[3] + s;
  const gap = (a, b) => Math.max(0, a[0] - b[2], b[0] - a[2], a[1] - b[3], b[1] - a[3]);
  const vis = (b, v) => !(b[2] < v[0] || b[0] > v[2] || b[3] < v[1] || b[1] > v[3]);

  M.build = function (kind) {
    const topo = window.GEO_DATA.topology;
    const fc = topojson.feature(topo, topo.objects.countries);
    const proj = makeProjection(kind);
    const gp = d3.geoPath(proj);
    topoRef = topo; gpath = gp; geomById = {};
    for (const g of topo.objects.countries.geometries) geomById[g.id] = g;
    const sb = gp.bounds(kind === "mercator" ? MERC : { type: "Sphere" });
    H0 = sb[1][1];
    C = {};
    let all = "";
    for (const f of fc.features) {
      const polys = [];
      let str = "";
      const coords = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
      for (const pc of coords) {
        const g = { type: "Polygon", coordinates: pc };
        const s = gp(g);
        if (!s) continue;
        const bb = gp.bounds(g);
        const b = [bb[0][0], bb[0][1], bb[1][0], bb[1][1]];
        if (!isFinite(b[0])) continue;
        polys.push({ p: new Path2D(s), b, a: Math.abs(gp.area(g)) || 0, c: gp.centroid(g) });
        str += s;
      }
      if (!polys.length) continue;
      polys.sort((x, y) => y.a - x.a);
      const L = polys[0];
      const lw = Math.max(L.b[2] - L.b[0], L.b[3] - L.b[1]);
      let core = null, b = null, a = 0;
      for (const p of polys) {
        b = union(b, p.b); a += p.a;
        if (p === L || (p.a >= 0.12 * L.a && gap(p.b, L.b) < lw * 0.6)) core = union(core, p.b);
      }
      const label = isFinite(L.c[0]) ? L.c : [(L.b[0] + L.b[2]) / 2, (L.b[1] + L.b[3]) / 2];
      C[f.id] = { id: f.id, polys, path: new Path2D(str), str, b, core, a, label, tiny: a < 10 };
      all += str;
    }
    allPath = new Path2D(all);
    firmaRegioni = null;
    ultimoOwner = undefined;
    formeAccorpate = new Map();
    contorniAccorpati = new Map();
    clusterCache.clear(); clusterSet = new Set(); clusters = []; clusterOf = {};
    GD.centroid = (id) => (C[id] ? C[id].label : null);
    M.project = (ll) => proj(ll); // [lon, lat] → coordinate mondo (sito: rotte navali e aeree)
    if (zoom && sw) { setExtents(); makeBitmap(); M.home(0); }
  };

  // ---------------- imperi (gruppi contigui dello stesso proprietario) ----------------
  M.rebuild = function () {
    const G = GD.game, own = G.state.owner;
    if (regioni) aggiornaFormeVisibili(true);
    vcol = vmode === "ideo" && GD.viewColors ? GD.viewColors() : null;
    const byO = {};
    for (const id in own) if (C[id]) (byO[own[id]] = byO[own[id]] || []).push(id);
    const next = [];
    const nextOf = {};
    for (const o in byO) {
      const ids = byO[o];
      const set = new Set(ids), seen = new Set();
      for (const s of ids) {
        if (seen.has(s)) continue;
        const grp = [s]; seen.add(s);
        for (let i = 0; i < grp.length; i++) {
          const t = grp[i], madre = M.idVisibile(t);
          const vicini = madre === t && !formeAccorpate.has(t) ? GD.META[t].land : [...GD.META[t].land, ...(gruppiVisibili.get(madre) || [])];
          for (const n of vicini) if (set.has(n) && !seen.has(n)) { seen.add(n); grp.push(n); }
        }
        grp.sort();
        const key = o + "|" + grp.join(",");
        let cl = clusterCache.get(key);
        if (!cl) { cl = makeCluster(o, grp); clusterCache.set(key, cl); }
        next.push(cl);
        for (const id of grp) nextOf[id] = cl;
      }
    }
    // riquadri da ridisegnare nella bitmap
    const nextSet = new Set(next);
    for (const cl of next) {
      const src = vcol ? "c:" + (vcol[cl.o] || "") : G.flagSrc(cl.o);
      if (!clusterSet.has(cl) || cl.src !== src) { bmpRects.push(cl.b); cl.src = src; }
    }
    for (const cl of clusterSet) if (!nextSet.has(cl)) bmpRects.push(cl.b);
    const byO2 = {};
    for (const cl of next) (byO2[cl.o] = byO2[cl.o] || []).push(cl);
    for (const o in byO2) {
      const list = byO2[o].sort((a, b) => b.area - a.area);
      let er = list[0].rect.slice();
      const main = new Set([list[0]]);
      for (let grew = true; grew; ) {
        grew = false;
        for (const cl of list) {
          if (main.has(cl)) continue;
          const s = Math.max(er[2] - er[0], er[3] - er[1]);
          if (gap(cl.rect, er) <= s * 0.3) { er = union(er, cl.rect); main.add(cl); grew = true; }
        }
      }
      for (const cl of list) {
        const key = main.has(cl) ? er.map((v) => v.toFixed(1)).join(",") : "solo";
        if (cl.erKey !== key && cl.erKey !== undefined) bmpRects.push(cl.b);
        cl.erKey = key;
        cl.er = main.has(cl) ? er : null;
      }
    }
    if (clusterCache.size > 4000) { clusterCache.clear(); for (const cl of next) clusterCache.set(cl.o + "|" + cl.ids.join(","), cl); }
    next.sort((a, b) => b.area - a.area);
    clusters = next; clusterSet = nextSet; clusterOf = nextOf;
    sceneVer++;
    if (!bmpLastFull) bmpFull = true;
    M.render();
  };
  function makeCluster(o, ids) {
    let str = "", b = null, area = 0, maxA = -1, big = null;
    for (const id of ids) { const c = C[id]; str += c.str; b = union(b, c.b); area += c.a; if (c.a > maxA) { maxA = c.a; big = c; } }
    let rect = null;
    for (const id of ids) if (C[id].a >= maxA * 0.02) rect = union(rect, C[id].core);
    const slack = Math.max(rect[2] - rect[0], rect[3] - rect[1]) * 0.01;
    const outliers = [];
    for (const id of ids) for (const p of C[id].polys) if (!inside(p.b, rect, slack)) outliers.push(p);
    // forma unica: i confini interni tra territori dello stesso impero spariscono
    let path = null;
    if (ids.length > 1) {
      try {
        const s = gpath(topojson.merge(topoRef, ids.map((id) => geomById[id]).filter(Boolean)));
        if (s) path = new Path2D(s);
      } catch (e) {}
    }
    return { o, ids, path: path || new Path2D(str), b, rect, outliers, area, label: big.label, multi: ids.length > 1 };
  }

  // k = scala mondo→pixel CSS; pxs = pixel reali per unità mondo
  function drawCluster(X, cl, pxs, src, erO) {
    if (vcol) { X.fillStyle = vcol[cl.o] || "#3d4b55"; X.fill(cl.path); return; }
    src = src || GD.game.flagSrc(cl.o);
    // riquadro: quello comune del corpo principale dell'impero; i pezzi staccati e lontani usano il proprio
    const er = (erO !== undefined ? erO : cl.er) || cl.rect;
    X.save();
    X.clip(cl.path);
    fillFlag(X, src, er, pxs);
    X.restore();
    // isole e pezzi fuori dal riquadro: ognuno con la bandiera intera in piccolo, mai una tinta unita
    const slack = Math.max(er[2] - er[0], er[3] - er[1]) * 0.01;
    for (const p of cl.outliers) {
      if (inside(p.b, er, slack)) continue;
      X.save(); X.clip(p.p); fillFlag(X, src, p.b, pxs); X.restore();
    }
  }
  function strokeBorders(X, list, pxs) {
    X.lineJoin = "round";
    X.strokeStyle = "rgba(6,12,18,0.88)"; X.lineWidth = 1.3 / pxs;
    for (const cl of list) X.stroke(cl.path);
  }

  // ---------------- bitmap del mondo ----------------
  function makeBitmap() {
    const w = Math.round(Math.min(quality().bmp, Math.max(2048, sw * dpr * 1.1)));
    if (!bmp) { bmp = document.createElement("canvas"); bctx = bmp.getContext("2d"); }
    bmp.width = w; bmp.height = Math.round((w * H0) / W0);
    S = w / W0;
    bmpFull = true;
  }
  function paintBitmap(rect) {
    const X = bctx, own = GD.game.state.owner;
    X.setTransform(S, 0, 0, S, 0, 0);
    X.save();
    if (rect) {
      const p = 14 / S;
      rect = [rect[0] - p, rect[1] - p, rect[2] + p, rect[3] + p];
      X.beginPath(); X.rect(rect[0], rect[1], rect[2] - rect[0], rect[3] - rect[1]); X.clip();
      X.clearRect(rect[0], rect[1], rect[2] - rect[0], rect[3] - rect[1]);
    } else X.clearRect(0, 0, W0, H0);
    const v = rect || [-1e9, -1e9, 1e9, 1e9];
    // alone costiero
    X.lineJoin = "round";
    X.strokeStyle = "rgba(120,210,255,0.07)"; X.lineWidth = 14 / S; X.stroke(allPath);
    X.strokeStyle = "rgba(150,225,255,0.11)"; X.lineWidth = 5 / S; X.stroke(allPath);
    X.fillStyle = "#2a3a44";
    for (const id in C) if (own[id] == null && vis(C[id].b, v)) X.fill(C[id].path);
    const list = clusters.filter((cl) => vis(cl.b, v));
    paintingBitmap = true;
    for (const cl of list) drawCluster(X, cl, S);
    paintingBitmap = false;
    strokeBorders(X, list, S);
    X.restore();
  }
  function updateBitmap() {
    const now = performance.now();
    if (bmpRects.length > 12) bmpFull = true;
    if (!bmpFull && bmpRects.length) {
      let u = null;
      for (const r of bmpRects) u = union(u, r);
      if ((u[2] - u[0]) * (u[3] - u[1]) > W0 * H0 * 0.4) bmpFull = true;
      else { paintBitmap(u); bmpRects = []; sceneVer++; }
    }
    if (bmpFull) {
      if (now - bmpLastFull < 300 && bmpLastFull) { clearTimeout(bmpTimer); bmpTimer = setTimeout(M.render, 320 - (now - bmpLastFull)); return; }
      paintBitmap(null); bmpFull = false; bmpRects = []; bmpLastFull = now; sceneVer++;
    }
  }
  function invalidate() { bmpFull = true; sceneVer++; M.render(); }
  M.invalidate = invalidate;

  // ---------------- rendering ----------------
  // Scena = bitmap (o dettaglio vettoriale) + oscuramento + contendenti evidenziati.
  // La scena viene memorizzata in "vcache" e riusata finché la camera non cambia zoom.
  let vcan = null, vctx = null, vT = null, vRect = null, vVer = -1, vTime = 0;
  let lastZoomEvt = 0, settleTimer = 0;
  const MARGIN = 0.1;

  M.render = function () { if (!raf) raf = requestAnimationFrame(draw); };
  const viewOf = (t, m = 0) => {
    const k = t.k, mx = sw * m, my = sh * m;
    return [(-mx - t.x) / k, (-my - t.y) / k, (sw + mx - t.x) / k, (sh + my - t.y) / k];
  };

  function sceneTo(X, t, w, h) {
    const G = GD.game, own = G.state.owner, k = t.k, pxs = k * dpr, v = [-t.x / k, -t.y / k, (w / dpr - t.x) / k, (h / dpr - t.y) / k];
    X.setTransform(1, 0, 0, 1, 0, 0);
    X.clearRect(0, 0, w, h);
    X.setTransform(pxs, 0, 0, pxs, dpr * t.x, dpr * t.y);
    X.imageSmoothingEnabled = true; X.imageSmoothingQuality = "medium";
    X.drawImage(bmp, 0, 0, W0, H0);
    if (pxs > S * 1.6) {
      X.fillStyle = "#2a3a44";
      for (const id in C) if (own[id] == null && vis(C[id].b, v)) X.fill(C[id].path);
      const list = clusters.filter((cl) => vis(cl.b, v) && cl.area * k * k > 30);
      for (const cl of list) drawCluster(X, cl, pxs);
      strokeBorders(X, list, pxs);
    }
    if (fight) {
      if (G.settings.dimOthers) {
        X.setTransform(1, 0, 0, 1, 0, 0);
        X.fillStyle = "rgba(3,12,20,0.58)"; X.fillRect(0, 0, w, h);
        X.setTransform(pxs, 0, 0, pxs, dpr * t.x, dpr * t.y);
        const { A, D, bA, bD } = fo();
        const hl = clusters.filter((cl) => inBlock(cl, A, bA) || inBlock(cl, D, bD));
        for (const cl of hl) drawCluster(X, cl, pxs);
        strokeBorders(X, hl, pxs);
      }
      const { A, D, bA, bD } = fo();
      if (D != null && D !== A) glowOwner(X, D, "#4d8dff", 2.4, 14, k, bD);
      if (A != null) glowOwner(X, A, "#ff4b4b", 2.4, 14, k, bA);
    } else if (annuncio && spot == null) {
      glowOwner(X, annuncio.d, "#4d8dff", 2.4, 14, k);
      glowOwner(X, annuncio.a, "#ff4b4b", 2.4, 14, k);
    } else if (spot != null) {
      X.setTransform(1, 0, 0, 1, 0, 0);
      X.fillStyle = "rgba(3,12,20,0.66)"; X.fillRect(0, 0, w, h);
      X.setTransform(pxs, 0, 0, pxs, dpr * t.x, dpr * t.y);
      const hl = clusters.filter((cl) => cl.o === spot);
      for (const cl of hl) drawCluster(X, cl, pxs);
      strokeBorders(X, hl, pxs);
      glowOwner(X, spot, "#ffd36b", 2.4, 14, k, null);
    }
  }
  // proprietari in lotta; in modalità "impero" solo il pezzo raggiungibile a piedi (bA, bD) si illumina
  const fo = () => {
    const G = GD.game, own = G.state.owner;
    const A = fight && fight.a ? own[fight.a] : undefined, D = fight && fight.d ? own[fight.d] : undefined;
    const emp = G.settings.takes === "empire" && G.block;
    return { A, D, bA: emp && A != null ? new Set(G.takeBlock(fight.a, A)) : null, bD: emp && D != null ? new Set(G.takeBlock(fight.d, D)) : null };
  };
  const inBlock = (cl, o, set) => cl.o === o && (!set || cl.ids.some((i) => set.has(i)));
  function glowOwner(X, o, col, w, blur, k, set) {
    const ps = clusters.filter((cl) => inBlock(cl, o, set)).map((cl) => cl.path);
    X.save();
    X.lineJoin = "round";
    if (blur) { X.globalAlpha *= 0.28; X.strokeStyle = col; X.lineWidth = (w + blur * 0.5) / k; for (const p of ps) X.stroke(p); X.globalAlpha /= 0.28; }
    X.strokeStyle = col; X.lineWidth = w / k;
    for (const p of ps) X.stroke(p);
    X.strokeStyle = "rgba(255,255,255,0.9)"; X.lineWidth = 0.9 / k;
    for (const p of ps) X.stroke(p);
    X.restore();
  }
  function glow(X, ids, col, w, blur, k) {
    const contorni = [...new Set(ids.map(M.idVisibile))].map(M.contornoVisibile).filter(Boolean);
    X.save();
    X.lineJoin = "round";
    if (blur) { X.globalAlpha *= 0.28; X.strokeStyle = col; X.lineWidth = (w + blur * 0.5) / k; for (const p of contorni) X.stroke(p); X.globalAlpha /= 0.28; }
    X.strokeStyle = col; X.lineWidth = w / k;
    for (const p of contorni) X.stroke(p);
    X.strokeStyle = "rgba(255,255,255,0.9)"; X.lineWidth = 0.9 / k;
    for (const p of contorni) X.stroke(p);
    X.restore();
  }
  function renderVcache() {
    const w = Math.round(sw * (1 + 2 * MARGIN) * dpr), h = Math.round(sh * (1 + 2 * MARGIN) * dpr);
    if (!vcan) { vcan = document.createElement("canvas"); vctx = vcan.getContext("2d"); }
    if (vcan.width !== w || vcan.height !== h) { vcan.width = w; vcan.height = h; }
    // trasformazione spostata del margine
    const t = { k: T.k, x: T.x + sw * MARGIN, y: T.y + sh * MARGIN };
    sceneTo(vctx, t, w, h);
    vT = { k: T.k, x: T.x, y: T.y };
    vRect = viewOf(vT, MARGIN);
    vVer = sceneVer;
    vTime = performance.now();
  }
  // massimo 60 disegni al secondo anche su schermi a 120/240 Hz
  let lastDraw = 0;
  function draw(ts) {
    raf = 0;
    if (!ctx || !GD.game.state || !bmp) return;
    if (ts && ts - lastDraw < 15.5) { raf = requestAnimationFrame(draw); return; }
    lastDraw = ts || performance.now();
    const G = GD.game, own = G.state.owner, k = T.k, pxs = k * dpr;
    const now = performance.now();
    if (M.disegnaPiatto) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(pxs, 0, 0, pxs, dpr * T.x, dpr * T.y);
      M.disegnaPiatto(ctx, k, { x: -T.x / k, y: -T.y / k, w: sw / k, h: sh / k });
      disegnaFlash(now, k, 10);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      disegnaImpulsi(now, k);
      if (pulses.length || flash) M.render();
      return;
    }
    const _t0 = performance.now(); updateBitmap(); const _t1 = performance.now();
    const moving = now - lastZoomEvt < 110;
    const view = viewOf(T);
    const sameZoom = vT && Math.abs(T.k / vT.k - 1) < 0.002;
    const covered = vRect && view[0] >= vRect[0] && view[1] >= vRect[1] && view[2] <= vRect[2] && view[3] <= vRect[3];
    const exact = vcan && vVer === sceneVer && sameZoom && covered;
    if (!exact && (!moving || !vcan)) renderVcache();
    const _t2 = performance.now(); if (M.trace) M.trace.push(["bmp", _t1 - _t0, "vc", _t2 - _t1]);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const fresh = vVer === sceneVer && Math.abs(T.k / vT.k - 1) < 0.002 && view[0] >= vRect[0] && view[1] >= vRect[1] && view[2] <= vRect[2] && view[3] <= vRect[3];
    if (!fresh) {
      // in movimento: bitmap del mondo sotto, scena precedente sopra (scalata)
      ctx.setTransform(pxs, 0, 0, pxs, dpr * T.x, dpr * T.y);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(bmp, 0, 0, W0, H0);
      if ((fight && G.settings.dimOthers) || (spot != null && !fight)) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = spot != null && !fight ? "rgba(3,12,20,0.66)" : "rgba(3,12,20,0.58)"; ctx.fillRect(0, 0, canvas.width, canvas.height); }
    }
    // la vcache copre il mondo nel rettangolo vRect: la disegno in coordinate mondo
    ctx.setTransform(pxs, 0, 0, pxs, dpr * T.x, dpr * T.y);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "medium";
    ctx.drawImage(vcan, vRect[0], vRect[1], vRect[2] - vRect[0], vRect[3] - vRect[1]);

    // ---- livelli animati (sempre dal vivo) ----
    // 1. la bandiera degli imperi coinvolti si "stira" dal vecchio al nuovo rettangolo
    stretches = stretches.filter((s) => now - s.t0 < s.dur);
    if (stretches.length) {
      const fw = fo(), hl = fight && G.settings.dimOthers ? new Set(clusters.filter((cl) => inBlock(cl, fw.A, fw.bA) || inBlock(cl, fw.D, fw.bD))) : null;
      for (const s of stretches) {
        const e = ease((now - s.t0) / s.dur);
        const r = s.from.map((v, i) => v + (s.to[i] - v) * e);
        const list = clusters.filter((cl) => cl.o === s.o && cl.er && (!hl || hl.has(cl)) && vis(cl.b, view));
        for (const cl of list) drawCluster(ctx, cl, pxs, null, r);
        strokeBorders(ctx, list, pxs);
      }
    }
    // 2. sul territorio conquistato la vecchia bandiera viene spinta via da un fronte che parte dal confine del vincitore
    fades = fades.filter((f) => now - f.t0 < f.dur);
    for (const f of fades) {
      if (!C[f.id]) continue;
      const e = ease((now - f.t0) / f.dur), rad = f.R0 + (f.R - f.R0) * e, b = C[f.id].b;
      ctx.save(); ctx.clip(C[f.id].path);
      const p = new Path2D();
      p.rect(b[0] - 1, b[1] - 1, b[2] - b[0] + 2, b[3] - b[1] + 2);
      p.moveTo(f.ox + rad, f.oy); p.arc(f.ox, f.oy, rad, 0, Math.PI * 2);
      ctx.save(); ctx.clip(p, "evenodd"); if (f.col) { ctx.fillStyle = f.col; ctx.fill(C[f.id].path); } else fillFlag(ctx, f.src, f.rect, pxs); ctx.restore();
      ctx.beginPath(); ctx.arc(f.ox, f.oy, rad, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255,255,255,${0.75 * (1 - e)})`; ctx.lineWidth = 2.2 / k; ctx.stroke();
      ctx.restore();
    }
    if (fades.length && fight) glow(ctx, fades.map((f) => f.id), "#7ee2a8", 2.4, 0, k);
    disegnaFlash(now, k, moving ? 0 : 16);
    if (hover && C[hover]) {
      // tutto l'impero del proprietario, non il singolo territorio
      const ho = GD.game.state.owner[hover];
      ctx.strokeStyle = "rgba(255,255,255,0.9)"; ctx.lineWidth = 1.6 / k; ctx.lineJoin = "round";
      if (ho == null) ctx.stroke(C[hover].path);
      else {
        const Gm = GD.game, E = Gm.ev();
        if (E.on && E.diplomacy && Gm.state.dip && !fight) {
          const al = new Set(Gm.allies(ho)), wr = new Set(Gm.wars(ho));
          ctx.save(); ctx.setLineDash([5 / k, 4 / k]); ctx.lineWidth = 1.5 / k;
          for (const cl of clusters) {
            if (al.has(cl.o)) { ctx.strokeStyle = "rgba(127,200,255,0.95)"; ctx.stroke(cl.path); }
            else if (wr.has(cl.o)) { ctx.strokeStyle = "rgba(255,120,100,0.95)"; ctx.stroke(cl.path); }
          }
          ctx.restore();
          ctx.strokeStyle = "rgba(255,255,255,0.9)"; ctx.lineWidth = 1.6 / k;
        }
        for (const cl of clusters) if (cl.o === ho) ctx.stroke(cl.path);
      }
    }

    if (vmode === "dip" && !fight) drawDiplomacy(k, pxs);
    // livello esterno in coordinate mondo (sito: tratte commerciali, web/js/rotte.js); l app sul PC non lo usa
    if (M.overlay) { ctx.setTransform(pxs, 0, 0, pxs, dpr * T.x, dpr * T.y); M.overlay(ctx, k, now, !!fight); }

    // ---- livello schermo ----
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawMarkers(k);
    disegnaImpulsi(now, k);
    const sn = G.settings.showNames;
    if (sn === "always" || sn === true || (sn === "fight" && fight)) drawLabels(k, sn === "fight");
    if (fades.length || pulses.length || flash || stretches.length) M.render();
    if (!fresh) { clearTimeout(settleTimer); settleTimer = setTimeout(M.render, 120); }
  }

  function disegnaFlash(now, k, blur) {
    if (!flash) return;
    const t = (now - flash.t0) / flash.dur;
    if (t >= 1) { flash = null; return; }
    ctx.globalAlpha = Math.min(1, 2.2 * (1 - t));
    glow(ctx, flash.ids, flash.col, 2.6, blur, k);
    ctx.globalAlpha = 1;
  }

  function disegnaImpulsi(now, k) {
    pulses = pulses.filter((p) => now - p.t0 < p.dur);
    for (const p of pulses) {
      const t = (now - p.t0) / p.dur;
      const x = p.x * k + T.x, y = p.y * k + T.y;
      ctx.beginPath(); ctx.arc(x, y, 8 + t * 70, 0, Math.PI * 2);
      ctx.strokeStyle = p.col; ctx.globalAlpha = 1 - t; ctx.lineWidth = 3 * (1 - t) + 1; ctx.stroke(); ctx.globalAlpha = 1;
    }
  }

  function drawDiplomacy(k, pxs) {
    const G = GD.game, st = G.state, d = st.dip || {};
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "rgba(3,12,20,0.55)"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(pxs, 0, 0, pxs, dpr * T.x, dpr * T.y);
    const anc = {};
    for (const cl of clusters) if (!anc[cl.o]) anc[cl.o] = cl.label; // cluster ordinati per area: il primo è il cuore dell'impero
    const used = new Set();
    ctx.lineCap = "round";
    for (const t of ["peace", "truce", "war", "ally"]) {
      for (const key in d) {
        const r = d[key];
        if (r.t !== t || (r.until != null && r.until < st.round)) continue;
        const i = key.indexOf("|"), a = anc[key.slice(0, i)], b = anc[key.slice(i + 1)];
        if (!a || !b) continue;
        used.add(key.slice(0, i)); used.add(key.slice(i + 1));
        const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, dx = b[0] - a[0], dy = b[1] - a[1];
        const cx = mx - dy * 0.15, cy = my + dx * 0.15; // leggero arco
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(cx, cy, b[0], b[1]);
        if (t === "ally") { ctx.setLineDash([]); ctx.strokeStyle = "rgba(127,200,255,0.95)"; ctx.lineWidth = 2.4 / k; }
        else if (t === "war") { ctx.setLineDash([7 / k, 5 / k]); ctx.strokeStyle = "rgba(255,110,95,0.95)"; ctx.lineWidth = 2 / k; }
        else { ctx.setLineDash([1 / k, 5 / k]); ctx.strokeStyle = "rgba(255,255,255,0.55)"; ctx.lineWidth = 2 / k; }
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);
    ctx.fillStyle = "#f4f7f9";
    for (const o of used) { const p = anc[o]; ctx.beginPath(); ctx.arc(p[0], p[1], 3.2 / k, 0, Math.PI * 2); ctx.fill(); }
  }

  // segnaposto dei micro-stati (sprite in cache)
  const sprites = new Map();
  function sprite(key, w, h, paint) {
    let s = sprites.get(key);
    if (s) return s;
    if (sprites.size > 900) sprites.clear();
    s = document.createElement("canvas");
    s.width = Math.ceil(w * dpr); s.height = Math.ceil(h * dpr);
    const x = s.getContext("2d"); x.scale(dpr, dpr); paint(x);
    sprites.set(key, s);
    return s;
  }
  function drawMarkers(k) {
    const G = GD.game, own = G.state.owner;
    const r = Math.round(Math.max(4, Math.min(9, 3 + (k / baseK) * 0.8)));
    const hoverO = hover != null ? own[hover] : undefined;
    for (const id in C) {
      const c = C[id];
      if (!c.tiny || own[id] == null || c.a * k * k > 250) continue;
      const x = c.label[0] * k + T.x, y = c.label[1] * k + T.y;
      if (x < -20 || y < -20 || x > sw + 20 || y > sh + 20) continue;
      const src = G.flagSrc(own[id]);
      const e = flagEntry(src);
      const sp = vcol ? null : e.ready ? sprite(src + "|" + r + "|" + dpr, r * 2 + 4, r * 2 + 4, (X) => {
        X.save(); X.beginPath(); X.arc(r + 2, r + 2, r, 0, Math.PI * 2); X.clip();
        drawFlag(X, src, [r + 2 - r * 1.4, 2, r + 2 + r * 1.4, r * 2 + 2], dpr); X.restore();
      }) : null;
      const fw = fo(), inFight = fight && ((own[id] === fw.A && (!fw.bA || fw.bA.has(id))) || (own[id] === fw.D && (!fw.bD || fw.bD.has(id))));
      const dim = (fight && G.settings.dimOthers && !inFight) || (!fight && spot != null && own[id] !== spot);
      ctx.globalAlpha = dim ? 0.35 : 1;
      if (sp) ctx.drawImage(sp, x - r - 2, y - r - 2, r * 2 + 4, r * 2 + 4);
      else if (vcol) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = vcol[own[id]] || "#3d4b55"; ctx.fill(); }
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.strokeStyle = id === hover || (hoverO != null && own[id] === hoverO) ? "#fff" : inFight ? (own[id] === fw.A ? "#ff4b4b" : "#4d8dff") : "rgba(255,255,255,0.75)";
      ctx.lineWidth = inFight ? 2.5 : 1.2;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  // onlyFight: solo i nomi dei due contendenti, sempre visibili
  function drawLabels(k, onlyFight) {
    const G = GD.game;
    const placed = [], named = new Set();
    let n = 0;
    const fw = fight ? fo() : {};
    const list = onlyFight ? clusters.filter((cl) => inBlock(cl, fw.A, fw.bA) || inBlock(cl, fw.D, fw.bD)) : clusters;
    for (const cl of list) {
      if (named.has(cl.o)) continue;
      const w = (cl.rect[2] - cl.rect[0]) * k, h = (cl.rect[3] - cl.rect[1]) * k;
      if (!onlyFight && (w < 70 || h < 22)) continue;
      const x = cl.label[0] * k + T.x, y = cl.label[1] * k + T.y;
      if (x < -100 || y < -40 || x > sw + 100 || y > sh + 40) continue;
      const name = G.name(cl.o);
      const fs = Math.round(onlyFight
        ? Math.max(14, Math.min(30, Math.sqrt(cl.area) * k * 0.09, (w * 0.9) / (name.length * 0.62)))
        : Math.max(10, Math.min(26, Math.sqrt(cl.area) * k * 0.09, (w * 0.9) / (name.length * 0.62))));
      const font = `700 ${fs}px "Segoe UI Variable Display","Segoe UI",system-ui,sans-serif`;
      const lw = Math.max(2.5, fs / 5);
      const sp = sprite("L|" + name + "|" + fs, 1, 1, () => {});
      if (!sp.ready) {
        const m = ctx; m.font = font;
        const tw = Math.ceil(m.measureText(name).width + lw * 2 + 4), th = Math.ceil(fs * 1.4 + lw);
        sp.width = Math.ceil(tw * dpr); sp.height = Math.ceil(th * dpr);
        const x2 = sp.getContext("2d"); x2.scale(dpr, dpr);
        x2.font = font; x2.textAlign = "center"; x2.textBaseline = "middle"; x2.lineJoin = "round";
        x2.strokeStyle = "rgba(5,12,18,0.85)"; x2.lineWidth = lw; x2.strokeText(name, tw / 2, th / 2);
        x2.fillStyle = "#f4f7f9"; x2.fillText(name, tw / 2, th / 2);
        sp.ready = true; sp.cw = tw; sp.ch = th;
      }
      const box = [x - sp.cw / 2, y - fs / 2 - 2, x + sp.cw / 2, y + fs / 2 + 2];
      if (placed.some((b) => !(box[2] < b[0] || box[0] > b[2] || box[3] < b[1] || box[1] > b[3]))) continue;
      placed.push(box); named.add(cl.o);
      const dim = (fight && G.settings.dimOthers && cl.o !== fw.A && cl.o !== fw.D) || (!fight && spot != null && cl.o !== spot);
      ctx.globalAlpha = dim ? 0.25 : 0.92;
      ctx.drawImage(sp, x - sp.cw / 2, y - sp.ch / 2, sp.cw, sp.ch);
      ctx.globalAlpha = 1;
      if (++n > 60) break;
    }
  }

  // ---------------- camera ----------------
  function setExtents() {
    const alto = M.spazioAlto?.() || 0; // spazio occupato in alto da barre fisse (Risiko, Andrea 29/11)
    const destra = M.spazioDestro?.() || 0; // colonna fissa a destra (Imperium, Andrea 01/12: potenze fuori dalla mappa)
    baseK = Math.min((sw - destra) / W0, (sh - alto) / H0) * 0.96;
    // M.zoomMassimo: limite di ingrandimento della pagina (Imperium, cartina fisica: oltre si sgrana)
    // M.copriSchermo (nuova interfaccia, Andrea 04/12): da lontano la cartina intera sta ferma al centro; zoomando ci si sposta solo dentro la cartina
    if (M.copriSchermo?.()) { baseK = Math.min(sw / W0, sh / H0) * 0.94; zoom.scaleExtent([baseK, baseK * (M.zoomMassimo?.() || 90)]).translateExtent([[0, 0], [W0, H0]]); return; }
    zoom.scaleExtent([baseK * 0.8, baseK * (M.zoomMassimo?.() || 90)]).translateExtent([[-W0 * 0.15, -H0 * 0.2], [W0 * 1.15, H0 * 1.2]]);
  }
  const homeT = () => { const alto = M.spazioAlto?.() || 0, destra = M.spazioDestro?.() || 0; return d3.zoomIdentity.translate((sw - destra - W0 * baseK) / 2, alto + (sh - alto - H0 * baseK) / 2 + (alto ? 0 : 10)).scale(baseK); };
  function go(t, dur) {
    if (!dur) { sel.interrupt(); sel.call(zoom.transform, t); return Promise.resolve(); }
    return sel.transition().duration(dur).ease(d3.easeCubicInOut).call(zoom.transform, t).end().catch(() => {});
  }
  M.home = (dur = 900) => { if (M.spazioAlto) setExtents(); return go(homeT(), dur); };
  M.zoomBy = (fattore) => sel.transition().duration(180).call(zoom.scaleBy, fattore);
  M.focus = function (ids, dur = 900, opts = {}) {
    let b = opts.box ? opts.box.slice() : null; // opts.box: riquadro in coordinate mondo (nuova interfaccia: zoom sul confine)
    if (!opts.box) for (const id of ids) if (C[id]) b = union(b, C[id].core);
    if (!b) return Promise.resolve();
    const top = opts.top ?? 80, bottom = opts.bottom ?? 250, left = opts.left || 0; // left: spazio occupato a sinistra (scheda)
    const vh = Math.max(200, sh - top - bottom), vw = (sw - left) * 0.86;
    const w = Math.max(b[2] - b[0], 4), h = Math.max(b[3] - b[1], 4);
    const k = Math.max(baseK, Math.min(baseK * (opts.maxZoom || 22), vw / w, vh / h) * 0.85);
    const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
    return go(d3.zoomIdentity.translate(left + (sw - left) / 2 - k * cx, top + vh / 2 - k * cy).scale(k), dur);
  };
  M.focusOwner = (o, dur) => M.focus(GD.game.ownedBy(o), dur, { top: 90, bottom: 90, maxZoom: 14 });

  // ---------------- effetti ----------------
  M.setFight = function (f) { fight = f; sceneVer++; M.render(); };
  M.fightOwners = () => (fight ? [GD.game.state.owner[fight.a], GD.game.state.owner[fight.d]] : null); // attaccante e difensore dello scontro in corso (sito: vista globo)
  // battaglia annunciata (Andrea 03/12): dal sorteggio ai dadi i due imperi hanno già i confini rosso (attacco) e blu
  // (difesa). x = { a, d } imperi; null spegne. Durante lo scontro vale il fronte vero (fight).
  let annuncio = null;
  M.setAnnuncio = function (x) {
    const k = x ? x.a + "|" + x.d : null;
    if (k === (annuncio && annuncio.k)) return;
    annuncio = x ? { a: x.a, d: x.d, k } : null; sceneVer++; M.render();
  };
  M.annuncioOwners = () => (!fight && annuncio ? [annuncio.a, annuncio.d] : null);
  // riflettore (sito, Andrea 14/11): un impero in luce, il resto del mondo in ombra; null lo spegne
  let spot = null;
  M.setSpot = function (o) { if (spot !== o) { spot = o == null ? null : o; sceneVer++; M.render(); } };
  M.refresh = function () { sceneVer++; M.render(); };
  M.snapshot = function (ids) {
    const out = {}, own = {};
    for (const id of ids) { const cl = clusterOf[id]; if (!cl) continue; out[id] = cl.er || cl.rect; if (cl.er) own[cl.o] = cl.er.slice(); }
    out.__own = own; out.__col = vcol;
    return out;
  };
  M.conquestFrom = function (ids, prevOwners, rects, dur = 900) {
    const t0 = performance.now(), G = GD.game, own = G.state.owner, D = dur * 1.5;
    const prevO = (rects && rects.__own) || {};
    for (const o in prevO) {
      const cl = clusters.find((c) => c.o === o && c.er);
      if (!cl) continue;
      const from = prevO[o], to = cl.er.slice();
      if (from.every((v, i) => Math.abs(v - to[i]) < 0.05)) continue;
      stretches = stretches.filter((s) => s.o !== o);
      stretches.push({ o, from, to, t0, dur: D });
    }
    for (const id of ids) {
      if (!C[id]) continue;
      // il fronte parte dal territorio vicino del vincitore (preferibilmente via terra)
      const w = own[id], nb = (G.adj[id] || []).filter((n) => own[n] === w && C[n]);
      const src = nb.find((n) => GD.META[id].land.includes(n)) || nb[0];
      const b = C[id].b, c = src ? C[src].label : [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
      const [ox, oy] = c;
      const R0 = Math.hypot(Math.max(b[0] - ox, 0, ox - b[2]), Math.max(b[1] - oy, 0, oy - b[3]));
      let R = 0;
      for (const x of [b[0], b[2]]) for (const y of [b[1], b[3]]) R = Math.max(R, Math.hypot(x - ox, y - oy));
      const oc = rects && rects.__col;
      fades.push({ id, src: G.flagSrc(prevOwners[id]), col: vcol ? (oc && oc[prevOwners[id]]) || "#3d4b55" : null, rect: rects[id] || C[id].core, t0, dur: D, ox, oy, R0, R: R + 1 });
      pulses.push({ x: C[id].label[0], y: C[id].label[1], col: "#7ee2a8", t0, dur: 1100 });
    }
    M.render();
  };
  M.flash = function (ids, col = "#f5c76b", dur = 1600) { flash = { ids, col, t0: performance.now(), dur }; M.render(); };
  M.pulse = function (id, col = "#f5c76b") { if (C[id]) { pulses.push({ x: C[id].label[0], y: C[id].label[1], col, t0: performance.now(), dur: 1200 }); M.render(); } };

  // ---------------- input ----------------
  M.pick = function (sx, sy) {
    const scelta = M.bersaglioPiatto?.(sx, sy, T);
    if (scelta) return M.idVisibile(scelta);
    const k = T.k, own = GD.game.state.owner;
    for (const id in C) {
      const c = C[id];
      if (!c.tiny || own[id] == null || M.idVisibile(id) !== id || c.a * k * k > 250) continue;
      const x = c.label[0] * k + T.x, y = c.label[1] * k + T.y;
      if ((sx - x) ** 2 + (sy - y) ** 2 < 100) return id;
    }
    const wx = (sx - T.x) / k, wy = (sy - T.y) / k;
    let best = null;
    for (const id in C) {
      const b = C[id].b;
      if (wx < b[0] || wx > b[2] || wy < b[1] || wy > b[3]) continue;
      if (hitCtx.isPointInPath(C[id].path, wx, wy) && (!best || C[id].a < C[best].a)) best = id;
    }
    return M.idVisibile(best);
  };
  M.labelOf = (id) => (C[id] ? C[id].label : null);
  M.proiezionePiatta = () => gpath.projection();
  M.pathOf = (id) => (C[id] ? C[id].path : null); // contorno del territorio (Path2D, coordinate mondo) // centro del territorio in coordinate mondo (sito: truppe di "La tua potenza")
  M.contornoVisibile = (id) => {
    M.formeAccorpate();
    const t = M.idVisibile(id);
    return contorniAccorpati.get(t) || M.pathOf(t);
  };
  M.setHover = function (id) { if (id !== hover) { hover = id; M.render(); } };

  function makeBackground() {
    // oceano: gradiente + "nuvole" morbide, come sfondo CSS (costo zero per frame)
    const n = document.createElement("canvas"); n.width = 64; n.height = 36;
    const x = n.getContext("2d"), d = x.createImageData(64, 36);
    for (let i = 0; i < d.data.length; i += 4) { const v = 120 + Math.random() * 135; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 28; }
    x.putImageData(d, 0, 0);
    const big = document.createElement("canvas"); big.width = 640; big.height = 360;
    const bx = big.getContext("2d"); bx.imageSmoothingQuality = "high"; bx.drawImage(n, 0, 0, 640, 360);
    document.body.style.background = `url(${big.toDataURL()}) center/cover no-repeat, radial-gradient(ellipse at 50% 45%, #1d5a70 0%, #143f52 55%, #0a2230 100%)`;
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, quality().dpr);
    const wasHome = Math.abs(T.k - baseK) < baseK * 0.05;
    sw = window.innerWidth; sh = window.innerHeight;
    canvas.width = Math.round(sw * dpr); canvas.height = Math.round(sh * dpr);
    canvas.style.width = sw + "px"; canvas.style.height = sh + "px";
    setExtents();
    makeBitmap();
    if (wasHome || !M._ready) M.home(0);
    M._ready = true;
    M.render();
  }

  M.init = function (cv, onClick, onHover) {
    canvas = cv;
    ctx = canvas.getContext("2d");
    hitCtx = document.createElement("canvas").getContext("2d");
    sel = d3.select(canvas);
    zoom = d3.zoom()
      .clickDistance(5)
      // M.zoomBloccato: la pagina può fermare lo zoom (Imperium: mentre si trascina un ordine da un territorio)
      .filter((e) => !M.zoomBloccato?.() && (!e.ctrlKey || e.type === "wheel") && !e.button)
      .on("start", (e) => { if (e.sourceEvent) interacting = true; })
      .on("zoom", (e) => { T = e.transform; lastZoomEvt = performance.now(); M.render(); })
      .on("end", () => { interacting = false; clearTimeout(idleTimer); idleTimer = setTimeout(processLods, 120); setTimeout(M.render, 130); });
    sel.call(zoom).on("dblclick.zoom", null);
    makeBackground();
    M.build(GD.game.settings.projection);
    resize();
    let rs;
    window.addEventListener("resize", () => { clearTimeout(rs); rs = setTimeout(resize, 120); });
    canvas.addEventListener("click", (e) => onClick && onClick(M.pick(e.clientX, e.clientY), e));
    let mv = 0;
    canvas.addEventListener("pointermove", (e) => {
      if (mv) return;
      mv = requestAnimationFrame(() => {
        mv = 0;
        const id = interacting ? null : M.pick(e.clientX, e.clientY);
        if (!M.disegnaPiatto) M.setHover(id);
        onHover?.(id, e);
      });
    });
    canvas.addEventListener("pointerleave", () => { M.setHover(null); onHover && onHover(null); });
    setInterval(() => { if (!interacting && lodQueue.size) processLods(); }, 300);
  };
  function quality() {
    const q = GD.game.settings.quality;
    return q === "alta" ? { dpr: 2, bmp: 4096 } : q === "bassa" ? { dpr: 1, bmp: 2048 } : { dpr: 1.25, bmp: 3072 };
  }
  M.applyQuality = function () { resize(); };
  // contatore fps (tasto F)
  let fpsOn = false, fpsN = 0, fpsT = 0, fpsWorst = 0, fpsLast = 0;
  M.toggleFps = function () {
    fpsOn = !fpsOn;
    const el = document.getElementById("fps");
    el.classList.toggle("hidden", !fpsOn);
    if (!fpsOn) return;
    fpsT = fpsLast = performance.now(); fpsN = 0; fpsWorst = 0;
    const loop = (t) => {
      if (!fpsOn) return;
      fpsN++; fpsWorst = Math.max(fpsWorst, t - fpsLast); fpsLast = t;
      if (t - fpsT > 1000) {
        el.textContent = `${Math.round((fpsN * 1000) / (t - fpsT))} fps · peggiore ${Math.round(fpsWorst)} ms\nschermo ${sw}×${sh} · dpr ${dpr} · mappa ${bmp ? bmp.width : 0}px`;
        fpsT = t; fpsN = 0; fpsWorst = 0;
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  };
  M.flagEntry = flagEntry;
  M.fitFlag = function (image, x, y, maxWidth, maxHeight) {
    const src = image.getAttribute?.("src");
    const cached = src && flags.get(src);
    const ratio = cached?.ready ? cached.ar : src ? aspectOf(src, image) : image.width / image.height;
    const width = Math.min(maxWidth, maxHeight * ratio);
    const height = width / ratio;
    return [x + (maxWidth - width) / 2, y + (maxHeight - height) / 2, width, height];
  };
  M.setView = function (mode) { vmode = mode || "flags"; if (GD.game.state) M.rebuild(); invalidate(); };
  M.getView = () => vmode;
  M.state = () => ({ k: T.k, baseK, S, dpr, clusters: clusters.length, W0 });
})();
