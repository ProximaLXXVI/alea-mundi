# Archivio bandiere e anteprima stagionale

Il Live rimane interattivo. La previsione usa il motore del gioco senza azioni degli spettatori e raccoglie i nomi anche fra due stati consecutivi di un episodio. Il primo episodio attende la preparazione. Gli stati imprevisti entrano in coda quando si presentano.

## Archivio

- `dati/archivio-bandiere/indice.json` conserva nome, codice del governo, PNG, scheda e data di generazione. La chiave normalizza maiuscole, apostrofi e spazi. Un'identità mantiene lo stesso PNG nelle stagioni successive.
- `dati/archivio-bandiere/png/` contiene immagini 1536 × 1024. Il percorso dipende dall'immagine. Il sito distribuisce solo i PNG usati dall'episodio.
- `dati/bandiere-in-attesa.json` contiene i casi senza PNG. In partita ricevono l'insegna SVG. Gli errori restano in coda e ruotano a ogni tentativo.

## Processo di generazione

Il processo che esegue il generatore richiede Python con Pillow, Codex autenticato e accesso alle fonti del progetto. In quell'ambiente, configurare `ALEA_BANDIERE_WORKER` con il percorso di Python e `ALEA_BANDIERE_FONTI` con la cartella `chatgpt-bandiere`. `ALEA_CODEX` è facoltativa quando il comando `codex` è già noto. Il runner Linux di pubblicazione non condivide l'accesso ChatGPT del PC.

- Preparazione isolata. `node server/prepara-bandiere.js --dati dati/prova --stagione 1 --seed 3812027`.
- Recupero da un ambiente già autenticato. `node server/prepara-bandiere.js --dati dati/prova --riprova`.
- Generazione di un manifesto specifico. `python build/bandiere-ai.py --manifest richieste.json --archivio dati/prova/archivio-bandiere`. Ogni elemento di `stati` contiene `nome`, `governo` e `scheda`. Il comando consulta l'archivio prima di contattare Codex.

Prima della messa in produzione occorre rendere disponibile al runner il processo autenticato. Il percorso di riserva funziona anche quando il processo non è attivo. Il ramo dei dati deve conservare l'archivio completo fra una pubblicazione e l'altra.
