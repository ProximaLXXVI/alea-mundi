// Monumenti in "3D semplificato ma colorato" (Andrea 17/11): ogni monumento è un piccolo modello isometrico con facce
// illuminate da sinistra (alto chiaro, fronte medio, lato scuro), colori veri e un contorno morbido per leggerlo bene
// anche piccolo. Disegnati UNA volta su una tela 200×200 (unità 0-100, base a y ≈ 90) e poi riusati come immagine:
// sul globo costano un drawImage. window.GD_MONUMENTI.sprite(id) → tela, o null se l'id non c'è.
(function () {
  "use strict";
  let X = null;
  const LINE = "rgba(28,18,40,0.55)";
  const rgb = (h) => (h[0] === "#" ? [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) : (h.match(/\d+/g) || [0, 0, 0]).slice(0, 3).map(Number)); // "#rrggbb" o "rgb(r,g,b)"
  // f > 0 schiarisce verso il bianco, f < 0 scurisce verso il nero
  const tone = (h, f) => "rgb(" + rgb(h).map((v) => Math.round(f >= 0 ? v + (255 - v) * f : v * (1 + f))).join(",") + ")";
  function poly(pts, col, stroke = true) {
    X.beginPath(); pts.forEach(([x, y], i) => (i ? X.lineTo(x, y) : X.moveTo(x, y))); X.closePath();
    X.fillStyle = col; X.fill();
    if (stroke) { X.strokeStyle = LINE; X.lineWidth = 0.9; X.lineJoin = "round"; X.stroke(); }
  }
  // parallelepipedo isometrico: (x, y) = spigolo basso-sinistro del fronte; la profondità sale verso destra
  function box(x, y, w, h, d, c) {
    const dx = d * 0.6, dy = d * 0.35;
    poly([[x, y], [x + w, y], [x + w + dx, y - dy], [x + w + dx, y - h - dy], [x + dx, y - h - dy], [x, y - h]], c); // sagoma
    poly([[x + w, y], [x + w + dx, y - dy], [x + w + dx, y - h - dy], [x + w, y - h]], tone(c, -0.3));
    poly([[x, y - h], [x + w, y - h], [x + w + dx, y - h - dy], [x + dx, y - h - dy]], tone(c, 0.25));
    poly([[x, y], [x + w, y], [x + w, y - h], [x, y - h]], c);
  }
  function ell(cx, cy, rx, ry, col, stroke = true) {
    X.beginPath(); X.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); X.fillStyle = col; X.fill();
    if (stroke) { X.strokeStyle = LINE; X.lineWidth = 0.9; X.stroke(); }
  }
  const ombra = (cx, cy, rx, ry) => ell(cx, cy, rx, ry, "rgba(0,0,0,0.28)", false);
  function lucido(x0, x1, col, f0 = 0.3, f1 = -0.3) { const g = X.createLinearGradient(x0, 0, x1, 0); g.addColorStop(0, tone(col, f0)); g.addColorStop(1, tone(col, f1)); return g; }
  function cupola(cx, by, r, col) {
    const g = X.createRadialGradient(cx - r * 0.4, by - r * 0.7, r * 0.1, cx, by - r * 0.3, r * 1.15);
    g.addColorStop(0, tone(col, 0.5)); g.addColorStop(1, tone(col, -0.3));
    X.beginPath(); X.moveTo(cx - r, by); X.arc(cx, by, r, Math.PI, 0); X.closePath(); X.fillStyle = g; X.fill(); X.strokeStyle = LINE; X.lineWidth = 0.9; X.stroke();
  }
  function cipolla(cx, by, w, h, col) {
    const g = X.createRadialGradient(cx - w * 0.2, by - h * 0.6, 1, cx, by - h * 0.4, w);
    g.addColorStop(0, tone(col, 0.55)); g.addColorStop(1, tone(col, -0.3));
    X.beginPath(); X.moveTo(cx - w * 0.3, by);
    X.bezierCurveTo(cx - w * 0.75, by - h * 0.35, cx - w * 0.55, by - h * 0.75, cx, by - h);
    X.bezierCurveTo(cx + w * 0.55, by - h * 0.75, cx + w * 0.75, by - h * 0.35, cx + w * 0.3, by);
    X.closePath(); X.fillStyle = g; X.fill(); X.strokeStyle = LINE; X.lineWidth = 0.9; X.stroke();
  }
  function bocciolo(cx, by, w, h, col) {
    const g = lucido(cx - w / 2, cx + w / 2, col, 0.25, -0.3);
    X.beginPath(); X.moveTo(cx - w / 2, by);
    X.bezierCurveTo(cx - w / 2, by - h * 0.6, cx - w * 0.2, by - h * 0.85, cx, by - h);
    X.bezierCurveTo(cx + w * 0.2, by - h * 0.85, cx + w / 2, by - h * 0.6, cx + w / 2, by);
    X.closePath(); X.fillStyle = g; X.fill(); X.strokeStyle = LINE; X.lineWidth = 0.9; X.stroke();
    X.strokeStyle = tone(col, -0.35); X.lineWidth = 0.6;
    for (let i = 1; i < 5; i++) { const y = by - (h * i) / 5, ww = (w / 2) * (1 - (i / 5) ** 1.6); X.beginPath(); X.moveTo(cx - ww, y); X.lineTo(cx + ww, y); X.stroke(); }
  }
  function stella(cx, cy, r, col) {
    const p = [];
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r; p.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]); }
    poly(p, col);
  }
  // archi lungo la metà anteriore di un'ellisse (Colosseo, stadio)
  function anello(cx, cy, rx, ry, H, col) {
    X.beginPath(); X.ellipse(cx, cy, rx, ry, 0, 0, Math.PI); X.lineTo(cx - rx, cy + H); X.ellipse(cx, cy + H, rx, ry, 0, Math.PI, 0, true); X.closePath();
    X.fillStyle = lucido(cx - rx, cx + rx, col, 0.2, -0.35); X.fill(); X.strokeStyle = LINE; X.lineWidth = 0.9; X.stroke();
  }

  const D = {
    colosseo() {
      ombra(50, 88, 46, 8);
      const s = "#d8b67c";
      anello(50, 58, 42, 17, 24, s);
      ell(50, 58, 42, 17, tone(s, 0.3));
      ell(50, 60, 33, 12.5, tone(s, -0.18));
      ell(50, 62, 19, 6.5, "#ecd49e");
      X.fillStyle = "rgba(90,60,30,0.85)";
      for (let r = 0; r < 3; r++) for (let i = 0; i <= 11; i++) {
        const t = Math.PI * (0.05 + (0.9 * i) / 11), sx = Math.sin(t), x = 50 + 42 * Math.cos(t), y = 58 + 17 * sx + 3 + r * 7;
        const ww = 1 + 2.6 * sx; X.beginPath(); X.moveTo(x - ww / 2, y + 4.6); X.lineTo(x - ww / 2, y + 1.4); X.arc(x, y + 1.4, ww / 2, Math.PI, 0); X.lineTo(x + ww / 2, y + 4.6); X.closePath(); X.fill();
      }
    },
    eiffel() {
      ombra(50, 90, 28, 5);
      const b = "#9a6440";
      X.save();
      poly([[18, 91], [82, 91], [59, 50], [41, 50]], lucido(18, 82, b));
      X.globalCompositeOperation = "destination-out";
      X.beginPath(); X.moveTo(31, 92); X.quadraticCurveTo(50, 56, 69, 92); X.closePath(); X.fill();
      X.restore();
      X.beginPath(); X.moveTo(31, 91); X.quadraticCurveTo(50, 57, 69, 91); X.strokeStyle = LINE; X.lineWidth = 0.9; X.stroke();
      box(37, 52, 26, 3, 6, tone(b, 0.15));
      poly([[42, 49], [58, 49], [54, 27], [46, 27]], lucido(42, 58, b));
      box(44.5, 28, 11, 2.5, 4, tone(b, 0.15));
      poly([[46.2, 25.5], [53.8, 25.5], [51.2, 8], [48.8, 8]], lucido(46, 54, b));
      poly([[49.4, 8], [50.6, 8], [50.3, 1], [49.7, 1]], tone(b, -0.2));
      X.save(); X.strokeStyle = "rgba(255,225,190,0.35)"; X.lineWidth = 0.45;
      for (const [pts, x0, x1, y0, y1] of [[[[18, 91], [82, 91], [59, 50], [41, 50]], 18, 82, 50, 91], [[[42, 49], [58, 49], [54, 27], [46, 27]], 42, 58, 27, 49], [[[46.2, 25.5], [53.8, 25.5], [51.2, 8], [48.8, 8]], 46, 54, 8, 25.5]]) {
        X.save(); X.beginPath(); pts.forEach(([x, y], i) => (i ? X.lineTo(x, y) : X.moveTo(x, y))); X.closePath(); X.clip();
        X.beginPath(); for (let x = x0 - (y1 - y0); x < x1; x += 7) { X.moveTo(x, y1); X.lineTo(x + (y1 - y0), y0); X.moveTo(x + (y1 - y0), y1); X.lineTo(x, y0); } X.stroke(); X.restore();
      }
      X.restore();
    },
    bigben() {
      ombra(52, 90, 18, 4);
      const s = "#d9b56b";
      box(41, 90, 16, 50, 8, s);
      X.strokeStyle = tone(s, -0.2); X.lineWidth = 0.6; X.beginPath(); for (const x of [45, 49, 53]) { X.moveTo(x, 88); X.lineTo(x, 56); } X.stroke();
      ell(49, 47, 6, 6, "#f7f2e2"); X.beginPath(); X.arc(49, 47, 6, 0, Math.PI * 2); X.strokeStyle = "#c79a2e"; X.lineWidth = 1.4; X.stroke();
      X.strokeStyle = "#2a2230"; X.lineWidth = 0.9; X.beginPath(); X.moveTo(49, 47); X.lineTo(49, 43); X.moveTo(49, 47); X.lineTo(51.8, 48); X.stroke();
      ell(59.4, 44.3, 2, 5, "#e8e1cc");
      box(42, 40, 14, 6, 7, tone(s, 0.08));
      X.fillStyle = "#4a3a2a"; for (const x of [44.5, 48.2, 51.9]) X.fillRect(x, 35.5, 1.8, 3.6);
      poly([[42, 34], [56, 34], [50.5, 9]], "#4f6457");
      poly([[56, 34], [60.2, 31.6], [50.5, 9]], tone("#4f6457", -0.3));
      ell(50.5, 8.5, 1.4, 1.4, "#ffcf3a");
    },
    giza() {
      ombra(50, 88, 47, 8);
      ell(50, 87, 47, 7, "#e9cf8f", false);
      poly([[56, 84], [72, 44], [74, 88]], "#f0cf8a"); poly([[74, 88], [72, 44], [94, 82]], "#c49a55");
      poly([[6, 84], [38, 22], [44, 92]], "#f4d48f"); poly([[44, 92], [38, 22], [72, 82]], "#c8994f");
      X.strokeStyle = "rgba(120,80,30,0.35)"; X.lineWidth = 0.5; X.beginPath();
      for (let i = 1; i < 8; i++) { const f = i / 8; X.moveTo(6 + (38 - 6) * f, 84 + (22 - 84) * f); X.lineTo(44 + (38 - 44) * f, 92 + (22 - 92) * f); X.lineTo(72 + (38 - 72) * f, 82 + (22 - 82) * f); }
      X.stroke();
    },
    liberta() {
      ombra(52, 90, 22, 4);
      box(37, 91, 24, 4, 10, "#bfa97c");
      box(41, 87, 16, 20, 7, "#d4c29a");
      X.fillStyle = "rgba(90,70,40,0.35)"; X.fillRect(45, 72, 8, 8);
      const c = "#5fae97";
      poly([[43.5, 67], [56.5, 67], [54, 39], [47, 39]], lucido(43, 57, c, 0.25, -0.3));
      poly([[40.5, 54], [45, 47], [47.5, 49], [43.5, 56]], tone(c, -0.15));
      poly([[39, 48.5], [44, 46], [46, 54], [41, 56.5]], tone(c, -0.3));
      ell(50.5, 35.5, 3.6, 3.8, tone(c, 0.15));
      for (let i = 0; i < 7; i++) { const a = -Math.PI * (0.15 + (0.7 * i) / 6); poly([[50.5 + Math.cos(a) * 3, 35 + Math.sin(a) * 3], [50.5 + Math.cos(a - 0.12) * 7.5, 35 + Math.sin(a - 0.12) * 7.5], [50.5 + Math.cos(a + 0.12) * 3.2, 35 + Math.sin(a + 0.12) * 3.2]], tone(c, 0.3)); }
      poly([[53, 42], [56, 41], [59.5, 19], [57, 19]], lucido(53, 60, c, 0.2, -0.25));
      poly([[56, 19.5], [60.5, 19.5], [59.6, 16], [56.9, 16]], "#c79a2e");
      X.beginPath(); X.moveTo(58.2, 16); X.bezierCurveTo(54.5, 12, 57.5, 9, 58.6, 5.5); X.bezierCurveTo(60.5, 9, 62, 12, 58.2, 16); X.fillStyle = "#ffcf3a"; X.fill(); X.strokeStyle = "#e07a1c"; X.lineWidth = 0.8; X.stroke();
    },
    cremlino() {
      ombra(48, 90, 46, 7);
      const r = "#c7362c";
      box(6, 90, 72, 14, 10, r);
      X.fillStyle = r; X.strokeStyle = LINE; X.lineWidth = 0.6;
      for (let x = 7; x < 77; x += 5) { X.beginPath(); X.moveTo(x, 76.2); X.lineTo(x, 72.5); X.lineTo(x + 1.4, 73.8); X.lineTo(x + 2.8, 72.5); X.lineTo(x + 2.8, 76.2); X.closePath(); X.fill(); X.stroke(); }
      box(12, 78, 18, 12, 6, "#f1ead8");
      cipolla(21, 66, 10, 15, "#f2c13a");
      cipolla(15, 66, 5, 8, "#f2c13a"); cipolla(27.5, 66, 5, 8, "#f2c13a");
      box(64, 80, 9, 20, 5, r); poly([[64, 60], [73, 60], [69.5, 46]], "#3f7d55"); poly([[73, 60], [76, 58.3], [69.5, 46]], tone("#3f7d55", -0.3));
      box(37, 80, 15, 32, 8, "#cf3b30");
      ell(44.5, 56, 4.2, 4.2, "#f7f2e2"); X.strokeStyle = "#c79a2e"; X.lineWidth = 1.1; X.beginPath(); X.arc(44.5, 56, 4.2, 0, Math.PI * 2); X.stroke();
      box(38.5, 48, 12, 7, 6, "#d6453a");
      X.fillStyle = "#f7f2e2"; for (const x of [40.5, 43.7, 46.9]) X.fillRect(x, 42.5, 1.5, 3);
      poly([[38.5, 41], [50.5, 41], [46.5, 16]], "#3f7d55"); poly([[50.5, 41], [54.1, 38.9], [46.5, 16]], tone("#3f7d55", -0.3));
      stella(46.5, 12.5, 4, "#e8322c");
    },
    muraglia() {
      poly([[0, 72], [22, 46], [46, 60], [72, 40], [100, 58], [100, 92], [0, 92]], "#3f7d45", false);
      poly([[0, 84], [28, 66], [58, 78], [100, 68], [100, 92], [0, 92]], "#5d9e55", false);
      const pts = [[2, 82], [20, 64], [38, 70], [56, 54], [76, 58], [98, 46]];
      const tratto = (w, col, dy = 0) => { X.beginPath(); pts.forEach(([x, y], i) => (i ? X.lineTo(x, y + dy) : X.moveTo(x, y + dy))); X.strokeStyle = col; X.lineWidth = w; X.lineJoin = "round"; X.lineCap = "round"; X.stroke(); };
      tratto(10, "#5f5443"); tratto(8, "#b7a78a"); tratto(2.2, "#e0d4b8", -2.6);
      X.fillStyle = "#9c8d70";
      for (let i = 0; i < pts.length - 1; i++) { const [a, b] = [pts[i], pts[i + 1]], n = Math.floor(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3.6); for (let j = 0; j < n; j++) { const f = j / n; X.fillRect(a[0] + (b[0] - a[0]) * f - 0.9, a[1] + (b[1] - a[1]) * f - 6.2, 1.8, 2); } }
      box(16, 68, 9, 11, 5, "#c2b393"); box(72, 62, 9, 12, 5, "#c2b393");
    },
    tajmahal() {
      ombra(50, 90, 44, 6);
      const m = "#f3efe6";
      box(26, 70, 3, 30, 2, "#ece6d8"); cipolla(27.7, 40, 5, 5, m);
      box(70, 70, 3, 30, 2, "#ece6d8"); cipolla(71.7, 40, 5, 5, m);
      box(8, 90, 76, 6, 12, "#e5ddcc");
      box(28, 84, 38, 26, 10, m);
      X.beginPath(); X.moveTo(41, 82); X.lineTo(41, 68); X.quadraticCurveTo(41, 61, 47, 58.5); X.quadraticCurveTo(53, 61, 53, 68); X.lineTo(53, 82); X.closePath(); X.fillStyle = "#7d8fa6"; X.fill(); X.strokeStyle = LINE; X.lineWidth = 0.9; X.stroke();
      for (const x of [31, 56.5]) { X.beginPath(); X.moveTo(x, 82); X.lineTo(x, 74); X.quadraticCurveTo(x + 3.2, 69, x + 6.4, 74); X.lineTo(x + 6.4, 82); X.closePath(); X.fillStyle = "#94a3b7"; X.fill(); }
      box(39, 58, 16, 4, 6, m);
      cipolla(48.8, 54.5, 26, 30, "#f6f3ec");
      X.strokeStyle = "#c79a2e"; X.lineWidth = 1.2; X.beginPath(); X.moveTo(48.8, 24.5); X.lineTo(48.8, 17); X.stroke(); ell(48.8, 17, 1.2, 1.2, "#ffcf3a", false);
      cipolla(33, 58, 7, 7, m); cipolla(63, 58, 7, 7, m);
      box(10, 88, 4, 42, 3, "#efe9dc"); cipolla(12.9, 46, 6, 6, m);
      box(82, 88, 4, 42, 3, "#efe9dc"); cipolla(84.9, 46, 6, 6, m);
    },
    sydney() {
      ell(50, 89, 49, 7, "#3d8fd6", false);
      box(12, 86, 66, 8, 10, "#d9c7a3");
      const vela = (x, base, w, h) => {
        X.beginPath(); X.moveTo(x, base); X.quadraticCurveTo(x + w * 0.05, base - h, x + w, base - h * 0.92); X.lineTo(x + w * 0.72, base); X.closePath();
        const g = X.createLinearGradient(x, base - h, x + w, base); g.addColorStop(0, "#ffffff"); g.addColorStop(1, "#c9d2da");
        X.fillStyle = g; X.fill(); X.strokeStyle = LINE; X.lineWidth = 0.9; X.stroke();
        X.strokeStyle = "rgba(120,140,160,0.45)"; X.lineWidth = 0.5; X.beginPath();
        for (let i = 1; i < 4; i++) { const f = i / 4; X.moveTo(x + w * 0.72 * f, base); X.quadraticCurveTo(x + w * 0.1 + w * 0.6 * f, base - h * (1 - f * 0.3), x + w, base - h * 0.92); } X.stroke();
      };
      vela(56, 78, 18, 22); vela(44, 78, 20, 30); vela(30, 78, 18, 24); vela(18, 78, 20, 32); vela(10, 78, 14, 20);
    },
    fuji() {
      poly([[0, 92], [0, 80], [20, 73], [40, 80], [62, 71], [100, 82], [100, 92]], "#5d9e55", false);
      poly([[4, 86], [44, 22], [52, 22], [50, 90]], "#7a90cc");
      poly([[50, 90], [52, 22], [56, 22], [96, 86]], "#4d5f99");
      poly([[44, 22], [52, 22], [52, 37], [49, 31], [46, 37], [42.5, 31], [39.5, 35]], "#ffffff");
      poly([[52, 22], [56, 22], [61, 31], [58, 34], [55, 30], [52, 37]], "#d9e1f2");
    },
    burj() {
      ombra(52, 90, 15, 3);
      const g = "#a9c3dc";
      box(42, 90, 16, 20, 6, g); box(43.8, 70, 12.4, 18, 5, tone(g, 0.05)); box(45.4, 52, 9.2, 16, 4, tone(g, 0.1));
      box(46.8, 36, 6.4, 12, 3, tone(g, 0.15)); poly([[48.3, 24], [51.7, 24], [50.3, 2], [49.7, 2]], "#dbe7f2");
      X.strokeStyle = "rgba(255,255,255,0.5)"; X.lineWidth = 0.5; X.beginPath(); for (let y = 86; y > 26; y -= 4) { X.moveTo(42, y); X.lineTo(58, y); } X.stroke();
    },
    machu() {
      poly([[0, 82], [16, 46], [34, 82]], "#86b6a3", false);
      poly([[28, 82], [57, 13], [63, 15], [60, 82]], "#5aa052");
      poly([[60, 82], [63, 15], [92, 82]], "#3e7a3c");
      for (let i = 0; i < 5; i++) poly([[4 + i * 3, 92 - i * 4], [70 - i * 4, 92 - i * 4], [68 - i * 4, 88 - i * 4], [6 + i * 3, 88 - i * 4]], i % 2 ? "#8fb27a" : "#9cbd85");
      box(12, 82, 9, 5, 4, "#a39d90"); box(26, 78, 11, 5, 4, "#aaa496"); box(42, 80, 8, 5, 3, "#a39d90"); box(56, 74, 7, 4, 3, "#aaa496");
    },
    chichen() {
      ombra(50, 90, 46, 7);
      const s = "#d2c08f";
      for (let i = 0; i < 6; i++) { const w = 74 - i * 10.5; box(48 - w / 2, 90 - i * 8, w, 8, 15 - i * 1.6, tone(s, i * 0.03)); }
      poly([[43, 90], [53, 90], [51.2, 42], [44.8, 42]], tone(s, -0.12));
      X.strokeStyle = "rgba(90,70,40,0.45)"; X.lineWidth = 0.5; X.beginPath(); for (let y = 88; y > 43; y -= 2.4) { const f = (90 - y) / 48; X.moveTo(43 + 1.8 * f, y); X.lineTo(53 - 1.8 * f, y); } X.stroke();
      box(41, 42, 14, 10, 8, tone(s, 0.05)); X.fillStyle = "#4a3a2a"; X.fillRect(46, 35, 4, 7);
    },
    brandeburgo() {
      ombra(50, 90, 44, 6);
      const s = "#dcc59a";
      box(8, 90, 76, 4, 8, tone(s, -0.05));
      for (let i = 0; i < 6; i++) box(12 + i * 13, 86, 4.6, 26, 3, s);
      box(8, 60, 76, 9, 8, s);
      box(26, 51, 40, 6, 6, s);
      const b = "#3e6b5a";
      poly([[34, 45], [60, 45], [59, 39], [55, 35.5], [51, 37.5], [47, 34], [42, 37], [37, 35.5], [34.5, 39]], b);
      X.fillStyle = tone(b, -0.25); for (const x of [36, 41, 49, 54]) X.fillRect(x, 45, 1.2, 3);
      poly([[46.5, 34], [49.5, 34], [49, 27], [47, 27]], tone(b, 0.15)); ell(48, 25.8, 1.6, 1.6, tone(b, 0.15));
      X.strokeStyle = tone(b, 0.1); X.lineWidth = 0.9; X.beginPath(); X.moveTo(50.5, 33); X.lineTo(52, 20); X.stroke();
    },
    partenone() {
      ombra(48, 90, 46, 6);
      const m = "#ece3cf";
      box(4, 91, 82, 3, 12, tone(m, -0.1)); box(6, 88, 78, 3, 11, tone(m, -0.05));
      for (let i = 0; i < 8; i++) { if (i === 6) continue; box(9 + i * 10, 85, 4, 27, 3, m); }
      box(53.4, 85, 4, 9, 3, m);
      box(6, 58, 78, 6, 11, m);
      poly([[6, 52], [84, 52], [45, 40]], m); poly([[84, 52], [90.6, 48.2], [51.6, 36.2], [45, 40]], tone(m, -0.28));
    },
    santasofia() {
      ombra(50, 90, 46, 6);
      const p = "#dfa184", l = "#8a9bb0";
      box(16, 86, 3, 42, 2, "#efe7dc"); poly([[15.6, 44], [19.4, 44], [17.5, 33]], l);
      box(76, 86, 3, 42, 2, "#efe7dc"); poly([[75.6, 44], [79.4, 44], [77.5, 33]], l);
      box(22, 88, 46, 20, 12, p);
      box(30, 68, 30, 8, 10, tone(p, 0.05));
      cupola(30, 68, 6, l); cupola(63, 66, 6, l);
      cupola(48.6, 60, 17, l);
      X.fillStyle = "rgba(60,60,80,0.45)"; for (let i = 0; i < 7; i++) X.fillRect(36 + i * 3.6, 56.5, 1.2, 2.6);
      box(8, 90, 3, 46, 2, "#efe7dc"); poly([[7.6, 44], [11.4, 44], [9.5, 32]], l);
      box(84, 90, 3, 46, 2, "#efe7dc"); poly([[83.6, 44], [87.4, 44], [85.5, 32]], l);
    },
    petra() {
      poly([[2, 92], [2, 30], [12, 14], [30, 9], [52, 5], [74, 11], [92, 7], [98, 30], [98, 92]], lucido(2, 98, "#c97455", 0.15, -0.25));
      const f = "#e3926f", sh = "#8a3e2a";
      X.fillStyle = sh; X.fillRect(20, 62, 60, 30);
      for (let i = 0; i < 6; i++) { X.fillStyle = f; X.fillRect(21 + i * 10.6, 64, 4.2, 26); X.fillStyle = tone(f, -0.25); X.fillRect(25.2 + i * 10.6, 64, 1, 26); }
      X.fillStyle = "#4a1e14"; X.fillRect(45, 70, 10, 20);
      poly([[18, 62], [82, 62], [82, 58], [18, 58]], f); poly([[24, 58], [76, 58], [50, 50]], tone(f, 0.08));
      X.fillStyle = sh; X.fillRect(24, 32, 52, 18);
      poly([[26, 50], [38, 50], [38, 32], [26, 32]], f); poly([[62, 50], [74, 50], [74, 32], [62, 32]], f);
      poly([[44, 50], [56, 50], [56, 30], [44, 30]], lucido(44, 56, f, 0.2, -0.2));
      poly([[43, 30], [57, 30], [50, 24]], tone(f, 0.1)); poly([[48.6, 24], [51.4, 24], [51, 19], [49, 19]], f);
      X.strokeStyle = "rgba(80,30,20,0.35)"; X.lineWidth = 0.7; X.beginPath(); X.moveTo(8, 40); X.lineTo(14, 70); X.moveTo(88, 30); X.lineTo(92, 64); X.moveTo(30, 14); X.lineTo(34, 26); X.stroke();
    },
    angkor() {
      ell(50, 90, 48, 6, "#4b9bd1", false);
      const s = "#a39478";
      box(8, 86, 74, 8, 12, s);
      bocciolo(26, 76, 12, 26, tone(s, -0.05)); bocciolo(70, 76, 12, 26, tone(s, -0.05));
      box(14, 80, 64, 6, 10, tone(s, 0.1));
      bocciolo(48, 74, 17, 48, s);
      bocciolo(18, 79, 9, 18, tone(s, 0.05)); bocciolo(78, 79, 9, 18, tone(s, 0.05));
    },
    cntower() {
      ombra(50, 90, 10, 2);
      poly([[44, 90], [56, 90], [51.6, 30], [48.4, 30]], lucido(44, 56, "#d9d8d2", 0.2, -0.3));
      ell(50, 36, 11, 4.2, "#cfcfca"); ell(50, 34, 11, 2.3, "#3b4b5e"); ell(50, 31.2, 6.5, 2.6, "#dcdcd6");
      poly([[49.2, 30], [50.8, 30], [50.6, 14], [49.4, 14]], "#d4d3cc"); ell(50, 16, 3, 1.3, "#cfcfca");
      for (let i = 0; i < 6; i++) { X.fillStyle = i % 2 ? "#ffffff" : "#e8322c"; X.fillRect(49.6, 14 - (i + 1) * 2, 0.8, 2); }
    },
    table() {
      ell(50, 91, 50, 6, "#3d8fd6", false);
      poly([[2, 84], [14, 40], [86, 38], [98, 84]], lucido(2, 98, "#7c8f74", 0.15, -0.25));
      X.fillStyle = "#f2efe6"; X.strokeStyle = LINE; X.lineWidth = 0.4; for (let i = 0; i < 14; i++) { const hh = 3 + (i % 3) * 1.6; X.fillRect(8 + i * 6, 88 - hh, 3.4, hh); X.strokeRect(8 + i * 6, 88 - hh, 3.4, hh); }
      poly([[14, 40], [86, 38], [83, 34], [17, 36]], "#97a98e");
      X.strokeStyle = "rgba(50,60,45,0.35)"; X.lineWidth = 0.6; X.beginPath(); for (let x = 20; x < 84; x += 7) { X.moveTo(x, 41); X.lineTo(x - 2 + (x % 3), 62); } X.stroke();
      X.fillStyle = "#ffffff"; for (let x = 16; x <= 84; x += 7) { X.beginPath(); X.arc(x, 35, 5.2, 0, Math.PI * 2); X.fill(); }
      X.fillStyle = "rgba(255,255,255,0.85)"; for (const x of [30, 52, 70]) { X.beginPath(); X.ellipse(x, 42, 2.8, 5, 0, 0, Math.PI * 2); X.fill(); }
    },
    obelisco() {
      ell(50, 89, 22, 4.5, "#cfcfc8");
      poly([[45, 89], [53, 89], [52, 18], [46, 18]], lucido(45, 53, "#f5f4ef", 0.1, -0.08));
      poly([[53, 89], [56.5, 87], [55.3, 16.6], [52, 18]], "#c9c7be");
      poly([[46, 18], [52, 18], [49.6, 9]], "#ffffff"); poly([[52, 18], [55.3, 16.6], [49.6, 9]], "#cfcdc4");
      X.fillStyle = "#3b4b5e"; X.fillRect(48.3, 22, 1.4, 2.6);
    },
    stadio() {
      ombra(50, 82, 48, 10);
      anello(50, 58, 44, 20, 14, "#e8eaef");
      ell(50, 58, 44, 20, "#f5f6f8");
      ell(50, 60, 37, 15.5, "#3b6fd1");
      ell(50, 61, 29, 11, "#d64545");
      poly([[30, 57], [70, 57], [74, 67], [26, 67]], "#3fae4a");
      X.fillStyle = "rgba(255,255,255,0.12)"; for (let i = 0; i < 4; i += 2) { const f0 = i / 4, f1 = (i + 1) / 4; X.beginPath(); X.moveTo(30 - 4 * f0, 57 + 10 * f0); X.lineTo(70 + 4 * f0, 57 + 10 * f0); X.lineTo(70 + 4 * f1, 57 + 10 * f1); X.lineTo(30 - 4 * f1, 57 + 10 * f1); X.fill(); }
      X.strokeStyle = "rgba(255,255,255,0.9)"; X.lineWidth = 0.6; X.beginPath(); X.moveTo(50, 57); X.lineTo(50, 67); X.stroke();
      X.beginPath(); X.ellipse(50, 62, 4.5, 2.2, 0, 0, Math.PI * 2); X.stroke();
      X.strokeStyle = "#ffffff"; X.lineWidth = 2.6; X.beginPath(); X.ellipse(50, 56, 42, 18, 0, Math.PI * 1.05, Math.PI * 1.95); X.stroke();
    },
    // ---- feste ed eventi nei paesi (Andrea 17/11: "il carnevale a Rio ogni tot, lo stadio del mondiale in Marocco") ----
    carnevale() {
      ombra(50, 88, 44, 6);
      // carro allegorico: pianale giallo e verde, ruote, ventaglio di piume colorate e coriandoli
      box(12, 84, 66, 12, 14, "#ffcf33");
      X.fillStyle = "#2fa84f"; X.fillRect(12, 76, 66, 3);
      for (const x of [20, 66]) ell(x, 85, 5, 5, "#3b3b46");
      const C = ["#ff3d7f", "#ffd23f", "#3ec7ff", "#7cff6b", "#ff8a3d", "#b46bff", "#ff3d7f", "#ffd23f", "#3ec7ff"];
      for (let i = 0; i < C.length; i++) {
        const a = Math.PI * (1.08 + (0.84 * i) / (C.length - 1)), x1 = 48 + Math.cos(a) * 40, y1 = 64 + Math.sin(a) * 40;
        X.beginPath(); X.moveTo(48, 64); X.quadraticCurveTo(48 + Math.cos(a) * 22 - 4, 64 + Math.sin(a) * 22, x1, y1);
        X.quadraticCurveTo(48 + Math.cos(a) * 22 + 4, 64 + Math.sin(a) * 22 + 3, 48, 64); X.fillStyle = C[i]; X.fill(); X.strokeStyle = LINE; X.lineWidth = 0.7; X.stroke();
      }
      ell(48, 62, 9, 9, "#ffe08a"); ell(48, 62, 5, 5, "#ff3d7f");
      for (let i = 0; i < 18; i++) { X.fillStyle = C[i % C.length]; X.fillRect(10 + ((i * 37) % 80), 10 + ((i * 23) % 40), 2.2, 2.2); }
    },
    olimpiadi() {
      ombra(50, 89, 30, 5);
      // braciere olimpico su un piedistallo a gradoni, con la fiamma
      box(26, 88, 44, 8, 12, "#e9e4d6"); box(32, 80, 32, 8, 10, "#f2eee2"); box(40, 72, 16, 22, 8, "#dcd5c2");
      X.beginPath(); X.moveTo(32, 46); X.lineTo(68, 46); X.lineTo(60, 54); X.lineTo(40, 54); X.closePath(); X.fillStyle = lucido(32, 68, "#d9a441", 0.4, -0.3); X.fill(); X.strokeStyle = LINE; X.lineWidth = 0.9; X.stroke();
      const g = X.createLinearGradient(0, 12, 0, 46); g.addColorStop(0, "#fff3a0"); g.addColorStop(0.5, "#ffb030"); g.addColorStop(1, "#ff5a1f");
      X.beginPath(); X.moveTo(36, 46); X.bezierCurveTo(30, 30, 44, 28, 42, 14); X.bezierCurveTo(50, 22, 54, 18, 55, 8); X.bezierCurveTo(62, 22, 70, 30, 64, 46); X.closePath(); X.fillStyle = g; X.fill();
      X.beginPath(); X.moveTo(44, 46); X.bezierCurveTo(42, 36, 50, 34, 50, 24); X.bezierCurveTo(56, 34, 60, 38, 56, 46); X.closePath(); X.fillStyle = "#fff6c8"; X.fill();
    },
    oktoberfest() {
      ombra(50, 89, 44, 6);
      // tendone bianco e azzurro con il boccale di birra davanti
      box(10, 86, 62, 22, 18, "#f4f6fb");
      X.fillStyle = "#3a7bd5"; for (let i = 0; i < 8; i++) X.fillRect(10 + i * 8, 64, 4, 22);
      poly([[8, 64], [74, 64], [84, 57], [52, 34], [20, 40]], "#ffffff");
      poly([[8, 64], [40, 40], [52, 34], [20, 40]], "#cfe0f7");
      X.fillStyle = "#3a7bd5"; for (let i = 0; i < 5; i++) { X.beginPath(); X.moveTo(14 + i * 13, 64); X.lineTo(22 + i * 12, 46); X.lineTo(26 + i * 12, 46); X.lineTo(20 + i * 13, 64); X.fill(); }
      poly([[34, 80], [34, 70], [44, 70], [44, 80]], "#5a3d1e");
      // boccale
      box(64, 90, 20, 30, 8, "#ffc43a");
      X.beginPath(); X.ellipse(78, 58, 13, 7, 0, 0, Math.PI * 2); X.fillStyle = "#ffffff"; X.fill(); X.strokeStyle = LINE; X.lineWidth = 0.8; X.stroke();
      ell(72, 55, 6, 4, "#ffffff"); ell(83, 56, 5, 3.5, "#ffffff");
      X.beginPath(); X.arc(86, 76, 7, -Math.PI / 2, Math.PI / 2); X.strokeStyle = "#e5a521"; X.lineWidth = 3; X.stroke();
    },
    holi() {
      ombra(50, 88, 40, 6);
      // nuvole di polvere colorata
      const C = [["#ff3d9a", 30, 60, 22], ["#ffd23f", 62, 54, 20], ["#3ec7ff", 46, 40, 18], ["#7cff6b", 70, 74, 16], ["#ff8a3d", 26, 78, 15], ["#b46bff", 50, 70, 18]];
      for (const [c, x, y, r] of C) {
        const g = X.createRadialGradient(x, y, 1, x, y, r); g.addColorStop(0, tone(c, 0.15)); g.addColorStop(0.7, c); g.addColorStop(1, "rgba(255,255,255,0)");
        X.fillStyle = g; X.beginPath(); X.arc(x, y, r, 0, Math.PI * 2); X.fill();
      }
      for (let i = 0; i < 30; i++) { X.fillStyle = C[i % C.length][0]; X.beginPath(); X.arc(12 + ((i * 41) % 76), 18 + ((i * 29) % 66), 1.2, 0, Math.PI * 2); X.fill(); }
    },
    capodanno() {
      ombra(50, 89, 44, 6);
      // drago della danza: corpo a onde rosso e oro con la testa, lanterne sopra
      X.lineCap = "round";
      for (const [w, c] of [[16, LINE], [13, "#e8322c"], [4, "#ffd36b"]]) {
        X.beginPath(); X.moveTo(14, 70); X.bezierCurveTo(26, 50, 36, 86, 50, 68); X.bezierCurveTo(62, 52, 70, 84, 80, 64);
        X.strokeStyle = c; X.lineWidth = w; X.stroke();
      }
      ell(84, 58, 10, 8, "#e8322c"); ell(88, 56, 4, 3, "#ffd36b"); ell(82, 54, 2, 2, "#ffffff"); ell(82, 54, 1, 1, "#000000");
      X.strokeStyle = "#ffd36b"; X.lineWidth = 1.5; X.beginPath(); X.moveTo(80, 51); X.lineTo(74, 42); X.moveTo(85, 51); X.lineTo(86, 41); X.stroke();
      for (const x of [20, 50]) { X.strokeStyle = "#5a3d1e"; X.lineWidth = 1; X.beginPath(); X.moveTo(x, 70); X.lineTo(x, 88); X.stroke(); }
      X.strokeStyle = "rgba(60,40,20,0.7)"; X.lineWidth = 0.7; X.beginPath(); X.moveTo(8, 14); X.quadraticCurveTo(50, 30, 92, 14); X.stroke();
      for (const [x, y] of [[22, 20], [40, 24], [60, 24], [78, 20]]) { ell(x, y + 6, 6, 7, "#e8322c"); X.fillStyle = "#ffd36b"; X.fillRect(x - 3, y - 1.5, 6, 2); X.fillRect(x - 3, y + 12, 6, 2); }
    },
    hanami() {
      ombra(50, 89, 36, 6);
      // ciliegio in fiore
      poly([[46, 89], [54, 89], [53, 60], [62, 46], [58, 44], [50, 56], [42, 44], [38, 46], [47, 60]], lucido(42, 62, "#7a4b2e", 0.2, -0.3));
      const P = [["#ffc4dc", 30, 42, 17], ["#ffb0cf", 52, 30, 20], ["#ffd6e6", 72, 42, 16], ["#ff9fc4", 44, 50, 13], ["#ffc4dc", 62, 54, 13]];
      for (const [c, x, y, r] of P) ell(x, y, r, r * 0.85, c);
      X.fillStyle = "#ffffff"; for (let i = 0; i < 22; i++) { X.beginPath(); X.arc(18 + ((i * 37) % 66), 18 + ((i * 23) % 44), 1.3, 0, Math.PI * 2); X.fill(); }
      X.fillStyle = "#ff9fc4"; for (let i = 0; i < 8; i++) { X.beginPath(); X.ellipse(16 + i * 10, 80 + (i % 3) * 3, 1.6, 1, i, 0, Math.PI * 2); X.fill(); }
    },
    cannes() {
      ombra(50, 89, 44, 6);
      // scalinata con il tappeto rosso e la palma d'oro sopra
      for (let i = 0; i < 4; i++) box(12 + i * 5, 88 - i * 7, 64 - i * 10, 7, 14 - i * 2, "#f3efe6");
      poly([[40, 88], [52, 88], [50, 60], [42, 60]], "#d42c2c");
      poly([[52, 88], [56, 86], [53.5, 58.6], [50, 60]], "#9e1f1f");
      // palma d'oro
      X.strokeStyle = "#c99a2e"; X.lineWidth = 1.8; X.beginPath(); X.moveTo(47, 52); X.quadraticCurveTo(44, 34, 50, 14); X.stroke();
      for (let i = 0; i < 9; i++) {
        const t = i / 8, x = 47 + (50 - 47) * t - 3 * t * (1 - t) * 4, y = 50 - 36 * t, s = 1 - t * 0.6;
        for (const d of [-1, 1]) { X.beginPath(); X.ellipse(x + d * 6 * s, y - 2, 6 * s, 2 * s, d * 0.6, 0, Math.PI * 2); X.fillStyle = lucido(x - 6, x + 6, "#e9bb3f", 0.4, -0.2); X.fill(); X.strokeStyle = "rgba(120,80,10,0.6)"; X.lineWidth = 0.5; X.stroke(); }
      }
    },
    diwali() {
      ombra(50, 88, 44, 6);
      // rangoli colorato a terra e lampade a olio accese
      const C = ["#ff3d7f", "#ffd23f", "#3ec7ff", "#7cff6b", "#ff8a3d"];
      for (let i = C.length - 1; i >= 0; i--) ell(50, 76, 8 + i * 8, (8 + i * 8) * 0.38, C[i], false);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; ell(50 + Math.cos(a) * 20, 76 + Math.sin(a) * 7.6, 3, 1.4, "#ffffff", false); }
      for (const [x, y] of [[20, 62], [36, 54], [64, 54], [80, 62], [50, 50]]) {
        X.beginPath(); X.moveTo(x - 7, y); X.quadraticCurveTo(x, y + 8, x + 7, y); X.closePath(); X.fillStyle = "#c8642a"; X.fill(); X.strokeStyle = LINE; X.lineWidth = 0.8; X.stroke();
        const g = X.createRadialGradient(x, y - 6, 0.5, x, y - 6, 9); g.addColorStop(0, "rgba(255,230,140,0.9)"); g.addColorStop(1, "rgba(255,180,60,0)");
        X.fillStyle = g; X.beginPath(); X.arc(x, y - 6, 9, 0, Math.PI * 2); X.fill();
        X.beginPath(); X.moveTo(x - 2, y - 1); X.quadraticCurveTo(x, y - 12, x + 2, y - 1); X.fillStyle = "#ffd23f"; X.fill();
      }
    },
  };

  const cache = new Map();
  function sprite(id) {
    if (!D[id]) return null;
    if (cache.has(id)) return cache.get(id);
    const c = document.createElement("canvas"); c.width = c.height = 200;
    X = c.getContext("2d"); X.scale(2, 2); X.lineCap = "round";
    try { D[id](); } catch (e) { if (window.console) console.warn("monumento " + id + ": " + e.message); X = null; cache.set(id, null); return null; }
    X = null;
    cache.set(id, c);
    return c;
  }
  window.GD_MONUMENTI = { sprite, ids: Object.keys(D) };
})();
