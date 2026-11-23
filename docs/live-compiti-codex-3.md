# Alea Mundi live — terzo blocco per Codex: missili, testate e scudi a tempo

Stesse regole (`docs/live-compiti-codex.md`). Claude Code ha già fatto la diretta veloce sul suo ramo `live/claude` (commit `29d7f0c`): guardalo come modello, in particolare `server/diretta.js` (risoluzione deterministica e ripetibile) e la sezione "diretta veloce" in `functions/api/[[path]].js` (`direttaAvanza`: risolve in ordine al primo che chiede, `INSERT OR IGNORE`, quindi stesso esito per tutti e anche con tutti i browser chiusi). Per vederlo: `git show 29d7f0c`.

## F. Lanci a tempo (`server/lanci.js` nuovo + aggancio minimo nell'API)

Oggi i missili arrivano al turno dopo (mezz'ora, `server/interventi.js` `ATTACCHI` / `risolviAttacchi`). Vanno portati a tempi brevi **dal lancio effettivo**:

- **Missile normale**: 3 minuti fissi. **Testata speciale (nucleare)**: 6–8 minuti, massimo 10.
- Prima della partenza il leader del paese lanciatore può rifiutare (regole che esistono già, `LANCIA_M` / `LANCIA`): la decisione si prende al lancio, in modo ripetibile (seme dal numero del lancio).
- **Durante il volo** gli altri spettatori possono intervenire per intercettare (riusa `rinforzo` lato "dif" e "att").
- **Scudi** preparati prima: restano attivi per la durata del gioco anche se chi li ha costruiti è assente; contano nell'esito.
- **Risoluzione con i browser chiusi**: l'esito si calcola alla scadenza come funzione pura di (lancio, rinforzi arrivati prima della scadenza, scudi attivi alla scadenza). Chi chiede dopo (spettatore, server del turno, timer) ottiene lo stesso esito. Registra l'esito una volta sola (aggiornamento condizionato su `stato = 'attivo'`), con premi e rimborsi già previsti in `segnaEseguiti`.
- Il motore applica gli effetti (danni, guerra, reazione del mondo) al turno dopo: `server/episodio.js` legge gli esiti già decisi invece di tirare di nuovo. Concorda il punto con un commento nel codice; Claude Code farà il merge.

Mettere la logica in `server/lanci.js` (UMD come `server/diretta.js`, niente `Math.random`). Nell'API aggiungi **solo** il blocco che smista `via === "lanci" || via.startsWith("lanci/")` verso le tue funzioni (in fondo alla sezione, una riga in `onRequest`), così il merge con le modifiche di Claude è semplice.

Endpoint (contratto):

```
POST /api/lanci          { id, tipo: "missile"|"nucleare", da, a }  → { ok, n, parte, arriva, stato: "in volo"|"rifiutato" }
GET  /api/lanci          → { ora, lanci: [{ n, tipo, da, a, parte, arriva, stato, att, dif, esito? }], scudi: [{ o, fino }] }
POST /api/lanci/difendi  { id, n, punti } · POST /api/lanci/scudo { id, o }
```

Lato sito usa i tuoi `GD_FX.lancio` / `GD_FX.esitoLancio` / `GD_FX.scudo` con il conto alla rovescia, e "Segui il lancio" del compito E.

## Prove obbligatorie

- `build/test-lanci.mjs` (D1 finto come `build/test-api-locale.mjs`): lancio → nessuna richiesta per 3 minuti simulati (orologio finto) → la prima richiesta dopo la scadenza dà l'esito; una seconda richiesta dà lo stesso esito; premi pagati una volta sola; scudo preparato prima che intercetta.
- Prova nel browser con `node build/live-serve.mjs 8380` (sito + API in locale, file sul ramo di Claude: copialo).


## Consegna Codex del 23 novembre 2026

`server/lanci.js` decide la partenza usando il numero del lancio e il carattere del leader. Un missile dura 180 secondi. Una testata dura 6, 7 oppure 8 minuti con una durata ripetibile. Scudi e rinforzi entrano nel calcolo se sono validi alla scadenza. L’API registra l’esito al primo accesso utile dopo la scadenza e la transizione accredita i premi una sola volta. Un rifiuto del leader restituisce i punti. In `functions/api/[[path]].js` sono stati aggiunti l’import e lo smistamento `lanci`.

Il sito mostra conto alla rovescia, scudi e risultato attraverso `GD_FX`. Il pulsante «Segui il lancio» appare anche durante una battaglia. «Rivedi sul globo» riproduce l’esito personale. Il pulsante per rinforzare l’attacco usa `/api/lanci/rinforza`. La difesa usa `/api/lanci/difendi`.

Prove eseguite.

- `node build/test-lanci.mjs` con SQLite, orologio controllato, scudo posato prima del lancio, scadenza senza richieste, letture concorrenti, premio unico, rinforzo tardivo e rifiuto.
- `node build/test-api-locale.mjs` per la regressione dell’API precedente.
- `node build/web-build.js --dati <cartella-dati-live>` e prova Chrome desktop e touch con `node build/live-serve.mjs 8388`. Verificati scudo, lancio dalla scheda del globo, durata di tre minuti, conto alla rovescia e «Segui il lancio».

### Cosa resta

Sul ramo di Claude Code, in `server/episodio.js`, leggere `GET /api/lanci?dal=<inizio finestra in ms>` e passare i risultati a `applicaAlTurno(G, risposta.lanci, INT)` prima delle battaglie decisive. Incorporare gli eventi restituiti nella cronaca del turno. Il modulo ignora gli esiti già applicati e apre la guerra o registra gli effetti sulla base dell’esito deciso dall’API. Il test di F copre anche una seconda applicazione dello stesso esito. Verificare il collegamento nell’episodio integrato e provare un lancio che attraversa il cambio di turno. Verificare anche il budget CPU sul piano gratuito una volta integrato. La lettura del lancio applica solo le patch ai dati necessari e il browser interroga l’API ogni 15 secondi a riposo e ogni 5 con un lancio attivo.
