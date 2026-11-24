# Alea Mundi live — lavoro diviso tra Claude Code e Codex

23/11/2026. Riferimenti di design: `W:\progetti\alea-mundi-live-brainstorming.md` e `W:\progetti\alea-mundi-live-interazioni.md` (leggili prima di iniziare).
Base comune: commit `5656df4` (PR #1, battaglie live più rapide). Commit locali a ogni blocco stabile. **Niente push su `main`, merge, `solo_sito` o reset di stagione senza conferma esplicita di Andrea.**

## Rami

| Chi | Ramo | Parte da |
| --- | --- | --- |
| Claude Code | `live/claude` | `5656df4` |
| Codex | `live/codex` | `5656df4` |

Il merge dei due rami lo fa Claude Code alla fine, dopo le prove.

## Chi tocca cosa (per non pestarsi i piedi)

| Codex — suoi file | Claude Code — suoi file |
| --- | --- |
| `js/game.js`, `js/potenze.js` (finali, pressione sul fronte) | `web/js/sito.js` (regia della diretta, dadi, scelta del fronte) |
| `build/sim*.js`, `build/test-finali.js`, nuovi test di simulazione | `server/episodio.js`, `server/genera.js`, `server/interventi.js` |
| `web/js/globo.js`, `web/js/rotte.js` (animazioni) | `functions/api/[[path]].js` (voto, coda, coalizioni, lanci a tempo) |
| `web/js/adesso.js`, `web/js/ui.js`, `web/js/guida.js` (azioni toccando il globo) | nuovi file `web/js/diretta.js`, `web/js/diplomazia.js` |

File condivisi (`web/index.html` per i tag script, `web/js/en.js` per le traduzioni): solo aggiunte in fondo, niente riscritture.

## Compiti di Codex

### A. Finale di stagione (motore + simulazioni)

Dal documento di base, sezione "Come finisce la stagione". Due regole insieme.

1. **Pressione sul fronte.** La calcola la **diretta veloce di Claude Code** (`server/diretta.js`, scontri ogni 15 s): vittorie ripetute dell'attaccante sullo stesso confine alzano la pressione, una vittoria difensiva o un sostegno la abbassano, a 1 c'è lo **sfondamento** (un territorio di confine passa di mano). A ogni turno `server/episodio.js` applica gli sfondamenti e mette in `state.pressione` i valori correnti (`{ "oA|oD": 0..1 }`, chiave = impero attaccante|impero difensore). **Compito di Codex:** nel motore (`js/game.js`, `apply`/`pickFight`) usare `state.pressione` nelle battaglie decisive del turno (con pressione alta meno stallo e fronte scelto più spesso), e misurarne l'effetto nelle simulazioni (lì puoi simulare la pressione con una funzione finta).
2. **Vittoria per controllo regionale.** Macroregioni (proposta: continenti/subcontinenti, ~8–10). Un impero o una coalizione che tiene la maggioranza in N macroregioni per T turni vince. Si aggiunge ai finali già esistenti (`checkEnd` in `js/potenze.js`: pace, equilibrio, impero, limite 400).
3. **Soglie scelte con simulazioni** (`build/sim.js`, `build/stagioni.js`): misura quanto spesso il finale nasce dalla partita, quanto dura la fase in cui si può ribaltare, se la difesa ha margine. Scrivi i numeri in `docs/live-finali-simulazioni.md`.
4. **Funzione esposta per il sito (contratto con Claude):**
   ```js
   GD.game.POT.corsaVittoria()  // → [{ o, nome, regioni:[{id,quota}], servono, turniTenuti, turniServono, dove:[idTerritorio] }]
   ```
   `dove` = territori dove intervenire per fermarlo. Claude Code li mostra sul globo e nella diretta.
5. Finale simulato verificabile: `node build/test-finali.js` deve produrre almeno una stagione chiusa per controllo regionale.

### B. Animazioni sul globo (`web/js/globo.js`, `web/js/rotte.js`)

Riusa gli effetti live che esistono (lancio, scia, impatto, intercettazione, voli presidenziali). Esponi queste funzioni su `window.GD_FX` (Claude Code le chiama dagli stati delle azioni):

```js
GD_FX.lancio({ id, da, a, parte, arriva, tipo })   // tipo "missile"|"nucleare": scia + conto alla rovescia sul globo fino a arriva (ms epoch)
GD_FX.esitoLancio(id, "colpito"|"intercettato")    // impatto o intercettazione nel punto giusto
GD_FX.scudo(o, attivo)                              // anello azzurro attorno al paese o; si illumina in intercettazione
GD_FX.deviaVolo(idVolo, nuovaMeta)                  // l'aereo cambia rotta, la meta nuova si accende
GD_FX.inviti(da, [{ o, stato:"attesa"|"si"|"no" }]) // linee tratteggiate; continue per "si", spente per "no"
GD_FX.unione({ membri:[o], bandiera, nome })        // evidenzia i territori insieme + bandiera comune
GD_FX.sostegno(a, d, lato)                          // illumina il lato del confine che riceve aiuto
GD_FX.vista(o|{lat,lon})                            // sposta la camera (per "Segui il lancio" / "Rivedi sul globo")
```

Tutte idempotenti (richiamarle con lo stesso id aggiorna, non duplica). Devono funzionare su telefono.

### C. Azioni toccando il globo (`web/js/adesso.js`, `web/js/ui.js`)

Toccando un paese, un fronte o una rotta compaiono subito le azioni pertinenti (vedi `alea-mundi-live-interazioni.md`, "Intervenire dal globo"). Prima della conferma: paesi coinvolti, costo in punti gratuiti, effetto atteso; dopo: stato effettivo. Riusa le azioni esistenti in `server/interventi.js` (`TIPI`, `ATTACCHI`) e gli endpoint esistenti (`POST /api/intervento`, `/api/attacco`, `/api/rinforzo`).

Fai un **registro delle azioni** così Claude Code aggiunge le sue (coalizione, patto difensivo, unione, voto sul fronte) senza toccare i tuoi file:

```js
window.AM_AZIONI.registra({
  id, gruppo,            // "fronte"|"crisi"|"diplomazia"|"paese"|"rotta"|"missili"
  quando(ctx),           // ctx = { o, d?, fronte?, volo?, stato } → true se pertinente
  titolo(ctx), costo(ctx), anteprima(ctx), // anteprima → { coinvolti:[o], effetto:"testo" }
  bersagli?: { multipli: bool, max },      // selezione di altri paesi sulla mappa
  conferma(ctx, scelti)  // → Promise<{ stato:"inviata"|"in attesa"|"accettato", ... }>
});
```

## Compiti di Claude Code (per sapere cosa arriva)

1. Diretta veloce: 4 battaglie al minuto, dadi che si fermano insieme, due fronti proposti durante il lancio, voto se più spettatori, un intervento che cambia davvero lo scontro successivo (strato veloce sul server/API, stesso esito per tutti).
2. Coalizione con invito multiplo (Italia → Germania, Francia, Svizzera, Austria), patto difensivo, rafforza i vicini, Proponi unione.
3. Missili 3 min / testata 6–8 (max 10) dal lancio effettivo, intercettazione, scudi, risoluzione con i browser chiusi; Segui il lancio; al rientro l'esito dell'ultima azione con Rivedi sul globo.


## Consegna Codex del 23 novembre 2026

| Compito | Commit locale | Risultato |
| --- | --- | --- |
| A | `dca7169` | Pressione direzionale nei combattimenti decisivi, finale per tre macroregioni tenute dodici turni e dati per la corsa sul globo. |
| B | `ae5b947` | Otto funzioni di animazione live su `GD_FX`, compatibilità con il lancio precedente e selezione delle rotte sul globo. |
| C | `0dcbc40` | Azioni contestuali con costo, anteprima, conferma e stato. Il registro `AM_AZIONI.registra` accetta azioni esterne e selezione multipla. |
| D | `f06d1de` | Risposte dei governi, coalizione compatibile, patto difensivo, fusione con anteprima e rinforzo del vicino sul prossimo scontro difensivo. |
| E | `8ca3b3c` | Proposte multiple con chiave stabile al retry, stato per invitato, primo esito al rientro, «Rivedi sul globo» e «Segui il lancio». |
| F | Commit locale F | Lanci brevi, scudi, rinforzi, esito e accrediti idempotenti, con integrazione grafica in Adesso. |

I numeri di A sono in [live-finali-simulazioni.md](./live-finali-simulazioni.md). La prova mirata è `node build/test-finali.js --regionale`. Il comando storico `node build/test-finali.js` include la stessa prova. Per D usare `node build/test-coalizioni.js`.

Per il sito usare `node build/web-build.js --dati <cartella-dati-live>` e `node build/live-serve.mjs 8380`. La prova Chrome ha usato la porta 8388, con database SQLite isolato tramite `ALEA_LIVE_LOCAL_DIR`. Per B, C ed E sono stati verificati desktop 1600×900 e touch 390×844, includendo registro esterno, conferma, inviti con risposte al rientro e replay. Per F sono stati eseguiti `node build/test-lanci.mjs`, `node build/test-api-locale.mjs` e la prova Chrome con il server locale.

Resta l’integrazione sul ramo di Claude Code e la verifica con la diretta veloce e l’API proposte nello stesso checkout. Per applicare al mondo gli esiti già registrati di F, il turno deve chiamare `applicaAlTurno` come indicato nel [dettaglio dei lanci](./live-compiti-codex-3.md).

## Consegna G e H

- G. Guida live in cinque passi, disponibile anche per chi aveva già completato la versione precedente. Il riflettore si sospende quando si apre il menu azioni e riprende dallo stesso passo.
- H. Aerei, navi, treni e convogli sono disegnati al 50% a ogni zoom. Le coordinate usate per selezionare i voli e le rotte restano quelle originali.
- Prova locale. Generare i dati e la build, quindi avviare `node build/live-serve.mjs 8390`. Su Chrome PC 1600×900 e touch 390×844 sono stati verificati i cinque passi, il menu azioni, la migrazione e la riapertura della guida. `node --check` sui tre script. Per H sono stati verificati la misura dello sprite presidenziale e un tocco sul bordo della sua area a tre zoom. La prova H ha rilevato zero errori JavaScript.
- Gli screenshot PC e telefono della guida e dei mezzi sono in `build/shots`.

## 24 novembre 2026 – Testi della diretta
- Completato il punto 5 della consegna del 23/11. Testi italiani e inglesi aggiornati in descrizione, guida, Adesso, profilo, Spettatori e Azioni. Le conferme delle azioni in coda mostrano l’orario previsto quando disponibile. Il pronostico usa il conto alla rovescia al prossimo aggiornamento.
- Prove riuscite: build con i dati locali, controllo sintattico, API SQLite e lanci brevi. In Chrome su desktop IT e telefono emulato EN verificati descrizione, domanda, salvataggio del pronostico, conto alla rovescia e caso senza scadenza.
- Il motore continua a elaborare pronostici e azioni in coda al ciclo periodico. Restano i punti 1–4 e 6–13, comprese le prove online.

## 24 novembre 2026 – Rifiniture e prove della diretta
- Punti 1–4 e 6–9. Le bandierine non vengono disegnate dietro al marchio. Adesso usa l’altezza effettiva della battaglia. Su telefono carte e dadi sono compatti, i controlli per voto e sostegno si aprono a richiesta e la Corsa alla vittoria occupa una riga. La guida si sospende sopra finestre e menu. Colori e motivazioni IT/EN aggiornati in Azioni, proposte e Adesso.
- Punto 10. Simulate 24 ore per ciascun limite di 40, 24 e 16. Il campione alla soglia 40 è finito dopo 132 cicli. I risultati e il comando di riproduzione sono in [live-finali-simulazioni.md](./live-finali-simulazioni.md). Proposta: mantenere il limite attuale di 40.
- Punti 11–12. Il test vota e sostiene lo stesso fronte con margine prima dello scontro. La prova a sito chiuso confronta tutte le righe, usando mappa e adiacenze come l’API. Passati voto, sostegno e identità degli scontri in Chrome PC e telefono. Segui il lancio e Rivedi sul globo verificati fino all’esito del lancio locale da 180 secondi. A zoom 1×, 2× e 4× verificati disegno e timer, flash dello scudo e impatto. Confrontate inoltre sei larghezze desktop, guida con finestre e comandi ripiegabili in inglese su telefono.
- Punto 13 aperto. Dopo la pubblicazione verificare uno scambio di episodio, il recepimento delle conquiste e gli eventuali errori CPU nei log Cloudflare. Prove locali da una build con `node build/web-build.js --dati C:/Repo/GeoDadi-claude/dati` e `node build/live-serve.mjs 8390`, poi `node build/test-diretta.js 8390 125`, `node build/test-diretta-chiusa.mjs C:/Repo/GeoDadi-claude/dati`, `node build/test-proposte.mjs C:/Repo/GeoDadi-claude/dati` e `node build/test-lanci.mjs`.

## 24 novembre 2026 – Ritorno al sorteggio e al globo

- La diretta sorteggia a pari probabilità una potenza che ha un vicino attaccabile, poi una potenza confinante e la coppia di territori. Patti, tregue e alleanze escludono gli scontri tra chi li rispetta. Il globo 3D resta la vista principale.
- Una battaglia al minuto. Tre dadi per parte, ordinati per coppie. La differenza dei dadi dà i punti, con un vantaggio relativo di forza limitato al 15%. In parità il confine resta fermo. Chi vince prende il territorio messo in gioco, anche in difesa e anche se è una capitale. Se il perdente ha altri territori, il governo si trasferisce tra quelli. Una resa totale è rara e richiede instabilità e un distacco netto.
- Il registro usa ancora finestre di 30 secondi per mantenere compatibili le righe D1. Si combatte solo a ogni seconda finestra. Il ciclo di GitHub Actions applica le conquiste già avvenute, elabora le azioni e aggiorna lo stato del mondo. Nella versione nuova i cambi di mappa sono recepiti appena esce l’episodio, mentre la cronaca può comparire successivamente. Il riepilogo non genera altre battaglie.
- Le coalizioni contro una minaccia danno un vantaggio limitato contro quel bersaglio. Le fusioni restano una decisione separata. La forza combina i fattori del motore, comprese risorse, ricerca, aiuti e logoramento su più fronti. Il ritmo di ricerca è dimezzato, con soglie più alte per le tecnologie avanzate e tre tappe intermedie. I progressi esistenti restano leggibili. Il finale regionale è sospeso nella diretta classica.
- Su telefono Adesso si apre a richiesta. Un nuovo esito fa apparire una notifica compatta. Pronostici e missione difesa lasciano il globo. Tocco sul paese apre Panoramica, inquadra l’intero dominio e permette di entrare in Azioni nella stessa scheda. Agisci resta la scorciatoia globale. Le tratte sono visibili per la potenza selezionata o quando si attiva il livello.
- In due simulazioni di 24 ore con 60 secondi tra gli scontri, 1.440 battaglie e 1.393–1.396 conquiste hanno lasciato 26–32 imperi. Una terza simulazione è utile solo per osservare la durata tipica dopo il primo giorno.
- Il formato precedente è compatibile durante la transizione. La nuova partita entra in regime con il primo aggiornamento che pubblica `diretta.classica`. Il nuovo calendario combatte nel corso della stagione esistente. I test di riferimento sono `node build/test-diretta-classica.js`, `node build/test-episodio.js 8`, `node build/test-api-locale.mjs` e `node build/test-lanci.mjs`.

## Ingresso, notifiche e confini delle notizie – 24 novembre 2026

- L’ingresso spiega battaglia al minuto, tre dadi e conquista. Entra in diretta è il comando principale. Le modalità in solitaria sono in una sezione apribile. Per chi ritorna resta il saluto con le novità del mondo.
- Adesso mostra una pila compatta. Ogni notifica si chiude con un gesto verso sinistra o con la X. La lista sparisce quando è vuota. Gli identificativi chiusi restano nella memoria locale del browser, per profilo. Azioni, risultati e diario continuano a usare i dati originali.
- Quando una notizia viene mostrata, il globo illumina il contorno dei territori coinvolti per la sua durata. Per le notizie che indicano soltanto il paese, come le elezioni, si usano i territori che controlla. Il contorno si spegne quando si chiude la notizia.
- Build e collaudo Chrome passati. Su telefono emulato verificati swipe, X, lista vuota, ricaricamento, nuovo avviso e notizie per uno o più paesi. In inglese verificati ingresso, tastiera e saluto al rientro.

## Pannello laterale e colori delle tratte – 24 novembre 2026

- La linguetta Notifiche sul bordo sinistro del globo apre il pannello e mostra il numero di schede ancora visibili. Le notizie mostrate in diretta si aggiungono alle notifiche della sessione. Apri notizie dà accesso all’archivio e al TG.
- Swipe a sinistra e X rimuovono ogni scheda, con memoria locale per profilo. Il pannello si chiude dopo l’ultima rimozione. La linguetta resta disponibile per l’archivio e per i prossimi avvisi.
- Le tratte navali sul globo hanno una linea azzurra continua. Le tratte aeree hanno una linea rosa tratteggiata. I campioni sono in Livelli mappa. Dimensioni e scie dei mezzi seguono i parametri esistenti. Interruzioni e deviazioni mantengono i rispettivi colori di stato.

## Rivelazione della battaglia, capitali e isole – 24 novembre 2026

- Nella diretta classica il globo mostra il territorio attaccante per cinque secondi. Poi si scopre il difensore, il globo inquadra il fronte e iniziano animazione e dadi. Il ritmo resta una battaglia al minuto.
- La battaglia corrente e quella in animazione sono escluse dagli aggiornamenti anticipati della proprietà. Bandiera e confini cambiano al verdetto. I risultati precedenti si caricano anche per chi entra dopo. In caso di parità il fronte resta fermo e l’esito compare nella cronaca della diretta.
- L’animazione parte dalle due parti del confine o dalle coste più vicine disponibili. Se la capitale cade e restano territori, la potenza conserva il proprio nome e la nuova sede compare nella scheda e nella cronaca. I campi dei salvataggi esistenti restano leggibili.
- Le isole piccole hanno bandierine cliccabili a zoom basso. Se più bandierine sono troppo vicine, ne compare una finché lo zoom non dà spazio alle altre. Le bandierine seguono la posizione dell’isola e sfumano prima del bordo del globo.

## Punteggio, panoramica e legenda – 24 novembre 2026

- Le nuove battaglie della diretta classica sommano i tre dadi di ciascuno e moltiplicano il totale per la forza effettiva del paese nel suo ruolo. Si usano risorse, tecnologia, prontezza e le altre modifiche già applicate dal motore. Ogni calcolo è riportato per intero. A parità il confine resta fermo. Le righe salvate con la differenza a coppie si leggono con la formula precedente.
- Un clic sul territorio o sulla sua bandiera conserva lo zoom e centra la selezione nella parte di globo visibile accanto alla scheda. Un contorno evidenzia il territorio. Mostra tutti i territori inquadra l’intero dominio dalla Panoramica.
- Nei Livelli mappa sono presenti sei campioni. Le tratte terrestri sono verdi, i voli presidenziali dorati, le orbite dei satelliti azzurro ghiaccio e le rotte militari lilla a puntini. Le tratte bloccate usano il rosso già previsto.

## Animazioni del fronte e della conquista – 24 novembre 2026

- Blindati, gruppi di fanteria e carri entrano in tempi sfalsati. Le unità terrestri lasciano spazio l’una all’altra anche quando la prospettiva stringe il fronte. Su fronti vicini il globo inquadra più da vicino. Un solo passaggio aereo per scontro, missili alternati e impatti brevi con onda e fumo.
- Al verdetto il territorio acquisito si illumina. Il colore avanza dall’origine del vincitore. La controffensiva percorre il confine al contrario e usa l’azzurro del difensore. La bandiera del vincitore rimane evidenziata per alcuni secondi. La didascalia nomina chi conquista e il territorio. Il pareggio non attiva la transizione.
- Con movimento ridotto il globo mostra subito il territorio evidenziato e la bandiera. Le modifiche riguardano la resa visiva e la dicitura del verdetto.

## Presenza, Panoramica e interfaccia mobile – 24 novembre 2026

- Quando la scheda va in secondo piano o perde la connessione, la diretta del browser si sospende e salva il punto di uscita nella sessione della scheda. Al rientro recupera il mondo aggiornato e riusa Mentre eri via per battaglie concluse e notizie nuove, comprese quelle dello stesso turno. Il mondo continua e il profilo resta disponibile.
- La Panoramica evidenzia e inquadra tutto il dominio quando si tocca un territorio di una potenza con più territori. L’inquadratura usa i perimetri nello spazio a disposizione sopra o accanto alla scheda. La lista permette di centrare qualunque territorio, inclusi quelli sul lato opposto del globo. Le potenze con un solo territorio mantengono lo zoom.
- Su telefono, Notifiche a sinistra e Mappa a destra condividono lo spazio sotto il banner della stagione. Zoom, vista, risorse e livelli sono nel pannello Mappa. Su desktop resta la barra dei comandi.
- La cache delle trincee segue i cambi di proprietà e dei contendenti. Ogni tratto disegnato verifica che i territori appartengano ancora a potenze diverse.
