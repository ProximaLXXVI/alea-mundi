# Alea Mundi

Gioco locale: mappa del mondo, un impero a caso attacca un confinante, si lanciano i dadi, chi vince prende il territorio.
Funziona offline: basta aprire `index.html` con Chrome o Edge (doppio clic).

## Come si gioca (da spettatore)
- All'apertura: **Continua partita** / **Nuova partita classica** / **Nuova partita Storia** / **Impostazioni**.
- **Modalità Storia**: non attacca un impero a caso, ma la coppia di nemici con il motivo più forte. Nazionalisti, militari, comunisti e islamisti sono i più aggressivi; le democrazie attaccano poco, quasi mai altre democrazie, e combattono le dittature. Chi è già in guerra continua; i dittatori instabili cercano una guerra; chi ha disordini in casa si ferma; le prede deboli attirano. Politica, diplomazia, golpe, rivolte e guerre civili sono sempre accesi; le sconfitte affondano la stabilità; più crisi di governo, golpe e rivoluzioni.
- In tutte e due le modalità: ogni impero punta alle **terre perdute** della sua patria (×4) e alle **rivendicazioni storiche** del regime al potere (×2,5, es. Italia nazionalista → terre dell'Impero Romano). Una nazione nata in partita che riconquista la madrepatria scomparsa la fa **rinascere** (nome e bandiera originali se democrazia o monarchia).
- Il round parte da solo: **3 scontri automatici** (numero modificabile). In ogni scontro un impero a caso attacca un territorio confinante (per terra o via mare).
- Dadi a coppie (come l'originale): il più alto contro il più alto, ecc. Ogni coppia vinta = 1 punto.
  Punti × moltiplicatore dell'impero (in base alla popolazione: ×1,0 … ×1,5). Vince chi ha più punti.
- Fine round: **Top 5 popolazione** e **Top 5 vittorie**, cronaca del round ed eventi; poi **Prossimo round** o **Salva ed esci**.
- Velocità ½× … 8× (tasti `1`–`5`); `Spazio` avvia il round o accelera lo scontro in corso.
- Opzione "Round successivo automatico": il riepilogo riparte da solo dopo 5 secondi.
- **Simula 10** / Menu → Simula 50 round: avanti veloce senza animazioni.

## Personalizzazione
- Clic su un paese → pannello: rinomina, carica una bandiera (PNG/JPG/SVG), crea una bandiera col generatore, ripristina.
- Bonus forza per impero, "Fai attaccare" (scegli tu il prossimo scontro), "Rendi indipendente", **☆ Segui** (lo vedi sempre in alto a destra).
- Menu → tutte le regole: numero dadi e facce, calcolo a coppie o somma, pareggi, soglie del moltiplicatore (su popolazione, superficie o numero territori),
  bonus difesa, conquista del solo paese o dell'intero impero, collegamenti via mare e distanza, proiezione, grafica e suoni.

## Mondo
265 territori: stati, dipendenze, stati de facto (Kosovo, Taiwan, Somaliland, Cipro del Nord…),
stati non riconosciuti (Transnistria, Abcasia, Ossezia del Sud, Artsakh, Doneck, Lugansk)
e regioni indipendentiste (Scozia, Catalogna, Padania, Sardegna, Texas, California, Tibet, Kurdistan, Québec, Biafra…).
Le categorie escluse partono dentro il paese madre e possono staccarsi con gli eventi.

## Eventi casuali (fine round)
Secessioni, rivolte, guerre civili, unioni, colpi di stato (nuovo nome e bandiera), fortuna/sventura (×1,25 / ×0,8 per 3 round).
Nomi e bandiere delle nazioni nuove sono generati (schemi vessillologici realistici).
Le nazioni nuove possono nascere solo "spendendo" un credito che si guadagna con le eliminazioni in battaglia: la partita arriva sempre a un vincitore.

## Politica e diplomazia (lore)
- **Chi governa**: ogni impero ha una forma di governo (repubblica, monarchia, partito unico, giunta…) e un'ideologia al potere (liberali, conservatori, socialdemocratici, nazionalisti, comunisti, islamisti, militari, monarchici). Scheda del paese → Politica.
- **Elezioni** ogni 18–27 round nelle democrazie: le vittorie premiano chi governa, le sconfitte gli estremi. Crisi di governo, svolte autoritarie, rivoluzioni comuniste o islamiche, giunte che cedono il potere.
- **Stabilità**: scende con imperi grandi, guerre e sventure; sotto il 30% arrivano colpi di stato e guerre civili (i ribelli hanno l'ideologia opposta).
- **Nomi secondo chi governa** (`js/lore.js`): Italia nazionalista con terre romane → Nuovo Impero Romano; Russia comunista → Unione Sovietica; Serbia nazionalista → Grande Serbia… I moderati non cambiano il nome proclamato, un cambio di regime sì.
- **Diplomazia**: ogni attacco apre una guerra; gli alleati del difensore entrano in guerra; armistizi e trattati di pace bloccano gli attacchi per qualche round; alleanze tra vicini con governi compatibili contro un nemico comune. Passando col mouse su un impero: alleati in azzurro, nemici in rosso.
- **Bandiera fluida**: conquistando un territorio la bandiera si allarga sulla nuova forma (senza mai deformarsi).
- **Alleati nei dadi**: ogni alleato che confina col territorio attaccato dà +10% al difensore (massimo 2).
- **Unioni di alleati**: almeno 3 alleati da 20 round, con governi compatibili, possono fondersi in un unico stato (Unione Europea, Unione Africana, Unione Araba…).
- **Guerra finale**: con 10 imperi rimasti alleanze e trattati si sciolgono.
- **Viste della mappa** (tasto V): Bandiere, Ideologie (chi governa), Alleanze (linee di alleanze e guerre).
- **Storia della partita** (tasto S o Menu → Storia): grafico dei 6 imperi più grandi e momenti chiave.

## Salvataggi
La partita si salva da sola nel browser dopo ogni scontro. Menu → Esporta / Importa per un file `.json`.

## Rigenerare i dati (solo se cambi confini o regioni)
```
cd build
npm install
node build.js        # rigenera js/data.js e js/flags.js (scarica bandiere mancanti)
```
Attenzione: `build.js` riscrive `js/flags.js` senza le bandiere storiche (h-, u-, b-): dopo averlo lanciato rifondi le bandiere nuove con la copia precedente, come fatto il 12/11/2026.
Regioni d'oltremare ed exclave (Guyana francese, Canarie, Kaliningrad…) sono in `build/regioni.js` con `cat: "dep"`.

Bandiere degli stati nati in partita (generatore):
```
node flagcolors-build.js   # colori veri delle bandiere → js/flagcolors.js
node emblemi-build.js && node emblemi-scegli.js   # stemmi estratti dalle bandiere vere → js/emblems.js
node armoria-bundle.js && node armoria-bbox.js    # Armoria (serve build/armoria-api: git clone https://github.com/Azgaar/armoria-api)
node anteprima-db.js 16    # bandiere degli stati nati in una partita simulata → build/shots/bandiere-db.png
```
Regioni e stati non riconosciuti: `build/regioni.js` (una riga per regione).
Prove: `node build/test-live.js` (mondo live: stagioni intere, reazione del mondo), `node build/test-episodio.js 60` (gli episodi si ricostruiscono dalle differenze, anche a fine stagione), `node build/test-api-locale.mjs` (funzioni degli spettatori con un D1 finto su SQLite), `node build/sim.js 3 1` (partite simulate).

## Struttura
- `index.html` — interfaccia e stile
- `js/game.js` regole e stato · `js/map.js` mappa (canvas con doppia cache) · `js/ui.js` interfaccia e flusso
- `js/flagcomp.js` bandiere composte (stemmi con Armoria) · `js/flaglib.js` raccolta delle bandiere caricate · `js/armoria*.js`, `js/emblems.js`, `js/flagcolors.js` dati generati
- `js/politica.js` governi e unioni storiche · `js/lore.js` ideologie e rivendicazioni storiche · `js/flaggen.js` generatore bandiere · `js/names.js` nomi generati · `js/data.js`, `js/flags.js` dati generati
- `vendor/` d3 7.9.0, topojson-client 3.1.0

## Crediti
Confini: Natural Earth (pubblico dominio). Bandiere: flag-icons (MIT) e Wikimedia Commons. Stemmi: [Armoria](https://github.com/Azgaar/armoria-api) di Azgaar (codice MIT; figure CC0 e, le complesse, WappenWiki CC BY-NC-SA 3.0: solo uso non commerciale). Ispirato al gioco "dice" di geoclash.site (meccanica, non grafica né codice).

## Versione pubblica (in costruzione)
- `node server/episodio.js [--dati cartella] [--round 5]`: gioca un episodio di Storia e lo registra in `server/dati/` (stato, episodi, prossimo orario, albo d'oro).
- `node build/test-episodio.js 45`: gioca 45 episodi e verifica che la registrazione ricostruisca esattamente la partita.
- `node build/flags-slim.js` → `build/out-flags/` (bandiere leggere per il web), controllo con `build/flags-compare.js`.

## Esperienza e livelli (25/11/2026)
- Regole in `web/js/livelli.js` (stesso file per sito e server): XP per azione, tetto di 400 XP al giorno, 10 livelli (0 · 100 · 250 · 500 · 900 · 1500 · 2300 · 3300 · 4600 · 6200) e sblocchi (carte del Risiko, bandiera al 7, cornice in classifica al 9).
- Registro in `server/esperienza.js`: tabella `xp_eventi` scritta da trigger SQL (puntate, sostegni, pronostici, turni e fine partita del Risiko), recupero una tantum dello storico (chi ha già giocato al Risiko parte almeno dal livello 5).
- Carte nuove nel motore: Ponte aereo (6), Blocco navale (8), Insurrezione (10). Nelle stanze ognuno ha le carte del suo livello; il creatore di una stanza Multiplayer può dare tutte le carte a tutti.
- Prova: `node build/test-livelli.mjs`.
