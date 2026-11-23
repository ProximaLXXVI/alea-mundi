// Alea Mundi — proposte diplomatiche degli spettatori con più invitati (Andrea 23/11: "tocco l'Italia, seleziono Germania,
// Francia, Svizzera e Austria e confermo una volta sola"). Tipi: coalizione, patto difensivo, unione.
// Gli inviti partono insieme e ogni governo risponde al turno dopo (server/episodio.js → risolvi). Le regole delle risposte
// stanno nel motore (js/potenze.js, compito D di Codex: G.POT.rispostaInvito, formaCoalizione, pattoDifensivo,
// idoneaUnione, proponiUnione); finché mancano vale la regola di riserva qui sotto (ideologia compatibile, niente guerra
// tra loro, nemici comuni). Stesso file per l'API (costi, limiti) e per il server del turno.
(function (root) {
  const TIPI = {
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
      const risposte = inv.map((o) => {
        const r = POT.rispostaInvito ? POT.rispostaInvito(p.da, o, inv) : rispostaRiserva(G, p.da, o, inv);
        return { o, stato: r && r.si ? "si" : "no", motivo: (r && r.motivo) || undefined };
      });
      const si = risposte.filter((r) => r.stato === "si").map((r) => r.o);
      let stato = si.length ? "partita" : "fallita", ev = null;
      if (si.length) {
        const membri = [p.da, ...si];
        if (p.tipo === "coalizione") {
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

  const api = { TIPI, costo, risolvi, rispostaRiserva };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.GD_PROPOSTE = api;
})(typeof window !== "undefined" ? window : this);
