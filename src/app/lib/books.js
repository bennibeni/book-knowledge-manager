// Funzioni di normalizzazione condivise tra le pagine Rxx che leggono
// src/app/data/ebooks_classificati.json. R01 ha la propria copia interna
// (già testata) per non rischiare di destabilizzarla; questo modulo serve
// alle pagine più recenti (R02, R03...) per non duplicare la logica.

export function clean(value) {
  return String(value ?? "").trim();
}

export function norm(value) {
  return clean(value).toLowerCase();
}

export function splitList(value) {
  if (Array.isArray(value)) {
    return value.map(clean).filter(Boolean);
  }
  return clean(value)
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
}

export function displayList(value) {
  return splitList(value).join(", ");
}

export function toNumber(value) {
  const n = Number(String(value ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

export function normalizeBook(book, index) {
  const dimensione = toNumber(book.dimensione_mb);
  const categorieArray = splitList(book.categorie);
  const macroArray = splitList(book.macro_categoria);
  const stableId = clean(book.id) || `B${String(index + 1).padStart(6, "0")}`;

  return {
    id: stableId,
    cartella_principale: clean(book.cartella_principale) || "Senza cartella",
    sottocartella: clean(book.sottocartella) || "Senza sottocartella",
    macro_principale: clean(book.macro_principale) || "Non classificato",
    macroArray,
    titolo: clean(book.titolo) || "Titolo mancante",
    autore: clean(book.autore) || "Autore sconosciuto",
    anno: clean(book.anno),
    isbn: clean(book.isbn),
    formato: clean(book.formato) || "?",
    dimensione_mb: clean(book.dimensione_mb),
    dimensione,
    lingua: clean(book.lingua) || "Sconosciuta",
    categorie: displayList(book.categorie) || "Non classificato",
    categorieArray: categorieArray.length ? categorieArray : ["Non classificato"],
    editore: clean(book.editore),
    serie: clean(book.serie),
    preferito: clean(book.preferito || "0"),
    note: clean(book.note),
    stato: clean(book.stato) || "Non verificato",
    possibile_duplicato: clean(book.possibile_duplicato),
    percorso: clean(book.percorso),
  };
}

export function countBy(items, getter) {
  const map = new Map();
  for (const item of items) {
    const raw = getter(item);
    const values = Array.isArray(raw) ? raw : [raw];
    for (const value of values) {
      const key = clean(value) || "Non indicato";
      map.set(key, (map.get(key) || 0) + 1);
    }
  }
  return [...map.entries()]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
}

// Campi completi del JSON, nell'ordine usato dallo script Python.
// Usato da R03 per costruire/serializzare righe complete.
export const BOOK_FIELDS = [
  "id",
  "cartella_principale",
  "sottocartella",
  "macro_principale",
  "macro_categoria",
  "titolo",
  "autore",
  "anno",
  "isbn",
  "formato",
  "dimensione_mb",
  "lingua",
  "lingua_originale",
  "categorie",
  "editore",
  "serie",
  "data_importazione",
  "preferito",
  "note",
  "titolo_originale",
  "autore_originale",
  "anno_originale",
  "isbn_originale",
  "stato",
  "possibile_duplicato",
  "percorso",
];

export function emptyBookRow() {
  const row = {};
  for (const field of BOOK_FIELDS) {
    row[field] = field === "macro_categoria" || field === "categorie" ? [] : "";
  }
  row.stato = "Da verificare";
  row.preferito = "0";
  row.data_importazione = new Date().toISOString().slice(0, 10);
  return row;
}

export function nextBookId(rows) {
  const used = rows
    .map((r) => (r.id || "").match(/^B(\d+)$/))
    .filter(Boolean)
    .map((m) => Number(m[1]));
  const max = used.length ? Math.max(...used) : 0;
  return `B${String(max + 1).padStart(6, "0")}`;
}

const TITLE_STOPWORDS = new Set([
  "e",
  "o",
  "di",
  "il",
  "lo",
  "la",
  "i",
  "gli",
  "le",
  "un",
  "uno",
  "una",
  "a",
  "da",
  "in",
  "con",
  "su",
  "per",
  "tra",
  "fra",
  "the",
  "of",
  "and",
  "or",
  "to",
  "altri",
  "altre",
  "altro",
]);

// Parole significative del titolo (>=4 lettere, senza stopword). Stessa
// logica di normalized_title_words in estrai_copertine.py: serve a
// verificare che due libri con copertina identica siano davvero collegati,
// non solo vittime di un'immagine placeholder generica condivisa.
export function normalizedTitleWords(title) {
  const normalized = clean(title)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ");
  return new Set(
    normalized
      .split(" ")
      .filter((word) => word.length >= 4 && !TITLE_STOPWORDS.has(word)),
  );
}

// True se OGNI coppia di titoli nel gruppo condivide almeno una parola
// significativa. Uno hash di copertina identico non basta da solo.
export function hashGroupTitlesAreRelated(titles) {
  const wordSets = titles.map(normalizedTitleWords);
  for (let i = 0; i < wordSets.length; i++) {
    for (let j = i + 1; j < wordSets.length; j++) {
      const hasOverlap = [...wordSets[i]].some((w) => wordSets[j].has(w));
      if (!hasOverlap) return false;
    }
  }
  return true;
}

// Il progetto viene consegnato con dati di esempio (percorsi fittizi tipo
// "C:/Users/Ben/Desktop/...") per mostrare l'app già funzionante prima di
// generare dati reali. Questo helper li riconosce, così le pagine possono
// avvisare chiaramente l'utente che sta vedendo un esempio e non il
// risultato reale dei propri script.
const DEMO_PATH_PATTERN = /users[\\/]ben[\\/]desktop/i;

export function isDemoData(items, pathField = "percorso") {
  return items.some((item) => DEMO_PATH_PATTERN.test(item?.[pathField] || ""));
}

// Mirror di MACRO_CATEGORY_MAP in classify_desktop_ebooks.py: a quale
// macro-categoria appartiene ciascuna categoria. Serve a R02 per mostrare,
// sotto ogni macro, solo le categorie che le appartengono davvero — senza
// questa mappa, un libro con più categorie scorrelate (es. "Criminologia"
// e "Giochi" insieme) farebbe apparire "Giochi" anche sotto "Criminologia".
// Tienila allineata manualmente se aggiorni MACRO_CATEGORY_MAP in Python.
export const CATEGORY_TO_MACRO = {
  AI: "AI",
  "Biologia / Bioinformatica e Organismi Modello": "Biologia",
  "Biologia / Evoluzione e Origini": "Biologia",
  "Biologia / Genetica": "Biologia",
  Criminologia: "Criminologia",
  Fantascienza: "Narrativa",
  Filosofia: "Religione e Filosofia",
  "Fisica / Cosmologia e Termodinamica": "Fisica",
  "Fisica / Divulgazione Moderna": "Fisica",
  "Fisica / Generale": "Fisica",
  "Fisica / Materia e Luce": "Fisica",
  "Fisica / Quantum": "Fisica",
  Giochi: "Giochi",
  Guide: "Guide",
  "Informatica / Cloud e Backend": "Informatica",
  "Informatica / Database e Automazione": "Informatica",
  "Informatica / DevOps e Architetture": "Informatica",
  "Informatica / Evolutionary Computation": "Informatica",
  "Informatica / Programmazione": "Informatica",
  "Informatica / Sicurezza": "Informatica",
  "Informatica / Web Development": "Informatica",
  "Letteratura / Narrativa e Horror": "Narrativa",
  Lingue: "Lingue",
  "Matematica / Algebra": "Matematica",
  "Matematica / Combinatoria e Puzzle": "Matematica",
  "Matematica / Divulgazione e Infinito": "Matematica",
  "Matematica / Geometria e Topologia": "Matematica",
  "Matematica / Logica": "Matematica",
  "Matematica / Probabilita e Statistica": "Matematica",
  "Matematica / Reti e Grafi": "Matematica",
  "Matematica / Ricreativa": "Matematica",
  "Matematica / Teoria dei Numeri e Fondamenti": "Matematica",
  Memorie: "Memorie e Biografie",
  Mitologia: "Religione e Filosofia",
  Musica: "Musica",
  "Musica / Rock": "Musica",
  "Musica / Rock e Biografie": "Musica",
  "Musica / Strumenti": "Musica",
  Narrativa: "Narrativa",
  Neuroscienze: "Scienze",
  Religione: "Religione e Filosofia",
  Saggi: "Saggi",
  Salute: "Medicina e Salute",
  Scacchi: "Giochi",
  "Scienza / Divulgazione scientifica": "Scienze",
  "Scienza / Evoluzione Divulgativa": "Scienze",
  "Scienza / Grandi Domande": "Scienze",
  "Scienza / Saggi Italiani": "Scienze",
  "Scienze / Chimica": "Scienze",
  "Scienze / Curiosita del quotidiano": "Scienze",
  Societa: "Societa e Storia",
  Storia: "Societa e Storia",
  Umorismo: "Narrativa",
};

// Stessa regola di fallback di macro_categories() in Python: se la
// categoria non è nella mappa, la macro coincide con la categoria stessa.
export function categoryMacro(category) {
  return CATEGORY_TO_MACRO[category] || category;
}
