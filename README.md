# Book Knowledge Manager

Progetto Next.js multi-app: ogni cartella `Rxx` dentro `src/app/` è
un'applicazione indipendente, raggiungibile dalla home e da una barra di
navigazione sempre visibile. Al momento contiene **R01 — Book Knowledge
Manager**: un'interfaccia per esplorare la biblioteca digitale generata da
`classify_desktop_ebooks.py`.

## Avvio rapido

```bash
npm install
npm run dev
```

Apri [http://localhost:3000](http://localhost:3000) — vedrai la home con
l'elenco delle app disponibili (per ora solo R01) e, in alto, la barra di
navigazione presente su ogni pagina.

Il progetto include già un `ebooks_classificati.json` di esempio (8 libri,
incluso un caso "Da verificare" e un duplicato) così puoi vedere subito
l'app funzionante, senza dover generare dati reali.

## Struttura

```
book-knowledge-manager/
├── package.json
├── next.config.mjs
└── src/
    └── app/
        ├── layout.js                     # include la barra di navigazione
        ├── page.js                       # home: indice delle app Rxx
        ├── apps-registry.js              # elenco delle app (aggiungine qui)
        ├── components/
        │   └── AppNav.js                 # barra di navigazione tra le Rxx
        ├── lib/
        │   └── books.js                  # helper condivisi (normalizzazione dati)
        ├── data/
        │   └── ebooks_classificati.json  # dati condivisi (demo o reali)
        ├── api/
        │   └── ebooks/route.js           # GET/POST per leggere/scrivere il JSON su disco
        ├── R01/
        │   ├── page.js                    # route Next.js
        │   ├── BookKnowledgeManagerPage.js # componente principale (ricerca/filtri/schede)
        │   └── classify_desktop_ebooks.py  # script generatore dati
        ├── R02/
        │   └── page.js                    # libri raggruppati per macro-categoria/categoria
        ├── R03/
        │   └── page.js                    # editor diretto del JSON (aggiungi/modifica/elimina)
        ├── R04/
        │   ├── page.js                    # report file corrotti/mancanti, incrociato con la libreria
        │   └── check_corrupted_ebooks.py  # script di controllo integrità
        ├── R05/
        │   ├── page.js                    # galleria copertine
        │   └── estrai_copertine.py        # script di estrazione copertine EPUB
        └── R06/
            └── sync_kobo_vacanze.py       # script di sync per un e-reader (nessuna pagina)
```

`public/covers/` (a fianco di `src/`) contiene le copertine estratte, servite
da Next.js come file statici.

### Aggiungere una nuova app Rxx

1. crea `src/app/R04/` con un `page.js` e il componente che vuoi (segui lo
   schema di `R01/`, `R02/` o `R03/`);
2. aggiungi una voce in `src/app/apps-registry.js`:
   ```js
   { id: "R04", path: "/R04", title: "...", description: "...", icon: "🧩" }
   ```
3. compare automaticamente nella home e nella barra di navigazione, senza
   toccare altro codice.

## Rigenerare i dati con la tua libreria reale

Lo script scansiona `~/Desktop` (o una sottocartella a tua scelta) cercando
ebook (`.pdf`, `.epub`, `.mobi`, `.azw`, `.azw3`, `.djvu`, `.cbz`, `.cbr`,
`.zip`, `.rar`), li classifica per macro-categoria/categoria, e scrive il
JSON già nel formato che il componente si aspetta.

```bash
# tutte le cartelle "LIBRI*" su ~/Desktop (comportamento di default)
npm run classify-books

# solo una sottocartella specifica, relativa a ~/Desktop
npm run classify-books -- "LIBRI INFORMATICA"

# percorso assoluto, anche fuori da ~/Desktop
npm run classify-books -- "D:\Libreria\NuoviArrivi"
```

Lo script scrive:
- `output/ebooks_classificati.csv`, `output/ebooks_classificati.json`,
  `output/ebooks_da_verificare.csv`, `output/riepilogo_ebooks.txt` — due
  livelli sopra lo script (cartella `output/` a fianco di `package.json`);
- **una copia diretta di `ebooks_classificati.json` dentro
  `src/app/data/`** — sovrascrivendo i dati di esempio — pronta per essere
  letta da R01, R02 e R03 senza copie manuali.

Richiede solo Python 3.10+ (nessuna dipendenza esterna, solo libreria
standard).

### Aggiornamento incrementale (senza rifare la scansione completa)

Quando indichi una sottocartella, l'aggiornamento è **incrementale**: solo
i libri fisicamente dentro quella cartella vengono rianalizzati, il resto
della libreria già in `ebooks_classificati.json` resta invariato — comodo
se hai già migliaia di libri indicizzati e ne aggiungi solo una manciata in
una cartella.

- I libri già noti (stesso percorso file) **mantengono lo stesso ID**, così
  i preferiti salvati nel browser (basati sull'ID) non si rompono.
- I libri nuovi in quella cartella ricevono un ID nuovo, in coda a quelli
  già esistenti.
- Se rimuovi un file dalla cartella, sparisce anche dal JSON al prossimo
  aggiornamento incrementale di quella cartella.
- Il rilevamento duplicati (`possibile_duplicato`) è sempre ricalcolato su
  tutta la libreria unita, non solo sulla cartella appena scansionata.

Lanciando invece lo script **senza argomenti**, la scansione riparte da
zero su tutte le cartelle "LIBRI*" di `~/Desktop` (non incrementale: gli ID
vengono riassegnati da capo in base al nuovo ordinamento).

## Funzionalità della pagina R01

- ricerca full-text con operatori: `id:`, `author:`, `title:`, `format:`,
  `lang:`, `year:`, `macro:`, `editore:`, `serie:`;
- filtri combinabili per macro, categoria, formato, lingua, cartella, stato,
  editore, serie;
- ordinamento per ID, titolo, autore, anno, dimensione, macro, formato,
  editore, serie;
- vista tabella e vista schede;
- pannello di dettaglio con dati normalizzati e dati originali, banner
  evidenziato con la cartella del Desktop, pulsanti "copia percorso" e
  link `file://` best-effort per aprire il file;
- preferiti salvati in `localStorage`;
- esportazione CSV/JSON dei risultati filtrati;
- statistiche cliccabili (formati, lingue, macro-categorie, editori...).

## R02 — Libri per categoria

Vista ad albero: macro-categoria → categoria → elenco libri (titolo,
autore, anno), con conteggi a ogni livello, sezioni comprimibili/espandibili
e un campo di ricerca che filtra per titolo/autore mantenendo visibili solo
i gruppi con risultati.

## R03 — Editor JSON

Tabella con celle modificabili direttamente (titolo, autore, anno,
categorie, macro, editore, stato, preferito, note), più:
- **+ Aggiungi libro** — crea una riga vuota con un nuovo ID progressivo;
- **🗑 Elimina** per riga, con conferma;
- **⬇ Esporta JSON** — scarica il JSON modificato dal browser (funziona
  sempre, ovunque sia ospitata l'app);
- **💾 Salva su disco** — scrive direttamente
  `src/app/data/ebooks_classificati.json` tramite una API route
  (`src/app/api/ebooks/route.js`). Funziona solo quando l'app gira in
  locale su un server Node.js con accesso al filesystem
  (`npm run dev` / `npm start`) — **non** su hosting serverless o export
  statico, dove il filesystem non è scrivibile in modo permanente. In quel
  caso usa "Esporta JSON" e sostituisci il file a mano;
- **↻ Ricarica da disco** — rilegge il file (utile dopo aver lanciato
  `npm run classify-books` in un altro terminale).
- **🗑️ Svuota tutto** — elimina tutti i libri, con doppia conferma (devi
  scrivere "CANCELLA") e backup automatico scaricato prima di procedere.

## R04 — Controllo integrità

Trova file corrotti, sospetti o mancanti nella libreria (e non solo).

```bash
# tutte le cartelle "LIBRI*" su ~/Desktop (stessa selezione del classificatore)
npm run check-integrity

# solo una sottocartella specifica (es. una cartella di sync con un e-reader)
npm run check-integrity -- "KOBO_VACANZE"
```

Controlla PDF (header/EOF/xref), EPUB/CBZ/ZIP (integrità archivio + struttura
minima EPUB), RAR/CBR (firma), DJVU (header) e opzionalmente file audio/video
tramite `ffprobe` se installato. Scrive una copia completa del report in
`src/app/data/controllo_integrita.json`.

**Il collegamento con la libreria è automatico**: entrambi gli script
scrivono lo stesso campo `percorso` (percorso assoluto del file), quindi
R04 incrocia ogni risultato del controllo con il libro corrispondente in
`ebooks_classificati.json` — se lo trova mostra titolo/autore/ID, altrimenti
lo segnala come "non in libreria" (utile per controllare cartelle esterne
come una sincronizzazione con un e-reader, non necessariamente nella
libreria principale).

La pagina mostra conteggi per stato (OK, Sospetto, Corrotto, Non trovato,
Errore di lettura, Non verificato), un filtro "solo problemi" e una ricerca
per nome file/titolo/autore.

### Possibili duplicati

Sotto il controllo integrità, R04 mostra anche tutti i libri con
`possibile_duplicato: "SI"` in `ebooks_classificati.json` (rilevati da
`classify_desktop_ebooks.py` per cognome autore + titolo/dimensione simili),
ordinati per autore così le coppie si trovano vicine. Se anche
`extract-covers` è stato lanciato, incrocia ulteriormente con l'hash MD5
delle copertine (`src/app/data/copertine.json`): quando due libri hanno
**esattamente la stessa immagine di copertina**, li segnala con
un'etichetta "Stessa copertina" e mostra con quale altro libro la
condividono — il segnale più affidabile in assoluto (stesso file fisico,
non solo titolo/autore simili).

## R05 — Copertine

Estrae le copertine incorporate negli **EPUB** elencati in
`ebooks_classificati.json` (solo EPUB, per ora — i PDF richiederebbero il
rendering della prima pagina tramite una libreria esterna, non ancora
supportato per restare senza dipendenze).

```bash
npm run extract-covers              # tutti i libri della libreria
npm run extract-covers -- --limite 20   # solo i primi 20 (prova rapida)
npm run extract-covers -- --forza       # rielabora anche chi ha già una copertina
```

A differenza degli altri script, **non scansiona il Desktop**: parte
direttamente dall'elenco libri già in `ebooks_classificati.json` e usa il
campo `percorso` di ciascuno per aprire il file. Riconosce la copertina in
tre modi, in ordine: proprietà `cover-image` del manifest (EPUB3), tag
`<meta name="cover">` (EPUB2), e come ultima risorsa la prima immagine
elencata nel manifest. Nessuna dipendenza esterna: solo `zipfile` e
`xml.etree` della libreria standard.

Le immagini vengono salvate in `public/covers/` (l'unica cartella che
Next.js serve come file statici), nominate con l'ID del libro (es.
`B000042.jpg`). Il riepilogo completo (incluse le copertine non trovate,
con il motivo, e l'hash MD5 di ciascuna copertina estratta) viene scritto
in `src/app/data/copertine.json`, abbinato per ID libro — più semplice e
diretto rispetto al confronto per percorso usato da R04.

### Rilevamento duplicati tramite hash della copertina

Dopo aver estratto le copertine, lo script confronta gli hash MD5: se due
libri hanno **esattamente la stessa immagine di copertina** (stesso file,
scaricato due volte da fonti diverse con nomi/metadati diversi), li marca
entrambi `possibile_duplicato: "SI"` direttamente in
`ebooks_classificati.json` — anche quando titolo e autore sono scritti in
modo troppo diverso perché il confronto testuale di
`classify_desktop_ebooks.py` li intercetti.

Per evitare falsi positivi di massa, se lo stesso hash compare su **più di
4 libri** il gruppo viene ignorato (segnalato in console, non marcato):
è più probabile un'immagine placeholder generica riusata da un
convertitore che una vera catena di duplicati.

**Un hash identico da solo non basta**: capita che libri completamente
diversi condividano una copertina placeholder generica anche in gruppi
piccoli (es. due libri di enigmistica di autori diversi, entrambi senza
copertina reale, a cui il convertitore ha assegnato la stessa immagine di
default). Per questo, prima di marcare un gruppo, lo script verifica anche
che **ogni coppia di titoli nel gruppo condivida almeno una parola
significativa** (ignorando parole comuni come "e", "di", "un"...). Stesso
controllo applicato lato client in R04 e R05 (funzione condivisa in
`src/app/lib/books.js`), così l'evidenziazione nell'interfaccia resta
coerente con quello che lo script scrive nel JSON.

Questo controllo si aggiunge a quello per cognome autore + titolo/dimensione
già presente in `classify_desktop_ebooks.py`, non lo sostituisce — quindi
conviene lanciare prima `npm run classify-books` e poi
`npm run extract-covers`, così entrambi i controlli sono aggiornati.

### Ordinamento della galleria

Un menu "Ordina per" permette di scegliere tra Titolo (A-Z, default),
Autore (A-Z), Macro-categoria, oppure l'ordine originale del JSON (quello
scritto da `classify_desktop_ebooks.py`: macro-categoria → categoria →
autore → titolo).

### Copertine duplicate evidenziate

Le card con `possibile_duplicato: "SI"` (o con hash della copertina
identico a un altro libro) hanno un bordo ambra, un badge "⚠️ Duplicato" e,
al passaggio del mouse, l'indicazione "Possibile duplicato" nell'overlay.
Cliccando la card, la modale mostra anche con quale altro libro condivide
esattamente la stessa immagine, quando l'hash coincide.

## R06 — Sync KOBO_VACANZE

Script di utilità (nessuna pagina web associata) per sincronizzare una
cartella curata per un e-reader, es. `Desktop/KOBO_VACANZE`, con la
libreria classificata.

```bash
npm run sync-kobo              # incrementale: aggiunge solo i file nuovi
npm run sync-kobo -- --rebuild # svuota e ricrea LIBRI_IT/LIBRI_EN/LIBRI Smullyan
```

Regola di selezione: solo EPUB; la cartella sorgente `LIBRI Smullyan` va
nell'omonima sottocartella dedicata; le cartelle escluse (configurabili in
testa allo script) vengono ignorate; tutto il resto si divide per lingua
(Italiano → `LIBRI_IT`, altro → `LIBRI_EN`).

Una sottocartella `EX` (es. un vecchio salvataggio non presente nel JSON)
non viene **mai** toccata né sovrascritta: serve solo come riferimento per
evitare di reintrodurre libri già coperti lì, confrontando le parole
significative del titolo. `--rebuild` risolve anche eventuali duplicati
"orfani" rimasti da versioni precedenti della libreria (svuota e ripopola
da zero in base allo stato attuale, già ripulito).

## Build di produzione

```bash
npm run build
npm start
```
