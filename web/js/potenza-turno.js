// Riproduzione locale di un turno. Lo stato definitivo arriva dal motore o dalla stanza.
window.GD_POT_TURNO = (() => {
  "use strict";
  const produzione = new Set(["centrale", "diga", "economia", "sabotaggio", "riservisti", "rinforzi"]);
  const tattiche = new Set(["carta", "postazione", "intercetta"]);
  const scontri = new Set(["attacco", "sposta", "frontale"]);
  const segnalini = new Set(["scudo", "contraerea", "artiglieria", "lanciarazzi", "diga", "predicatore", "condottiero"]);
  const esplosioni = new Set(["raid", "bombardiere", "kamikaze", "testata", "mine", "lanciarazzi", "artiglieria"]);

  function crea({ $, el, L, NT, colore, punto, inquadra, mostra, nomeArea }) {
    const quadro = $("#quadroTurno"), figura = $("#cartaTurno"), canvas = $("#effettiTurno"), ctx = canvas.getContext("2d");
    const riduci = matchMedia("(prefers-reduced-motion: reduce)");
    let veloce = false, saltato = false, chiuso = false;
    const interrompi = () => { saltato = true; };
    $("#bSalta").onclick = interrompi;
    $("#bVeloce").onclick = () => {
      veloce = !veloce;
      $("#bVeloce").setAttribute("aria-pressed", String(veloce));
    };
    document.addEventListener("visibilitychange", () => { if (document.hidden) interrompi(); });

    function pausa(ms, disegna) {
      if (saltato || document.hidden) return Promise.resolve();
      return new Promise((resolve) => {
        let ultimo = performance.now(), trascorso = 0;
        function frame(ora) {
          trascorso += (ora - ultimo) * (veloce ? 2 : 1);
          ultimo = ora;
          if (saltato || chiuso || document.hidden) { resolve(); return; }
          disegna?.(Math.min(1, trascorso / ms));
          if (trascorso >= ms) resolve(); else requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
      });
    }
    function titolo(fase, testo, p) {
      quadro.dataset.fase = fase;
      quadro.style.setProperty("--enfasi", p == null ? "var(--brass)" : colore(p));
      quadro.replaceChildren(el("h2", null, testo));
      quadro.hidden = false;
    }
    function via(fase) {
      quadro.dataset.fase = fase;
      quadro.hidden = true;
    }
    function preparaCanvas() {
      const scala = Math.min(devicePixelRatio || 1, 1.5);
      const w = Math.round(innerWidth * scala), h = Math.round(innerHeight * scala);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      ctx.setTransform(scala, 0, 0, scala, 0, 0);
      ctx.clearRect(0, 0, innerWidth, innerHeight);
    }
    function numeri(voci, t) {
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "800 17px system-ui";
      for (const { id, n, p, lato = 0 } of voci) {
        const xy = punto(id);
        if (!xy || !n) continue;
        const [x, y] = xy;
        const txt = n > 0 ? "+" + n : "−" + Math.abs(n);
        const dy = riduci.matches ? -25 : -18 - 26 * t;
        ctx.globalAlpha = riduci.matches ? 1 : Math.min(1, 2.5 * (1 - t));
        ctx.lineWidth = 4; ctx.strokeStyle = "#231832"; ctx.strokeText(txt, x + lato, y + dy);
        ctx.fillStyle = n > 0 ? "#fff0ad" : "#ffdfdb"; ctx.fillText(txt, x + lato, y + dy);
        ctx.globalAlpha = 1;
      }
    }
    function impatto(id, tipo, t) {
      const xy = punto(id);
      if (!xy || riduci.matches) return;
      const [x, y] = xy;
      ctx.save();
      if (tipo === "tempesta") {
        ctx.globalAlpha = 1 - t; ctx.strokeStyle = "#c9f2ff"; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(x + 23, y - 46); ctx.lineTo(x - 5, y - 20); ctx.lineTo(x + 7, y - 17); ctx.lineTo(x, y); ctx.stroke();
      } else {
        const gas = tipo === "gas", r = 8 + t * (gas ? 43 : 36);
        ctx.globalAlpha = (1 - t) * 0.58;
        ctx.fillStyle = gas ? "#a4bd55" : t < 0.34 && tipo !== "fumo" ? "#ffc965" : "#a69ea9";
        for (let i = 0; i < 7; i++) {
          const a = i * 2.399;
          ctx.beginPath(); ctx.arc(x + Math.cos(a) * r * .62, y + Math.sin(a) * r * .42 - t * 14, r * (.22 + (i % 3) * .04), 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.restore();
    }
    function gettone([x, y], p, n) {
      ctx.beginPath(); ctx.arc(x, y, 12, 0, Math.PI * 2);
      ctx.fillStyle = colore(p); ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = "#251735"; ctx.stroke();
      ctx.font = "800 12px system-ui"; ctx.fillStyle = "#fff";
      ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(n, x, y);
    }
    function interpolate(a, b, t) {
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    }
    function tratta(e, t) {
      const b = punto(e.a);
      if (!b) return;
      const a = punto(e.da) || [b[0] < innerWidth / 2 ? 0 : innerWidth, b[1]];
      ctx.strokeStyle = colore(e.p); ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke();
      const angolo = Math.atan2(b[1] - a[1], b[0] - a[0]);
      ctx.beginPath(); ctx.moveTo(...b);
      for (const lato of [-.48, .48]) ctx.lineTo(b[0] - 8 * Math.cos(angolo + lato), b[1] - 8 * Math.sin(angolo + lato));
      ctx.closePath(); ctx.fillStyle = colore(e.p); ctx.fill();
      if (e.k === "frontale") {
        gettone(interpolate(a, b, t * .5), e.p, e.n);
        gettone(interpolate(b, a, t * .5), e.q, e.m);
      } else gettone(interpolate(a, b, t), e.p, e.n);
    }

    function quadroClassifica(v, partita, bilancio) {
      const righe = partita.pl.map((p) => ({ p, territori: 0, truppe: 0 }));
      for (const [id, p] of Object.entries(v.own)) if (p != null) {
        righe[p].territori++;
        righe[p].truppe += v.tr[id];
      }
      const table = el("table"), head = el("tr");
      for (const etichetta of [L("Potenza", "Power"), L("Territori", "Territories"), L("Truppe", "Troops"), L("Energia", "Energy")]) {
        const th = el("th", null, etichetta); th.scope = "col"; head.append(th);
      }
      table.createTHead().append(head);
      const body = table.createTBody();
      for (const r of righe.sort((a, b) => b.territori - a.territori || b.truppe - a.truppe)) {
        const row = el("tr");
        const nome = el("th", null, r.p.nome); nome.scope = "row";
        nome.style.borderInlineStart = `3px solid ${colore(r.p.i)}`;
        row.append(nome, el("td", null, r.territori), el("td", null, r.truppe), el("td", null, bilancio?.prima[r.p.i] ?? r.p.energia ?? "—"));
        body.append(row);
      }
      const b = el("button", null, L("Continua", "Continue"));
      b.type = "button"; b.onclick = () => { chiuso = true; };
      quadro.append(table, b);
    }

    function applica(v, e, legacy) {
      let cambio = false;
      const delta = [];
      const somma = (id, n, p = v.own[id], lato = 0) => {
        if (n && Object.hasOwn(v.tr, id)) { v.tr[id] += n; delta.push({ id, n, p, lato }); }
      };
      const prendi = (id, p, n) => {
        cambio = v.own[id] !== p;
        if (cambio) { delete v.segni[id]; }
        v.own[id] = p; v.tr[id] = n;
      };
      if (e.k === "carta") {
        somma(e.t, e.aggiunte ?? (legacy && e.c === "rinforzi" ? 5 : 0));
        if (legacy && e.c === "kamikaze") somma(e.t, -Math.min(Math.max(0, v.tr[e.t] - 1), e.n));
        if (!legacy && e.c === "kamikaze" && e.da) somma(e.da, -1);
        for (const { t, n } of e.colpi || []) somma(t, -n);
        for (const [t, n] of Object.entries(e.recuperi || {})) somma(t, n);
        if (e.ribelle) prendi(e.t, null, e.ribelle);
        if (e.c === "insurrezione" && e.preso) prendi(e.t, e.p, v.tr[e.t]);
        if (!legacy && segnalini.has(e.c) && typeof e.t === "string" && !e.annullata) (v.segni[e.t] ||= {})[e.c] = true;
      } else if (e.k === "rinforzi") {
        for (const [id, n] of Object.entries(e.metti)) somma(id, n, e.p);
      } else if (e.k === "partenze") {
        for (const { da, n } of e.ordini) v.tr[da] -= n;
      } else if (e.k === "postazione") {
        somma(e.t, -e.n);
        if (e.convertita) somma(e.da, e.n, e.p);
      } else if (e.k === "intercetta") {
        if (v.segni[e.t]) delete v.segni[e.t].contraerea;
      } else if (e.k === "sposta") {
        if (legacy) somma(e.da, -e.n, e.p);
        somma(e.a, e.n - (e.perdute || 0), e.p);
        if (e.perdute) delta.push({ id: e.a, n: -e.perdute, p: e.p, lato: -16 });
      } else if (e.k === "attacco") {
        if (legacy) v.tr[e.da] = Math.max(1, v.tr[e.da] - e.n);
        const perso = e.perseA ?? Math.max(0, e.n - (e.preso ? e.resta : 0));
        const dif = v.tr[e.a];
        if (e.preso) {
          const { diga, lanciarazzi } = v.segni[e.a] || {};
          prendi(e.a, e.p, e.resta);
          if (diga || lanciarazzi) v.segni[e.a] = { diga, lanciarazzi };
          if (e.condottieroDa) {
            if (v.segni[e.condottieroDa]) delete v.segni[e.condottieroDa].condottiero;
            (v.segni[e.a] ||= {}).condottiero = true;
          }
        }
        else v.tr[e.a] = e.restaD;
        delta.push({ id: e.da, n: -perso, p: e.p }, { id: e.a, n: -(e.perseD ?? (e.preso ? dif : Math.max(0, dif - e.restaD))), p: e.q });
      } else if (e.k === "frontale") {
        delta.push({ id: e.da, n: -e.perseA, p: e.p }, { id: e.a, n: -e.perseB, p: e.q });
      } else {
        for (const { da, n } of e.rientri || []) somma(da, n, e.p);
      }
      mostra(v, cambio);
      return delta;
    }

    function effettoCarta(e, carta, partita) {
      if (e.annullata) return L("Effetto annullato", "Effect cancelled");
      if (e.c === "centrale") return L("+15 energia", "+15 energy");
      if (e.c === "diga") return L("+5 energia a turno", "+5 energy per turn");
      if (e.c === "economia") return L("+30% rinforzi · 3 turni", "+30% reinforcements · 3 turns");
      if (e.c === "sabotaggio") return L(`−${partita.v >= 2 ? 35 : 50}% rinforzi al prossimo turno`, `−${partita.v >= 2 ? 35 : 50}% reinforcements next turn`);
      if (e.aggiunte != null) return L(`+${e.aggiunte} truppe`, `+${e.aggiunte} troops`);
      return L(carta.dit, carta.den);
    }

    async function riproduci(prima, eventi, partita, catalogo, etichetta) {
      saltato = false; veloce = false;
      $("#bVeloce").setAttribute("aria-pressed", "false");
      $("#controlliTurno").hidden = false;
      canvas.hidden = false;
      document.body.classList.add("risoluzione-attiva");
      const bilancio = eventi.find((e) => e.k === "bilancio");
      const v = { own: { ...prima.own }, tr: { ...prima.tr }, segni: prima.segni || {} };
      const legacy = partita.v < 2;
      const prodotti = eventi.filter((e) => e.k === "carta" && produzione.has(e.c));
      const rinforzi = eventi.filter((e) => e.k === "rinforzi");
      const azioni = eventi.filter((e) => !prodotti.includes(e) && !rinforzi.includes(e) && e.k !== "bilancio");
      const durata = prodotti.length * 1500 + azioni.reduce((ms, e) => ms + (scontri.has(e.k) ? 950 : tattiche.has(e.k) ? 1040 : 0), 0);
      const ritmo = durata ? Math.max(.68, Math.min(1.55, Math.max(17500, Math.min(30950, durata)) / durata)) : 1;
      const applicaOra = (e) => applica(v, e, legacy);
      const fx = (ms, voci, bersaglio, tipo, conquista) => pausa(ms, (t) => {
        preparaCanvas();
        if (tipo) impatto(bersaglio, tipo, t);
        const xy = conquista != null && !riduci.matches && punto(bersaglio);
        if (xy) {
          ctx.globalAlpha = 1 - t; ctx.strokeStyle = colore(conquista); ctx.lineWidth = 4;
          ctx.beginPath(); ctx.arc(...xy, 13 + t * 32, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
        }
        numeri(voci, t);
      });
      const nome = (p) => partita.pl[p]?.nome || L("Neutrale", "Neutral");
      const dove = (t) => typeof t === "string" ? NT(t) : t == null ? "" : nome(t);

      async function carta(e, prod) {
        const C = catalogo[e.c];
        if (!C || saltato) return;
        const n = L(C.it, C.en), target = typeof e.t === "string" ? e.t : null;
        titolo(prod ? "produzione" : "tattiche", n, e.p);
        quadro.append(el("p", null, [nome(e.p), dove(e.t), effettoCarta(e, C, partita)].filter(Boolean).join(" · ")));
        figura.querySelector("img").src = `img/carte/${e.c}.webp`;
        figura.querySelector("figcaption").textContent = n;
        figura.hidden = false;
        const ms = prod ? 1500 : 1040 * ritmo;
        await pausa(ms * .55, (t) => {
          figura.style.transform = riduci.matches ? "none" : `translate(${(1 - t) ** 2 * 132}px, ${(1 - t) ** 2 * 90}px)`;
        });
        if (!prod && target && !riduci.matches && !saltato && inquadra(target)) await pausa(440);
        if (!prod && target && !riduci.matches && !saltato) {
          figura.style.transform = "none";
          const rect = figura.getBoundingClientRect();
          await pausa(ms * .29, (t) => {
            const q = punto(target);
            if (q) figura.style.transform = `translate(${(q[0] - rect.x - rect.width / 2) * t}px, ${(q[1] - rect.y - rect.height / 2) * t}px) scale(${1 - t * .9})`;
          });
        }
        const delta = saltato ? [] : applicaOra(e);
        await fx(ms * (prod ? .45 : .32), delta, target, esplosioni.has(e.c) ? "esplosione" : ["gas", "tempesta"].includes(e.c) ? e.c : null);
        figura.hidden = true;
        preparaCanvas();
      }
      try {
        mostra(v, true);
        titolo("inizio", etichetta);
        await pausa(1500);
        for (const e of prodotti) { if (saltato) break; await carta(e, true); }
        if (!saltato) {
          titolo("rinforzi", L("Rinforzi", "Reinforcements"));
          await fx(1500, rinforzi.flatMap(applicaOra));
          preparaCanvas();
        }
        if (!saltato) {
          titolo("classifica", L("Classifica del turno", "Turn standings"));
          quadroClassifica(v, partita, bilancio);
          chiuso = false; await pausa(2500); chiuso = false;
        }
        for (const e of azioni) {
          if (saltato) break;
          if (e.k === "carta") { await carta(e, false); continue; }
          if (scontri.has(e.k)) {
            const testo = e.k === "frontale" ? L("Scontro frontale", "Head-on clash") : e.k === "sposta" ? L("Spostamento", "Movement") : L("Attacco", "Attack");
            titolo("scontri", `${testo} · ${dove(e.da)} → ${dove(e.a)}`, e.p);
            if (!riduci.matches && inquadra(e.a)) await pausa(440);
            await pausa(600 * ritmo, (t) => { if (!riduci.matches) { preparaCanvas(); tratta(e, t); } });
            if (saltato) break;
            const delta = applicaOra(e);
            if (e.preso) quadro.append(el("p", null, L(`${nome(e.p)} conquista ${dove(e.a)}`, `${nome(e.p)} captures ${dove(e.a)}`)));
            if (riduci.matches && delta.some((d) => d.n)) {
              quadro.append(el("p", null, delta.filter((d) => d.n).map((d) => `${dove(d.id)} ${d.n > 0 ? "+" : ""}${d.n}`).join(" · ")));
            }
            await fx(350 * ritmo, delta, e.a, e.k === "sposta" ? null : "fumo", e.preso ? e.p : null);
            preparaCanvas();
          } else if (e.k === "postazione" || e.k === "intercetta") {
            titolo("tattiche", `${e.k === "intercetta" ? L("Contraerea", "Anti-air") : L(catalogo[e.c].it, catalogo[e.c].en)} · ${dove(e.t)}`, e.p);
            await fx(420, applicaOra(e), e.t, e.k === "intercetta" ? "esplosione" : "fumo");
            preparaCanvas();
          } else {
            applicaOra(e);
            const etichette = { tregua: L("Tregua", "Truce"), blocco: L("Sbarramento", "Blockade"),
              scudo: L("Attacco respinto", "Attack blocked"), deviazione: L("Ordine deviato", "Order redirected"),
              eliminato: L("Potenza eliminata", "Power eliminated") };
            if (etichette[e.k]) {
              titolo("scontri", `${etichette[e.k]} · ${e.a ? dove(e.a) : nome(e.p)}`, e.p);
              await pausa(470);
            }
          }
        }
        if (!saltato) {
          titolo("fine", L("Energia e bonus", "Energy and bonuses"));
          for (const p of partita.pl) {
            const n = bilancio ? bilancio.energia[p.i] - bilancio.prima[p.i] : null;
            const bonus = bilancio?.aree[p.i].map(({ area, bonus }) => `${nomeArea(area)} +${bonus}`) || [];
            const presa = bilancio?.conquiste[p.i];
            const parti = [nome(p.i), n == null ? null : L(`+${n} energia`, `+${n} energy`),
              presa ? L(`+${presa} da conquiste`, `+${presa} from captures`) : null, ...bonus].filter(Boolean);
            quadro.append(el("p", null, parti.join(" · ")));
          }
          await pausa(1700);
        }
      } finally {
        via("");
        figura.hidden = true;
        figura.style.transform = "";
        canvas.hidden = true;
        $("#controlliTurno").hidden = true;
        document.body.classList.remove("risoluzione-attiva");
      }
    }
    return { riproduci, interrompi };
  }
  return { crea };
})();
