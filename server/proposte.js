// Alea Mundi — proposte diplomatiche degli spettatori con più invitati (Andrea 23/11: "tocco l'Italia, seleziono Germania,
// Francia, Svizzera e Austria e confermo una volta sola"). Tipi: coalizione, patto difensivo, unione.
// Gli inviti partono insieme e ogni governo risponde al turno dopo (server/episodio.js → risolvi). Le regole delle risposte
// stanno nel motore (js/potenze.js, compito D di Codex: G.POT.rispostaInvito, formaCoalizione, pattoDifensivo,
// idoneaUnione, proponiUnione); finché mancano vale la regola di riserva qui sotto (ideologia compatibile, niente guerra
// tra loro, nemici comuni). Stesso file per l'API (costi, limiti) e per il server del turno.
(function (root) {
  const TIPI = {
    alleanza: { costo: 40, perInvitato: 10, min: 1, max: 6 },
    interrompi: { costo: 40, perInvitato: 0, min: 1, max: 1 },
    coalizione: { costo: 60, perInvitato: 15, min: 1, max: 6 },
    patto: { costo: 40, perInvitato: 10, min: 1, max: 6, turni: 12 },
    unione: { costo: 150, perInvitato: 30, min: 1, max: 5 },
  };
  const costo = (tipo, n) => (TIPI[tipo] ? TIPI[tipo].costo + TIPI[tipo].perInvitato * n : null);

  // risposta di riserva di un governo (se il motore non ha ancora G.POT.rispostaInvito)
  function rispostaRiserva(G, da, o, altri) {
    if (!G.ownedBy(o).length) return { si: false, motivo: "non esiste più" };
    if (G.atWar(da, o)) return { si: false, motivo: "in guerra con chi invita" };
    if (altri.some((x) => x !== o && G.atWar(x, o))) return { si: false, motivo: "in guerra con un altro invitato" };
    const comp = G.compat && G.ideo ? G.compat(G.ideo(da), G.ideo(o)) : true;
    const nemici = (x) => new Set(G.state.dip ? G.relsOf(x, "war") : []);
    const comune = [...nemici(da)].some((x) => nemici(o).has(x));
    const p = (comp ? 0.55 : 0.15) + (comune ? 0.3 : 0) + (G.allies(o).includes(da) ? 0.25 : 0);
    const si = Math.random() < Math.min(0.95, p);
    return { si, motivo: si ? (comune ? "nemico comune" : comp ? "governi affini" : "interesse del momento") : comp ? "preferisce restare fuori" : "governo incompatibile" };
  }

  // al turno: risponde ogni invitato, poi la proposta parte con chi ha accettato (se almeno uno)
  // coda = [{ n, tipo, da, invitati: [o] }] → [{ n, tipo, da, stato, invitati: [{ o, stato, motivo }], eventi }]
  function risolvi(G, coda) {
    const POT = G.POT || {}, out = [], eventi = [];
    for (const p of coda || []) {
      if (!TIPI[p.tipo] || !G.ownedBy(p.da).length) { out.push({ n: p.n, stato: "fallita", invitati: (p.invitati || []).map((o) => ({ o, stato: "no", motivo: "proposta non valida" })) }); continue; }
      const inv = (p.invitati || []).filter((o) => o !== p.da);
      if (p.tipo === "interrompi") {
        const [o] = inv;
        if (G.rel(p.da, o)?.t === "ally") {
          delete G.state.dip[G.rkey(p.da, o)];
          eventi.push({ type: "ally", o: p.da, ids: [G.capital(p.da), G.capital(o)].filter(Boolean),
            text: `Alleanza interrotta tra ${G.name(p.da)} e ${G.name(o)}` });
        }
        out.push({ n: p.n, stato: "partita", invitati: p.risposte });
        continue;
      }
      // risposte gia' date dall'API (risposte rapide): non si chiede di nuovo, si applica
      const risposte = Array.isArray(p.risposte) ? p.risposte.filter((r) => r && inv.includes(r.o)).map((r) => ({ o: r.o, stato: r.stato === "si" ? "si" : "no", motivo: r.motivo })) : inv.map((o) => {
        const r = POT.rispostaInvito ? POT.rispostaInvito(p.da, o, inv) : rispostaRiserva(G, p.da, o, inv);
        return { o, stato: r && r.si ? "si" : "no", motivo: (r && r.motivo) || undefined };
      });
      const si = risposte.filter((r) => r.stato === "si").map((r) => r.o);
      let stato = si.length ? "partita" : "fallita", ev = null;
      if (si.length) {
        const membri = [p.da, ...si];
        if (p.tipo === "alleanza") {
          for (const q of risposte.filter((x) => x.stato === "si")) {
            if (!G.ownedBy(q.o).length || G.atWar(p.da, q.o)) {
              q.stato = "no";
              q.motivo = G.atWar(p.da, q.o) ? "Guerra con il proponente" : "Paese indisponibile";
              continue;
            }
            G.setRel(p.da, q.o, { t: "ally", until: G.state.round + G.ts(30) });
            eventi.push({ type: "ally", o: p.da, ids: [G.capital(p.da), G.capital(q.o)].filter(Boolean),
              text: `Alleanza tra ${G.name(p.da)} e ${G.name(q.o)}` });
          }
          if (!risposte.some((x) => x.stato === "si")) stato = "fallita";
        } else if (p.tipo === "coalizione") {
          const r = POT.formaCoalizione ? POT.formaCoalizione(p.da, si) : null;
          if (r && r.scartati) for (const x of r.scartati) { const q = risposte.find((y) => y.o === x.o); if (q) { q.stato = "no"; q.motivo = x.motivo; } }
          if (!r) for (let i = 0; i < membri.length; i++) for (let j = i + 1; j < membri.length; j++) G.setRel(membri[i], membri[j], { t: "ally", until: G.state.round + G.ts(30) });
          ev = (r && r.evento) || { type: "coal", o: p.da, ids: membri.flatMap((o) => G.ownedBy(o)), text: `Nasce una coalizione: ${membri.map((o) => G.name(o)).join(", ")}` };
        } else if (p.tipo === "patto") {
          const r = POT.pattoDifensivo ? POT.pattoDifensivo(membri, TIPI.patto.turni) : null;
          if (!r) for (let i = 0; i < membri.length; i++) for (let j = i + 1; j < membri.length; j++) G.setRel(membri[i], membri[j], { t: "ally", until: G.state.round + TIPI.patto.turni });
          ev = (r && r.evento) || { type: "ally", o: p.da, ids: membri.flatMap((o) => G.ownedBy(o)), text: `Patto difensivo tra ${membri.map((o) => G.name(o)).join(", ")}` };
        } else if (p.tipo === "unione") {
          const r = POT.proponiUnione ? POT.proponiUnione(membri) : { ok: false, motivo: "unione non ancora disponibile nel motore" };
          if (r && r.ok) ev = r.evento || { type: "fed", o: r.o, ids: G.ownedBy(r.o), text: `Nasce ${r.nome}` };
          else { stato = "fallita"; for (const q of risposte) if (q.stato === "si") { q.stato = "no"; q.motivo = (r && r.motivo) || "i governi non si fondono"; } }
        }
      }
      if (ev) eventi.push(ev);
      out.push({ n: p.n, tipo: p.tipo, da: p.da, stato, invitati: risposte });
    }
    return { esiti: out, eventi };
  }


  // ---- risposte rapide (Andrea 23/11: niente costi, niente attese di mezz'ora) ----
  // Il motore pubblica a ogni turno i dati diplomatici essenziali (datiDiplomazia -> ultimo.dip); l'API fa rispondere i
  // governi allo scontro dopo la conferma (~15 s) con la stessa regola del motore (G.POT.rispostaInvito, js/potenze.js),
  // dadi ripetibili dal numero della proposta. L'alleanza entra nella partita al turno dopo (risolvi con p.risposte).
  function datiDiplomazia(G) {
    const own = G.state.owner, owners = [...new Set(Object.values(own))];
    const ideo = (o) => { const gov = G.gov(o), nota = G.state.pol && G.state.pol[o] && G.state.pol[o].ideo; return ({ C: "com", I: "isl", E: "isl", G: "mil", A: "mon" }[gov]) || (gov === "D" ? (["naz", "con", "mil", "mon"].includes(nota) ? nota : "naz") : (nota || "lib")); };
    const out = {}, ideologie = new Set();
    for (const o of owners) {
      const vic = new Set();
      for (const t of G.ownedBy(o)) for (const v of (G.adj[t] || [])) if (own[v] !== o) vic.add(own[v]);
      const i = ideo(o); ideologie.add(i);
      out[o] = { i, w: G.wars(o), a: G.allies(o), c: (G.state.lead && G.state.lead[o] && G.state.lead[o].c) || undefined, v: [...vic] };
    }
    const comp = {};
    for (const x of ideologie) comp[x] = [...ideologie].filter((y) => G.compat(x, y));
    return { o: out, comp };
  }
  function seed(s) { let a = 2166136261; for (let i = 0; i < s.length; i++) { a ^= s.charCodeAt(i); a = Math.imul(a, 16777619); } return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function risposteRapide(dip, p) {
    const D = dip && dip.o ? dip.o : {}, R = seed("proposta/" + p.n);
    const guerra = (x, y) => !!(D[x] && D[x].w.includes(y));
    const alleabili = (x, y) => !guerra(x, y) && !!(D[x] && D[y] && (dip.comp[D[x].i] || []).includes(D[y].i));
    const inv = [...new Set(p.invitati)].filter((o) => o !== p.da && D[o]);
    return (p.invitati || []).map((o) => {
      if (!D[o] || !D[p.da] || o === p.da) return { o, stato: "no", motivo: "Paese indisponibile" };
      if (guerra(p.da, o)) return { o, stato: "no", motivo: "Guerra con il proponente" };
      if (!alleabili(p.da, o)) return { o, stato: "no", motivo: "Governi incompatibili" };
      if (p.tipo === "alleanza" && !(p.vicini || D[p.da].v).includes(o)) return { o, stato: "no", motivo: "Il confine è cambiato" };
      const altri = p.tipo === "alleanza" ? [] : inv.filter((x) => x !== o);
      if (altri.length && altri.every((x) => guerra(o, x))) return { o, stato: "no", motivo: "In guerra con gli altri invitati" };
      const comuni = D[p.da].w.filter((x) => guerra(o, x)).length;
      const rapporti = altri.reduce((n, x) => n + (guerra(o, x) ? -2 : D[o].a.includes(x) ? 1 : 0), 0);
      const carattere = { conq: 0.08, para: -0.16, opp: 0.04, prud: -0.04, paci: -0.12 }[D[o].c] || 0;
      const pr = Math.max(0.12, Math.min(0.92, 0.5 + 0.12 * comuni + 0.06 * rapporti + carattere + (D[p.da].v.includes(o) ? 0.1 : 0) + (D[p.da].a.includes(o) ? 0.16 : 0)));
      const si = R() < pr;
      return { o, stato: si ? "si" : "no", motivo: si ? (comuni ? "Nemici in comune" : "Interessi compatibili") : rapporti < 0 ? "Tensioni con gli invitati" : "Il governo preferisce restare fuori" };
    });
  }

  const api = { TIPI, costo, risolvi, rispostaRiserva, datiDiplomazia, risposteRapide, RAPIDE: ["coalizione", "patto", "alleanza"] };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.GD_PROPOSTE = api;
})(typeof window !== "undefined" ? window : this);
