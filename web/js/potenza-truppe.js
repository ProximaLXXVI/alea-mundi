// Imperium Mundi: simboli originali per le guarnigioni e le truppe in movimento.
(function () {
  "use strict";
  const cache = new Map();
  const bordo = "#101924", luce = "#fff1d2";
  const soldato = new Path2D("M9 10L7 15l-2 2 2 1 4-4v4l-3 5h4l2-4 3 4h4l-4-6v-5l3 2 3-2-2-2-2 1-3-3Z");
  const torre = new Path2D("M8 11l2-4h7l3 3v3H8Z");
  const scafo = new Path2D("M4 13l3-3h14l4 4-3 3H4Z");
  const pennone = new Path2D("M19 11V2");
  const vessillo = new Path2D("M19 2l8 1-2 2 2 2-8-1Z");
  const fascia = (n) => n < 1 ? 0 : n < 5 ? 1 : n < 10 ? 2 : n < 20 ? 3 : n < 40 ? 4 : 5;

  function sagoma(ctx, forma, colore) {
    ctx.fillStyle = colore;
    ctx.fill(forma);
    ctx.strokeStyle = bordo;
    ctx.stroke(forma);
  }
  function carro(ctx, x, y, scala, colore) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scala, scala);
    ctx.lineJoin = "round";
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.roundRect(2.5, 14, 22, 6, 2.8);
    ctx.fillStyle = bordo;
    ctx.fill();
    ctx.strokeStyle = luce;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(16, 9.5);
    ctx.lineTo(26, 8);
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = bordo;
    ctx.stroke();
    ctx.lineWidth = 1.55;
    ctx.strokeStyle = colore;
    ctx.stroke();
    sagoma(ctx, scafo, colore);
    ctx.lineWidth = 1.1;
    sagoma(ctx, torre, colore);
    ctx.fillStyle = "#ebdfbc";
    for (const i of [6.5, 11.3, 16.1, 21]) {
      ctx.beginPath();
      ctx.arc(i, 17.6, 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function icona(n, colore) {
    const f = fascia(n), key = f + "|" + colore;
    if (cache.has(key)) return cache.get(key);
    const tela = document.createElement("canvas");
    tela.width = tela.height = 84;
    const ctx = tela.getContext("2d");
    ctx.scale(3, 3);
    ctx.lineJoin = ctx.lineCap = "round";
    ctx.lineWidth = 1.4;
    if (f === 1) {
      sagoma(ctx, soldato, colore);
      ctx.beginPath();
      ctx.arc(13.4, 6.7, 3.25, 0, Math.PI * 2);
      ctx.fillStyle = colore;
      ctx.fill();
      ctx.strokeStyle = bordo;
      ctx.stroke();
      ctx.strokeStyle = luce;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(9.7, 6.5); ctx.lineTo(16.9, 6.5); ctx.stroke();
      ctx.moveTo(10.5, 16); ctx.lineTo(16, 16); ctx.stroke();
    } else if (f === 2) {
      carro(ctx, 3.2, 4.4, 0.8, colore);
    } else if (f === 3) {
      carro(ctx, 0.5, 1, 1.02, colore);
    } else if (f === 4) {
      carro(ctx, -0.5, 3, 1.02, colore);
      ctx.strokeStyle = luce;
      ctx.stroke(pennone);
      sagoma(ctx, vessillo, colore);
    } else if (f === 5) {
      carro(ctx, 8.5, 0, 0.71, colore);
      carro(ctx, -0.4, 5, 0.99, colore);
    }
    if (cache.size >= 100) cache.delete(cache.keys().next().value);
    cache.set(key, tela);
    return tela;
  }

  function misure(n, piccolo) {
    const dim = piccolo ? 21 : 25;
    const meta = Math.max(dim / 2, 4 + String(n).length * (piccolo ? 3.2 : 3.6));
    return { dim, meta, sopra: dim * 0.57, sotto: dim * 0.53 + 7 };
  }
  function disegna(ctx, x, y, n, colore, k = 1, piccolo = false, selezionato = false) {
    const m = misure(n, piccolo), d = m.dim / k, cifra = String(n);
    const py = y + d * 0.49, r = (piccolo ? 5.3 : 6.2) / k;
    const w = Math.max(r * 2, (7 + cifra.length * (piccolo ? 5.7 : 6.8)) / k);
    ctx.save();
    if (n > 0) ctx.drawImage(icona(n, colore), x - d / 2, y - d * 0.64, d, d);
    ctx.beginPath();
    ctx.roundRect(x - w / 2, py - r, w, 2 * r, r);
    ctx.fillStyle = "#121927";
    ctx.fill();
    ctx.strokeStyle = selezionato ? "#fff0b7" : colore;
    ctx.lineWidth = (selezionato ? 2 : 1.2) / k;
    ctx.stroke();
    ctx.font = "800 " + (piccolo ? 10 : 11) / k + "px ui-monospace, Consolas, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#fffaf2";
    ctx.fillText(cifra, x, py + 0.5 / k);
    ctx.restore();
  }

  window.GD_POT_TRUPPE = { fascia, icona, misure, disegna };
})();
