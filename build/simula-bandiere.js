// Partite ripetibili con le regole del Live, indipendenti dal salvataggio corrente.
const { caricaMotore } = require("../server/motore");
const { regole } = require("../server/genera");

function campione(Match) {
  const partite = 6, limite = 32, visti = new Set(), estratti = [];
  const random = Math.random;
  try {
    for (let seed = 1; seed <= partite; seed++) {
      let x = seed * 8171, esempi = 0;
      const raccolti = [];
      Math.random = () => {
        x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
        return x / 4294967296;
      };
      const G = caricaMotore();
      G.newGame("storia");
      regole(G);
      G.settings.events.economy = false;
      for (let r = 1; r <= limite && !G.state.over; r++) {
        while (G.state.fight < G.settings.fightsPerRound && !G.state.over) {
          const scontro = G.pickFight();
          if (!scontro) break;
          let esito;
          do { esito = G.roll(scontro); } while (esito.winner === "tie");
          G.apply(scontro, esito);
        }
        if (G.state.over) break;
        G.endRound();
        if (r % 4) continue;
        for (const id of G.owners()) {
          if (!G.composesFlag(id)) continue;
          const nome = G.flagName(id), info = G.compInfo(id);
          if (!info.territori?.length || !info.members.length) continue;
          const k = G.compKey(nome, info);
          if (visti.has(k)) continue;
          visti.add(k);
          raccolti.push({ nome, info, r, match: Match.corrispondenza(nome, info) });
        }
      }
      const ordinati = raccolti.sort((a, b) => Number(!!b.match) - Number(!!a.match) ||
        Number(b.info.union) - Number(a.info.union) || b.info.territori.length - a.info.territori.length);
      const nomi = new Set();
      for (const s of ordinati) {
        if (nomi.has(s.nome) || esempi >= 4) continue;
        nomi.add(s.nome);
        estratti.push({ ...s, motivo: `Simulazione ${seed}, turno ${s.r}.` });
        esempi++;
      }
    }
  } finally {
    Math.random = random;
  }
  return { partite, limite, stati: visti.size, estratti };
}
module.exports = campione;
