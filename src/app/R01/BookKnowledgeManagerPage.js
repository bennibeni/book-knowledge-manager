"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import DemoDataBanner from "../components/DemoDataBanner";
import ebooksRaw from "../data/ebooks_classificati.json";
import { isDemoData } from "../lib/books";

const PAGE_SIZE_OPTIONS = [25, 50, 100, 250];
const SORT_OPTIONS = [
  ["id", "ID"],
  ["titolo", "Titolo"],
  ["autore", "Autore"],
  ["anno", "Anno"],
  ["formato", "Formato"],
  ["lingua", "Lingua"],
  ["categorie", "Categorie"],
  ["editore", "Editore"],
  ["dimensione", "MB"],
  ["macro_principale", "Macro"],
  ["serie", "Serie"],
];

const TABLE_COLUMNS = [
  ["id", "ID / ★"],
  ["titolo", "Titolo"],
  ["autore", "Autore"],
  ["anno", "Anno"],
  ["formato", "Formato"],
  ["lingua", "Lingua"],
  ["categorie", "Categorie"],
  ["editore", "Editore"],
  ["dimensione", "MB"],
];

const FIELD_ALIASES = {
  author: "autore",
  autore: "autore",
  title: "titolo",
  titolo: "titolo",
  cat: "categorie",
  categoria: "categorie",
  categorie: "categorie",
  macro: "macro_categoria",
  main: "macro_principale",
  format: "formato",
  formato: "formato",
  lang: "lingua",
  lingua: "lingua",
  language: "lingua",
  year: "anno",
  anno: "anno",
  isbn: "isbn",
  id: "id",
  book: "id",
  editor: "editore",
  editore: "editore",
  publisher: "editore",
  serie: "serie",
  series: "serie",
  note: "note",
  folder: "cartella_principale",
  cartella: "cartella_principale",
};

function clean(value) {
  return String(value ?? "").trim();
}

function readStoredFavorites() {
  if (typeof window === "undefined") return [];
  try {
    const saved = JSON.parse(
      window.localStorage.getItem("bookKnowledgeFavorites") || "[]",
    );
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function norm(value) {
  return clean(value).toLowerCase();
}

function splitList(value) {
  if (Array.isArray(value)) {
    return value.map(clean).filter(Boolean);
  }
  return clean(value)
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
}

function displayList(value) {
  return splitList(value).join(", ");
}

function toNumber(value) {
  const n = Number(String(value ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

function normalizeBook(book, index) {
  const dimensione = toNumber(book.dimensione_mb);
  const categorieArray = splitList(book.categorie);
  const macroArray = splitList(book.macro_categoria);
  const stableId = clean(book.id) || `B${String(index + 1).padStart(6, "0")}`;
  const numericIndex = Number(stableId.replace(/^B/i, ""));

  return {
    id: stableId,
    index:
      Number.isFinite(numericIndex) && numericIndex > 0
        ? numericIndex
        : index + 1,
    cartella_principale: clean(book.cartella_principale) || "Senza cartella",
    sottocartella: clean(book.sottocartella) || "Senza sottocartella",
    macro_principale: clean(book.macro_principale) || "Non classificato",
    macro_categoria: displayList(book.macro_categoria) || "Non classificato",
    macroArray,
    titolo: clean(book.titolo) || "Titolo mancante",
    autore: clean(book.autore) || "Autore sconosciuto",
    anno: clean(book.anno),
    isbn: clean(book.isbn),
    formato: clean(book.formato) || "?",
    dimensione_mb: clean(book.dimensione_mb),
    dimensione,
    lingua: clean(book.lingua) || "Sconosciuta",
    lingua_originale: clean(book.lingua_originale || book.lingua),
    categorie: displayList(book.categorie) || "Non classificato",
    categorieArray,
    editore: clean(book.editore),
    serie: clean(book.serie),
    data_importazione: clean(book.data_importazione),
    preferito: clean(book.preferito || "0"),
    note: clean(book.note),
    titolo_originale: clean(book.titolo_originale || book.titolo),
    autore_originale: clean(book.autore_originale || book.autore),
    anno_originale: clean(book.anno_originale || book.anno),
    isbn_originale: clean(book.isbn_originale || book.isbn),
    stato: clean(book.stato) || "Non verificato",
    possibile_duplicato: clean(book.possibile_duplicato),
    percorso: clean(book.percorso),
    searchText: norm(
      [
        stableId,
        book.titolo,
        book.autore,
        book.titolo_originale,
        book.autore_originale,
        book.anno,
        book.isbn,
        book.formato,
        book.lingua,
        book.lingua_originale,
        displayList(book.categorie),
        displayList(book.macro_categoria),
        book.macro_principale,
        book.editore,
        book.serie,
        book.note,
        book.cartella_principale,
        book.sottocartella,
        book.percorso,
      ].join(" "),
    ),
  };
}
function countBy(items, getter) {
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

function uniqueValues(items, getter) {
  return ["", ...countBy(items, getter).map((x) => x.name)];
}

function categoryOptionLabel(category, groupName) {
  const prefix = `${groupName} / `;
  return category.startsWith(prefix) ? category.slice(prefix.length) : category;
}

function buildCategoryGroups(books) {
  const macroTotals = new Map();
  const categoryMap = new Map();

  for (const book of books) {
    const macros = book.macroArray.length
      ? book.macroArray
      : [book.macro_principale || "Non classificato"];
    const categories = book.categorieArray.length
      ? book.categorieArray
      : ["Non classificato"];

    for (const macroName of new Set(macros.map(clean).filter(Boolean))) {
      macroTotals.set(macroName, (macroTotals.get(macroName) || 0) + 1);
    }

    for (const categoryName of new Set(categories.map(clean).filter(Boolean))) {
      if (!categoryMap.has(categoryName)) {
        categoryMap.set(categoryName, {
          name: categoryName,
          count: 0,
          macroCounts: new Map(),
        });
      }

      const entry = categoryMap.get(categoryName);
      entry.count += 1;

      for (const macroName of new Set(macros.map(clean).filter(Boolean))) {
        entry.macroCounts.set(
          macroName,
          (entry.macroCounts.get(macroName) || 0) + 1,
        );
      }
    }
  }

  const groups = new Map();

  for (const entry of categoryMap.values()) {
    const bestMacro =
      [...entry.macroCounts.entries()].sort(
        ([macroA, countA], [macroB, countB]) =>
          countB - countA ||
          (macroTotals.get(macroB) || 0) - (macroTotals.get(macroA) || 0) ||
          macroA.localeCompare(macroB, "it", { sensitivity: "base" }),
      )[0]?.[0] || "Non classificato";

    if (!groups.has(bestMacro)) {
      groups.set(bestMacro, {
        name: bestMacro,
        count: macroTotals.get(bestMacro) || 0,
        categories: [],
      });
    }

    groups.get(bestMacro).categories.push({
      name: entry.name,
      count: entry.count,
      label: categoryOptionLabel(entry.name, bestMacro),
    });
  }

  return [...groups.values()]
    .map((group) => ({
      ...group,
      categories: group.categories.sort((a, b) =>
        a.label.localeCompare(b.label, "it", { sensitivity: "base" }),
      ),
    }))
    .sort(
      (a, b) =>
        b.count - a.count ||
        a.name.localeCompare(b.name, "it", { sensitivity: "base" }),
    );
}

function parseQuery(query) {
  const tokens = [];
  const fieldTokens = [];
  const re = /(\w+):("[^"]+"|\S+)/g;
  let rest = query;
  let match;

  while ((match = re.exec(query))) {
    const rawKey = match[1].toLowerCase();
    const key = FIELD_ALIASES[rawKey];
    const value = match[2].replace(/^"|"$/g, "");
    if (key && value) {
      fieldTokens.push({ key, value: norm(value) });
      rest = rest.replace(match[0], " ");
    }
  }

  for (const token of rest.split(/\s+/).map(norm).filter(Boolean)) {
    tokens.push(token);
  }

  return { tokens, fieldTokens };
}

function matchesQuery(book, parsed) {
  const allTokensMatch = parsed.tokens.every((token) =>
    book.searchText.includes(token),
  );
  if (!allTokensMatch) return false;

  return parsed.fieldTokens.every(({ key, value }) => {
    const field = norm(book[key]);
    return field.includes(value);
  });
}

function SmartBar({ data, max, rank, onClick }) {
  const percent = max ? Math.round((data.value / max) * 100) : 0;
  const value = data.value.toLocaleString("it-IT");

  return (
    <button
      className="barRow"
      type="button"
      onClick={onClick}
      title={`Filtra per ${data.name}`}
    >
      <span className="barLine">{`${rank}. ${data.name} — ${value}`}</span>
      <span className="barTrack" aria-hidden="true">
        <span className="barFill" style={{ width: `${percent}%` }} />
      </span>
    </button>
  );
}

function Kpi({ label, value, note }) {
  return (
    <div className="kpi">
      <div className="kpiLabel">{label}</div>
      <div className="kpiValue">{value}</div>
      {note ? <div className="kpiNote">{note}</div> : null}
    </div>
  );
}

function Tag({ children, muted = false }) {
  return <span className={muted ? "tag muted" : "tag"}>{children}</span>;
}

function SortableTh({ columnKey, label, sortKey, sortDir, onSort }) {
  const active = sortKey === columnKey;
  const arrow = active ? (sortDir === "asc" ? "↑" : "↓") : "↕";

  return (
    <th
      aria-sort={
        active ? (sortDir === "asc" ? "ascending" : "descending") : "none"
      }
    >
      <button
        className={active ? "sortHeader active" : "sortHeader"}
        type="button"
        onClick={() => onSort(columnKey)}
        title={`Ordina per ${label}`}
      >
        <span>{label}</span>
        <span className="sortArrow">{arrow}</span>
      </button>
    </th>
  );
}

function BookCard({ book, selected, favorite, onSelect, onToggleFavorite }) {
  return (
    <article className={selected ? "bookCard selected" : "bookCard"}>
      <div className="bookHeader">
        <button
          className="bookTitleButton"
          type="button"
          onClick={() => onSelect(book)}
        >
          <strong>{book.titolo}</strong>
        </button>
        <div className="bookIndexFavorite">
          <span className="bookIndex" title="ID libro">
            {book.id}
          </span>
          <button
            className={favorite ? "star active" : "star"}
            type="button"
            onClick={() => onToggleFavorite(book.id)}
            title="Preferito"
          >
            ★
          </button>
        </div>
      </div>
      <div className="authorLine">{book.autore}</div>
      <div className="metaLine">
        <Tag>{book.formato}</Tag>
        <Tag>{book.lingua}</Tag>
        {book.anno ? <Tag>{book.anno}</Tag> : <Tag muted>anno mancante</Tag>}
        <Tag>{book.dimensione.toFixed(2)} MB</Tag>
        {book.editore ? <Tag>{book.editore}</Tag> : null}
      </div>
      <div className="categoryLine">
        {book.categorieArray.slice(0, 4).map((cat) => (
          <Tag key={cat}>{cat}</Tag>
        ))}
      </div>
    </article>
  );
}

function toFileUrl(rawPath) {
  if (!rawPath) return null;
  const normalized = clean(rawPath).replace(/\\/g, "/");
  const withSlash = normalized.startsWith("/") ? normalized : `/${normalized}`;
  return `file://${encodeURI(withSlash)}`;
}

function folderOf(rawPath) {
  const normalized = clean(rawPath).replace(/\\/g, "/");
  const idx = normalized.lastIndexOf("/");
  return idx === -1 ? normalized : normalized.slice(0, idx);
}

function CopyPathButton({ path, label = "Copia percorso" }) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef(null);

  async function handleClick() {
    try {
      await navigator.clipboard.writeText(path);
      setCopied(true);
    } catch {
      setCopied(false);
    }
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setCopied(false), 1800);
  }

  return (
    <button type="button" className="pathActionButton" onClick={handleClick}>
      {copied ? "✓ Copiato" : `📋 ${label}`}
    </button>
  );
}

function OpenFileLink({ path, label = "Apri (file://)" }) {
  const href = toFileUrl(path);
  if (!href) return null;
  return (
    <a
      className="pathActionButton pathActionLink"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
    >
      🔗 {label}
    </a>
  );
}

function LocationBanner({ book }) {
  const segments = clean(book.sottocartella)
    .split(/[\\/]+/)
    .map(clean)
    .filter(Boolean);
  const path = segments.length ? segments : [book.cartella_principale];
  const folderPath = folderOf(book.percorso);

  return (
    <div className="locationBanner">
      <span className="locationIcon" aria-hidden="true">
        📂
      </span>
      <div className="locationBody">
        <span className="locationLabel">Cartella sul Desktop</span>
        <div className="locationPath">
          <span className="locationRoot">Desktop</span>
          {path.map((segment, index) => (
            <span className="locationSegment" key={`${segment}-${index}`}>
              <span className="locationSep" aria-hidden="true">
                ›
              </span>
              {segment}
            </span>
          ))}
        </div>
        {folderPath ? (
          <div className="locationActions">
            <CopyPathButton path={folderPath} label="Copia cartella" />
          </div>
        ) : null}
      </div>
    </div>
  );
}

function DetailPanel({ book, favorite, onClose, onToggleFavorite }) {
  if (!book) {
    return (
      <aside className="detailPanel emptyPanel">
        <h2>Nessun libro selezionato</h2>
        <p>
          Seleziona una riga o una scheda per vedere titolo, percorso, categorie
          e dati bibliografici.
        </p>
      </aside>
    );
  }

  return (
    <aside className="detailPanel">
      <div className="detailTop">
        <button className="closeButton" type="button" onClick={onClose}>
          ×
        </button>
        <button
          className={favorite ? "favoriteBig active" : "favoriteBig"}
          type="button"
          onClick={() => onToggleFavorite(book.id)}
        >
          ★ Preferito
        </button>
      </div>
      <h2>{book.titolo}</h2>
      <p className="detailAuthor">{book.autore}</p>
      <LocationBanner book={book} />
      <div className="detailGrid">
        <span>ID</span>
        <strong>{book.id}</strong>
        <span>Anno</span>
        <strong>{book.anno || "—"}</strong>
        <span>ISBN</span>
        <strong>{book.isbn || "—"}</strong>
        <span>Formato</span>
        <strong>{book.formato}</strong>
        <span>Lingua</span>
        <strong>{book.lingua}</strong>
        <span>Dimensione</span>
        <strong>{book.dimensione.toFixed(2)} MB</strong>
        <span>Editore</span>
        <strong>{book.editore || "—"}</strong>
        <span>Serie</span>
        <strong>{book.serie || "—"}</strong>
        <span>Importazione</span>
        <strong>{book.data_importazione || "—"}</strong>
        <span>Stato</span>
        <strong>{book.stato}</strong>
      </div>
      <h3>Categorie</h3>
      <div className="tagCloud">
        {book.categorieArray.map((cat) => (
          <Tag key={cat}>{cat}</Tag>
        ))}
      </div>
      <h3>Macro-categorie</h3>
      <div className="tagCloud">
        {book.macroArray.map((cat) => (
          <Tag key={cat}>{cat}</Tag>
        ))}
      </div>
      <h3>Dati originali</h3>
      <div className="detailGrid compactGrid">
        <span>Titolo</span>
        <strong>{book.titolo_originale || "—"}</strong>
        <span>Autore</span>
        <strong>{book.autore_originale || "—"}</strong>
        <span>Anno</span>
        <strong>{book.anno_originale || "—"}</strong>
        <span>ISBN</span>
        <strong>{book.isbn_originale || "—"}</strong>
      </div>
      {book.note ? (
        <>
          <h3>Note</h3>
          <p className="noteBox">{book.note}</p>
        </>
      ) : null}
      <h3>Percorso</h3>
      <code className="pathBox">{book.percorso}</code>
      <div className="pathActions">
        <CopyPathButton path={book.percorso} label="Copia percorso file" />
        <OpenFileLink path={book.percorso} label="Apri file (file://)" />
      </div>
      {book.possibile_duplicato ? (
        <p className="warningBox">
          Possibile duplicato: {book.possibile_duplicato}
        </p>
      ) : null}
    </aside>
  );
}

export default function BookKnowledgeManagerPage() {
  const books = useMemo(() => ebooksRaw.map(normalizeBook), []);
  const [query, setQuery] = useState("");
  const [macro, setMacro] = useState("");
  const [category, setCategory] = useState("");
  const [format, setFormat] = useState("");
  const [language, setLanguage] = useState("");
  const [folder, setFolder] = useState("");
  const [status, setStatus] = useState("");
  const [publisher, setPublisher] = useState("");
  const [series, setSeries] = useState("");
  const [sortKey, setSortKey] = useState("titolo");
  const [sortDir, setSortDir] = useState("asc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [view, setView] = useState("table");
  const [selectedBook, setSelectedBook] = useState(null);
  const [favorites, setFavorites] = useState(readStoredFavorites);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [searchFeedback, setSearchFeedback] = useState(null);
  const searchFeedbackTimerRef = useRef(null);
  const [showAnalytics, setShowAnalytics] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem("bookKnowledgeFavorites", JSON.stringify(favorites));
    } catch {}
  }, [favorites]);

  const stats = useMemo(() => {
    const totalMb = books.reduce((sum, b) => sum + b.dimensione, 0);
    const withYear = books
      .map((b) => Number(b.anno))
      .filter((n) => Number.isFinite(n) && n > 0);
    const latest = withYear.length ? Math.max(...withYear) : "—";
    const missingIsbn = books.filter((b) => !b.isbn).length;
    const possibleDup = books.filter((b) => b.possibile_duplicato).length;
    const verify = books.filter((b) => norm(b.stato) !== "classificato").length;

    return {
      total: books.length,
      totalMb,
      avgMb: books.length ? totalMb / books.length : 0,
      latest,
      missingIsbn,
      possibleDup,
      verify,
      formats: countBy(books, (b) => b.formato),
      macros: countBy(books, (b) =>
        b.macroArray.length ? b.macroArray : b.macro_principale,
      ),
      mainMacros: countBy(books, (b) => b.macro_principale),
      categories: countBy(books, (b) => b.categorieArray),
      languages: countBy(books, (b) => b.lingua),
      publishers: countBy(
        books.filter((b) => b.editore),
        (b) => b.editore,
      ),
      series: countBy(
        books.filter((b) => b.serie),
        (b) => b.serie,
      ),
      folders: countBy(books, (b) => b.cartella_principale),
      years: countBy(
        books.filter((b) => b.anno),
        (b) => b.anno,
      ).sort((a, b) => Number(b.name) - Number(a.name)),
    };
  }, [books]);

  const options = useMemo(
    () => ({
      macros: uniqueValues(books, (b) => b.macro_principale),
      categories: uniqueValues(books, (b) => b.categorieArray),
      formats: uniqueValues(books, (b) => b.formato),
      languages: uniqueValues(books, (b) => b.lingua),
      publishers: uniqueValues(books, (b) => b.editore),
      series: uniqueValues(books, (b) => b.serie),
      folders: uniqueValues(books, (b) => b.cartella_principale),
      statuses: uniqueValues(books, (b) => b.stato),
    }),
    [books],
  );

  const categoryGroups = useMemo(() => buildCategoryGroups(books), [books]);

  const favoriteSet = useMemo(() => new Set(favorites), [favorites]);
  const parsedQuery = useMemo(() => parseQuery(query), [query]);
  const hasTextQuery = query.trim().length > 0;
  const hasActiveFilters =
    hasTextQuery ||
    Boolean(macro) ||
    Boolean(category) ||
    Boolean(format) ||
    Boolean(language) ||
    Boolean(folder) ||
    Boolean(status) ||
    Boolean(publisher) ||
    Boolean(series) ||
    onlyFavorites;

  const filtered = useMemo(() => {
    const data = books.filter((book) => {
      if (onlyFavorites && !favoriteSet.has(book.id)) return false;
      if (macro && book.macro_principale !== macro) return false;
      if (category && !book.categorieArray.includes(category)) return false;
      if (format && book.formato !== format) return false;
      if (language && book.lingua !== language) return false;
      if (folder && book.cartella_principale !== folder) return false;
      if (status && book.stato !== status) return false;
      if (publisher && book.editore !== publisher) return false;
      if (series && book.serie !== series) return false;
      return matchesQuery(book, parsedQuery);
    });

    data.sort((a, b) => {
      let av = sortKey === "dimensione" ? a.dimensione : a[sortKey];
      let bv = sortKey === "dimensione" ? b.dimensione : b[sortKey];
      if (sortKey === "id") {
        av = a.index;
        bv = b.index;
      }
      if (sortKey === "anno") {
        av = Number(av) || 0;
        bv = Number(bv) || 0;
      }
      const result =
        typeof av === "number" && typeof bv === "number"
          ? av - bv
          : String(av).localeCompare(String(bv), "it", {
              sensitivity: "base",
              numeric: true,
            });
      return sortDir === "asc" ? result : -result;
    });

    return data;
  }, [
    books,
    onlyFavorites,
    favoriteSet,
    macro,
    category,
    format,
    language,
    folder,
    status,
    publisher,
    series,
    parsedQuery,
    sortKey,
    sortDir,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize,
  );

  function countResultsForQuery(nextQuery) {
    const nextParsedQuery = parseQuery(nextQuery);

    return books.filter((book) => {
      if (onlyFavorites && !favoriteSet.has(book.id)) return false;
      if (macro && book.macro_principale !== macro) return false;
      if (category && !book.categorieArray.includes(category)) return false;
      if (format && book.formato !== format) return false;
      if (language && book.lingua !== language) return false;
      if (folder && book.cartella_principale !== folder) return false;
      if (status && book.stato !== status) return false;
      if (publisher && book.editore !== publisher) return false;
      if (series && book.serie !== series) return false;
      return matchesQuery(book, nextParsedQuery);
    }).length;
  }

  function handleQueryChange(value) {
    setQuery(value);
    setPage(1);

    if (searchFeedbackTimerRef.current !== null) {
      window.clearTimeout(searchFeedbackTimerRef.current);
    }

    if (!value.trim()) {
      setSearchFeedback(null);
      searchFeedbackTimerRef.current = null;
      return;
    }

    setSearchFeedback(countResultsForQuery(value) > 0 ? null : "empty");
    searchFeedbackTimerRef.current = window.setTimeout(() => {
      setSearchFeedback(null);
      searchFeedbackTimerRef.current = null;
    }, 2200);
  }

  function updateFilter(setter, value) {
    setter(value);
    setPage(1);
  }

  function resetFilters() {
    setQuery("");
    setMacro("");
    setCategory("");
    setFormat("");
    setLanguage("");
    setFolder("");
    setStatus("");
    setPublisher("");
    setSeries("");
    setOnlyFavorites(false);
    setPage(1);
  }

  function toggleFavorite(id) {
    setFavorites((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  function handleSort(columnKey) {
    setPage(1);
    if (sortKey === columnKey) {
      setSortDir((current) => (current === "asc" ? "desc" : "asc"));
      return;
    }
    setSortKey(columnKey);
    setSortDir("asc");
  }

  function getExportRows() {
    return filtered.map((b) => ({
      id: b.id,
      titolo: b.titolo,
      autore: b.autore,
      anno: b.anno,
      isbn: b.isbn,
      formato: b.formato,
      dimensione_mb: b.dimensione_mb,
      lingua: b.lingua,
      lingua_originale: b.lingua_originale,
      categorie: b.categorieArray,
      macro_categoria: b.macroArray,
      macro_principale: b.macro_principale,
      editore: b.editore,
      serie: b.serie,
      data_importazione: b.data_importazione,
      preferito: b.preferito,
      note: b.note,
      titolo_originale: b.titolo_originale,
      autore_originale: b.autore_originale,
      anno_originale: b.anno_originale,
      isbn_originale: b.isbn_originale,
      cartella_principale: b.cartella_principale,
      sottocartella: b.sottocartella,
      stato: b.stato,
      possibile_duplicato: b.possibile_duplicato,
      percorso: b.percorso,
    }));
  }

  function downloadTextFile(content, filename, type) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function exportFilteredCsv() {
    const rows = getExportRows();
    const header = Object.keys(
      rows[0] || {
        id: "",
        titolo: "",
        autore: "",
        anno: "",
        isbn: "",
        formato: "",
        dimensione_mb: "",
        lingua: "",
        lingua_originale: "",
        categorie: "",
        macro_categoria: "",
        macro_principale: "",
        editore: "",
        serie: "",
        data_importazione: "",
        preferito: "",
        note: "",
        titolo_originale: "",
        autore_originale: "",
        anno_originale: "",
        isbn_originale: "",
        cartella_principale: "",
        sottocartella: "",
        stato: "",
        possibile_duplicato: "",
        percorso: "",
      },
    );
    const csvRows = rows.map((row) =>
      header
        .map((key) => `"${String(row[key] ?? "").replaceAll('"', '""')}"`)
        .join(","),
    );
    const csv = [header.join(","), ...csvRows].join("\n");
    downloadTextFile(csv, "ebooks_filtrati.csv", "text/csv;charset=utf-8");
  }

  function exportFilteredJson() {
    const json = JSON.stringify(getExportRows(), null, 2);
    downloadTextFile(
      json,
      "ebooks_filtrati.json",
      "application/json;charset=utf-8",
    );
  }

  const activeFilterCount = [
    query,
    macro,
    category,
    format,
    language,
    folder,
    status,
    publisher,
    series,
    onlyFavorites,
  ].filter(Boolean).length;
  const maxMacro = stats.mainMacros[0]?.value || 1;
  const maxCategory = stats.categories[0]?.value || 1;
  const maxFormat = stats.formats[0]?.value || 1;

  return (
    <main className="pageShell">
      {isDemoData(books) ? (
        <DemoDataBanner command="npm run classify-books" />
      ) : null}
      <section className="hero">
        <div>
          <p className="eyebrow">Book Knowledge Manager</p>
          <h1>Biblioteca indicizzata</h1>
          <p className="subtitle">
            Catalogo evoluto per esplorare, filtrare, controllare e analizzare i
            tuoi ebook classificati.
          </p>
        </div>
        <div className="heroActions">
          <button type="button" onClick={exportFilteredCsv}>
            Esporta CSV
          </button>
          <button type="button" onClick={exportFilteredJson}>
            Esporta JSON
          </button>
          <button type="button" className="secondary" onClick={resetFilters}>
            Azzera filtri
          </button>
        </div>
      </section>

      <section className="kpiGrid">
        <Kpi
          label="Libri indicizzati"
          value={stats.total.toLocaleString("it-IT")}
          note={`${filtered.length.toLocaleString("it-IT")} visibili ora`}
        />
        <Kpi
          label="Archivio"
          value={`${stats.totalMb.toLocaleString("it-IT", { maximumFractionDigits: 0 })} MB`}
          note={`media ${stats.avgMb.toFixed(2)} MB`}
        />
        <Kpi
          label="Formati"
          value={stats.formats.length}
          note={stats.formats.map((f) => `${f.name}: ${f.value}`).join(" · ")}
        />
        <Kpi
          label="Ultimo anno"
          value={stats.latest}
          note={`${stats.missingIsbn} senza ISBN`}
        />
        <Kpi
          label="Da verificare"
          value={stats.verify}
          note={`${stats.possibleDup} possibili duplicati`}
        />
      </section>

      <section className="searchPanel">
        <label className="searchBox">
          <span>Ricerca intelligente</span>
          <input
            className={
              searchFeedback === "empty"
                ? "searchInput searchEmpty"
                : "searchInput"
            }
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
            placeholder="Esempi: algebra graph, id:B000040, author:Odifreddi, editore:O'Reilly, format:PDF, lang:Italiano"
          />
        </label>
        <div className="filterGrid">
          <label>
            Macro principale
            <select
              value={macro}
              onChange={(e) => updateFilter(setMacro, e.target.value)}
            >
              {options.macros.map((x) => (
                <option key={x} value={x}>
                  {x || "Tutte"}
                </option>
              ))}
            </select>
          </label>
          <label>
            Categoria
            <select
              value={category}
              onChange={(e) => updateFilter(setCategory, e.target.value)}
            >
              <option value="">{`Tutte le categorie (${books.length})`}</option>
              {categoryGroups.map((group) => (
                <optgroup
                  key={group.name}
                  label={`${group.name} (${group.count})`}
                >
                  {group.categories.map((item) => (
                    <option key={item.name} value={item.name}>
                      {`${item.label} (${item.count})`}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <label>
            Formato
            <select
              value={format}
              onChange={(e) => updateFilter(setFormat, e.target.value)}
            >
              {options.formats.map((x) => (
                <option key={x} value={x}>
                  {x || "Tutti"}
                </option>
              ))}
            </select>
          </label>
          <label>
            Lingua
            <select
              value={language}
              onChange={(e) => updateFilter(setLanguage, e.target.value)}
            >
              {options.languages.map((x) => (
                <option key={x} value={x}>
                  {x || "Tutte"}
                </option>
              ))}
            </select>
          </label>
          <label>
            Cartella
            <select
              value={folder}
              onChange={(e) => updateFilter(setFolder, e.target.value)}
            >
              {options.folders.map((x) => (
                <option key={x} value={x}>
                  {x || "Tutte"}
                </option>
              ))}
            </select>
          </label>
          <label>
            Stato
            <select
              value={status}
              onChange={(e) => updateFilter(setStatus, e.target.value)}
            >
              {options.statuses.map((x) => (
                <option key={x} value={x}>
                  {x || "Tutti"}
                </option>
              ))}
            </select>
          </label>
          <label>
            Editore
            <select
              value={publisher}
              onChange={(e) => updateFilter(setPublisher, e.target.value)}
            >
              {options.publishers.map((x) => (
                <option key={x} value={x}>
                  {x || "Tutti"}
                </option>
              ))}
            </select>
          </label>
          <label>
            Serie
            <select
              value={series}
              onChange={(e) => updateFilter(setSeries, e.target.value)}
            >
              {options.series.map((x) => (
                <option key={x} value={x}>
                  {x || "Tutte"}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="toolbar">
          <button
            className={onlyFavorites ? "toggle active" : "toggle"}
            type="button"
            onClick={() => {
              setOnlyFavorites((v) => !v);
              setPage(1);
            }}
          >
            ★ Solo preferiti
          </button>
          <span>{activeFilterCount} filtri attivi</span>
          <label>
            Ordina{" "}
            <select
              value={sortKey}
              onChange={(e) => {
                setSortKey(e.target.value);
                setPage(1);
              }}
            >
              {SORT_OPTIONS.map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={() => setSortDir((d) => (d === "asc" ? "desc" : "asc"))}
          >
            {sortDir === "asc" ? "↑ Asc" : "↓ Desc"}
          </button>
          <label>
            Pagina{" "}
            <select
              value={pageSize}
              onChange={(e) =>
                updateFilter(setPageSize, Number(e.target.value))
              }
            >
              {PAGE_SIZE_OPTIONS.map((x) => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </select>
          </label>
          <button
            className={view === "table" ? "toggle active" : "toggle"}
            type="button"
            onClick={() => setView("table")}
          >
            Tabella
          </button>
          <button
            className={view === "cards" ? "toggle active" : "toggle"}
            type="button"
            onClick={() => setView("cards")}
          >
            Schede
          </button>
        </div>
      </section>

      {hasActiveFilters ? (
        <section className="contentLayout">
          <div className="resultPanel">
            <div className="resultHeader">
              <h2>{filtered.length.toLocaleString("it-IT")} risultati</h2>
              <div className="pagination">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  ‹
                </button>
                <span>
                  Pagina {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  ›
                </button>
              </div>
            </div>

            {view === "table" ? (
              <div className="tableWrap">
                <table>
                  <thead>
                    <tr>
                      {TABLE_COLUMNS.map(([columnKey, label]) => (
                        <SortableTh
                          key={columnKey}
                          columnKey={columnKey}
                          label={label}
                          sortKey={sortKey}
                          sortDir={sortDir}
                          onSort={handleSort}
                        />
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {pageItems.map((book) => (
                      <tr
                        key={book.id}
                        className={
                          selectedBook?.id === book.id ? "selectedRow" : ""
                        }
                      >
                        <td>
                          <div className="tableIndexFavorite">
                            <span className="bookIndex">{book.id}</span>
                            <button
                              className={
                                favoriteSet.has(book.id)
                                  ? "star active"
                                  : "star"
                              }
                              type="button"
                              onClick={() => toggleFavorite(book.id)}
                              title="Preferito"
                            >
                              ★
                            </button>
                          </div>
                        </td>
                        <td>
                          <button
                            className="linkButton"
                            type="button"
                            onClick={() => setSelectedBook(book)}
                          >
                            {book.titolo}
                          </button>
                        </td>
                        <td>{book.autore}</td>
                        <td>{book.anno || "—"}</td>
                        <td>
                          <Tag>{book.formato}</Tag>
                        </td>
                        <td>{book.lingua}</td>
                        <td>{book.categorieArray.slice(0, 2).join(" · ")}</td>
                        <td>{book.editore || "—"}</td>
                        <td>{book.dimensione.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="cardsGrid">
                {pageItems.map((book) => (
                  <BookCard
                    key={book.id}
                    book={book}
                    selected={selectedBook?.id === book.id}
                    favorite={favoriteSet.has(book.id)}
                    onSelect={setSelectedBook}
                    onToggleFavorite={toggleFavorite}
                  />
                ))}
              </div>
            )}
          </div>
          <DetailPanel
            book={selectedBook}
            favorite={selectedBook ? favoriteSet.has(selectedBook.id) : false}
            onClose={() => setSelectedBook(null)}
            onToggleFavorite={toggleFavorite}
          />
        </section>
      ) : (
        <section className="searchIdle">
          <strong>
            Inserisci un testo di ricerca o seleziona almeno un filtro per
            visualizzare i risultati.
          </strong>
        </section>
      )}

      <section className="analyticsSection">
        <button
          className="analyticsToggle"
          type="button"
          onClick={() => setShowAnalytics((value) => !value)}
          aria-expanded={showAnalytics}
        >
          <span>Analisi della biblioteca</span>
          <span>{showAnalytics ? "Nascondi ▲" : "Mostra ▼"}</span>
        </button>

        {showAnalytics ? (
          <section className="analyticsGrid">
            <div className="panel">
              <h2>Macro principali</h2>
              {stats.mainMacros.slice(0, 10).map((item, index) => (
                <SmartBar
                  key={item.name}
                  data={item}
                  max={maxMacro}
                  rank={index + 1}
                  onClick={() => updateFilter(setMacro, item.name)}
                />
              ))}
            </div>
            <div className="panel">
              <h2>Categorie più frequenti</h2>
              {stats.categories.slice(0, 10).map((item, index) => (
                <SmartBar
                  key={item.name}
                  data={item}
                  max={maxCategory}
                  rank={index + 1}
                  onClick={() => updateFilter(setCategory, item.name)}
                />
              ))}
            </div>
            <div className="panel">
              <h2>Formati</h2>
              {stats.formats.map((item, index) => (
                <SmartBar
                  key={item.name}
                  data={item}
                  max={maxFormat}
                  rank={index + 1}
                  onClick={() => updateFilter(setFormat, item.name)}
                />
              ))}
              <h2 className="smallTitle">Lingue</h2>
              <div className="tagCloud">
                {stats.languages.map((item) => (
                  <button
                    key={item.name}
                    type="button"
                    className="tagButton"
                    onClick={() => updateFilter(setLanguage, item.name)}
                  >
                    {item.name} · {item.value}
                  </button>
                ))}
              </div>
              <h2 className="smallTitle">Editori principali</h2>
              <div className="tagCloud">
                {stats.publishers.slice(0, 10).map((item) => (
                  <button
                    key={item.name}
                    type="button"
                    className="tagButton"
                    onClick={() => updateFilter(setPublisher, item.name)}
                  >
                    {item.name} · {item.value}
                  </button>
                ))}
              </div>
            </div>
          </section>
        ) : null}
      </section>

      <style jsx global>{`
        .pageShell {
          min-height: 100vh;
          padding: 28px;
          background: linear-gradient(
            160deg,
            #eafaf3 0%,
            #eef4fb 40%,
            #fdf3e6 100%
          );
          color: #172033;
          font-family:
            Inter,
            ui-sans-serif,
            system-ui,
            -apple-system,
            BlinkMacSystemFont,
            "Segoe UI",
            sans-serif;
        }
        .hero {
          display: flex;
          justify-content: space-between;
          gap: 20px;
          align-items: center;
          padding: 28px;
          border-radius: 28px;
          background: linear-gradient(
            135deg,
            #101826 0%,
            #14314c 55%,
            #0f7a63 100%
          );
          color: white;
          box-shadow: 0 24px 60px rgba(15, 23, 42, 0.18);
        }
        .eyebrow {
          margin: 0 0 8px;
          text-transform: uppercase;
          letter-spacing: 0.16em;
          font-size: 12px;
          color: #7fe0c4;
          font-weight: 800;
        }
        h1 {
          margin: 0;
          font-size: clamp(34px, 5vw, 64px);
          line-height: 1;
          letter-spacing: -0.06em;
        }
        h2 {
          margin: 0 0 16px;
          font-size: 18px;
          letter-spacing: -0.02em;
        }
        h3 {
          margin: 18px 0 8px;
          font-size: 13px;
          text-transform: uppercase;
          letter-spacing: 0.08em;
          color: #64748b;
        }
        .subtitle {
          max-width: 780px;
          margin: 14px 0 0;
          color: #e2e8f0;
          font-size: 17px;
        }
        button,
        select,
        input {
          font: inherit;
        }
        button {
          cursor: pointer;
          border: 0;
          border-radius: 14px;
          padding: 10px 14px;
          font-weight: 800;
          background: #172033;
          color: white;
        }
        button:disabled {
          opacity: 0.45;
          cursor: not-allowed;
        }
        .heroActions {
          display: flex;
          gap: 10px;
          flex-wrap: wrap;
          justify-content: flex-end;
        }
        .heroActions button {
          background: white;
          color: #172033;
        }
        .heroActions .secondary {
          background: rgba(255, 255, 255, 0.14);
          color: white;
          border: 1px solid rgba(255, 255, 255, 0.22);
        }
        .kpiGrid {
          display: grid;
          grid-template-columns: repeat(5, minmax(0, 1fr));
          gap: 16px;
          margin: 18px 0;
        }
        .kpi,
        .searchPanel,
        .panel,
        .resultPanel,
        .detailPanel {
          background: #fdfefe;
          border: 1px solid #e2e8f0;
          border-radius: 24px;
          box-shadow: 0 14px 35px rgba(15, 23, 42, 0.06);
        }
        .kpi {
          padding: 18px;
          min-height: 110px;
        }
        .kpiLabel {
          color: #64748b;
          font-weight: 800;
          font-size: 12px;
          text-transform: uppercase;
          letter-spacing: 0.08em;
        }
        .kpiValue {
          margin-top: 10px;
          font-size: 32px;
          font-weight: 950;
          letter-spacing: -0.05em;
        }
        .kpiNote {
          margin-top: 7px;
          color: #64748b;
          font-size: 13px;
          line-height: 1.35;
        }
        .searchPanel {
          padding: 18px;
          margin-bottom: 18px;
        }
        .searchBox {
          display: grid;
          gap: 8px;
          font-weight: 900;
          color: #334155;
        }
        input,
        select {
          width: 100%;
          border: 1px solid #cbd5e1;
          border-radius: 14px;
          padding: 11px 12px;
          background: white;
          color: #172033;
          outline: none;
        }
        input:focus,
        select:focus {
          border-color: #0f7a63;
          box-shadow: 0 0 0 4px rgba(15, 122, 99, 0.16);
        }
        .searchInput {
          transition:
            background-color 0.25s ease,
            border-color 0.25s ease,
            box-shadow 0.25s ease;
        }
        .searchInput.searchEmpty,
        .searchInput.searchEmpty:focus {
          background: #fff7ed;
          border-color: #fdba74;
          box-shadow: 0 0 0 4px rgba(249, 115, 22, 0.12);
        }
        .filterGrid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 12px;
          margin-top: 14px;
        }
        label {
          color: #64748b;
          font-size: 12px;
          font-weight: 850;
          text-transform: uppercase;
          letter-spacing: 0.05em;
        }
        label select {
          margin-top: 6px;
          text-transform: none;
          letter-spacing: 0;
          font-size: 14px;
          font-weight: 650;
        }
        .toolbar {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 10px;
          margin-top: 14px;
          color: #64748b;
        }
        .toolbar label {
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .toolbar select {
          min-width: 120px;
          padding: 9px 10px;
        }
        .toggle {
          background: #eef2f7;
          color: #334155;
        }
        .toggle.active {
          background: #0f7a63;
          color: white;
        }
        .analyticsSection {
          margin-top: 18px;
        }
        .analyticsToggle {
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
          padding: 16px 18px;
          border: 1px solid #cbd5e1;
          background: white;
          color: #172033;
          box-shadow: 0 14px 35px rgba(15, 23, 42, 0.06);
        }
        .analyticsGrid {
          display: grid;
          grid-template-columns: 1.1fr 1.35fr 0.9fr;
          gap: 16px;
          margin-top: 16px;
        }
        .panel {
          padding: 18px;
          overflow: hidden;
        }
        .smallTitle {
          margin-top: 20px;
        }
        .barRow {
          width: 100%;
          display: block;
          padding: 12px 14px;
          margin: 0 0 10px;
          background: #f8fafc;
          color: #172033;
          border-radius: 16px;
          text-align: left;
          border: 1px solid #e2e8f0;
        }
        .barRow:hover {
          background: #eef2f7;
        }
        .barLine {
          display: block;
          width: 100%;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          font-size: 14px;
          font-weight: 900;
          letter-spacing: 0.01em;
          word-spacing: 0.12em;
        }
        .barTrack {
          display: block;
          width: 100%;
          height: 9px;
          margin-top: 9px;
          border-radius: 999px;
          background: #e2e8f0;
          overflow: hidden;
        }
        .barFill {
          display: block;
          height: 100%;
          border-radius: 999px;
          background: linear-gradient(90deg, #334155, #94a3b8);
        }
        .contentLayout {
          display: grid;
          grid-template-columns: minmax(0, 1fr) 360px;
          gap: 16px;
          align-items: start;
        }
        .resultPanel {
          min-width: 0;
          overflow: hidden;
        }
        .resultHeader {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 14px;
          padding: 18px;
          border-bottom: 1px solid #e2e8f0;
        }
        .pagination {
          display: flex;
          align-items: center;
          gap: 10px;
          color: #64748b;
          font-weight: 800;
        }
        .pagination button {
          padding: 8px 12px;
        }
        .tableWrap {
          overflow: auto;
          max-height: 760px;
        }
        table {
          width: 100%;
          border-collapse: collapse;
          font-size: 14px;
        }
        th {
          position: sticky;
          top: 0;
          z-index: 1;
          background: #f8fafc;
          color: #64748b;
          font-size: 12px;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          text-align: left;
          padding: 0;
          border-bottom: 1px solid #e2e8f0;
        }
        .sortHeader {
          width: 100%;
          display: inline-flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding: 12px;
          border-radius: 0;
          background: transparent;
          color: inherit;
          text-align: left;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          font-size: 12px;
        }
        .sortHeader:hover,
        .sortHeader.active {
          background: #e3f5f0;
          color: #0b5c4a;
        }
        .sortArrow {
          color: #94a3b8;
          font-size: 11px;
        }
        td {
          padding: 12px;
          border-bottom: 1px solid #eef2f7;
          vertical-align: top;
        }
        tr:hover td,
        .selectedRow td {
          background: #f8fafc;
        }
        .linkButton,
        .bookTitleButton {
          padding: 0;
          background: transparent;
          color: #172033;
          text-align: left;
          border-radius: 0;
        }
        .linkButton {
          font-weight: 900;
        }

        .bookIndexFavorite,
        .tableIndexFavorite {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          white-space: nowrap;
        }
        .bookIndex {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-width: 42px;
          padding: 3px 7px;
          border-radius: 999px;
          background: #eef2f7;
          color: #475569;
          font-size: 12px;
          font-weight: 900;
          letter-spacing: 0.01em;
        }
        .star {
          padding: 0;
          background: transparent;
          color: #cbd5e1;
          font-size: 18px;
        }
        .star.active,
        .favoriteBig.active {
          color: #f59e0b;
        }
        .cardsGrid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
          gap: 12px;
          padding: 18px;
        }
        .bookCard {
          padding: 16px;
          border: 2px solid #cbd5e1;
          border-radius: 20px;
          background: #fff;
          box-shadow: 0 10px 24px rgba(15, 23, 42, 0.08);
          transition:
            border-color 0.15s ease,
            box-shadow 0.15s ease,
            transform 0.15s ease;
        }
        .bookCard:hover {
          border-color: #94a3b8;
          box-shadow: 0 16px 34px rgba(15, 23, 42, 0.12);
          transform: translateY(-1px);
        }
        .bookCard.selected {
          border-color: #f59e0b;
          outline: 3px solid rgba(245, 158, 11, 0.28);
        }
        .bookHeader {
          display: flex;
          justify-content: space-between;
          gap: 10px;
        }
        .authorLine {
          color: #64748b;
          margin: 8px 0 10px;
          font-size: 14px;
        }
        .metaLine,
        .categoryLine,
        .tagCloud {
          display: flex;
          gap: 6px;
          flex-wrap: wrap;
        }
        .tag,
        .tagButton {
          display: inline-flex;
          align-items: center;
          border-radius: 999px;
          padding: 5px 9px;
          background: #eef2f7;
          color: #334155;
          font-size: 12px;
          font-weight: 850;
        }
        .tag.muted {
          color: #94a3b8;
        }
        .tagButton:hover {
          background: #d9f2ea;
          color: #0b5c4a;
        }
        .tagButton {
          border: 0;
          margin: 0;
        }
        .detailPanel {
          position: sticky;
          top: 18px;
          padding: 18px;
          max-height: calc(100vh - 36px);
          overflow: auto;
        }
        .emptyPanel {
          color: #64748b;
        }
        .detailTop {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 8px;
        }
        .closeButton {
          width: 36px;
          height: 36px;
          display: grid;
          place-items: center;
          padding: 0;
          border-radius: 999px;
          background: #eef2f7;
          color: #172033;
          font-size: 24px;
          line-height: 1;
        }
        .favoriteBig {
          background: #f8fafc;
          color: #64748b;
        }
        .detailAuthor {
          color: #64748b;
          font-weight: 750;
          margin-top: 6px;
        }
        .locationBanner {
          display: flex;
          align-items: center;
          gap: 12px;
          margin-top: 14px;
          padding: 14px 16px;
          border-radius: 18px;
          background: linear-gradient(120deg, #0f7a63, #0b5c4a);
          box-shadow: 0 14px 30px rgba(15, 122, 99, 0.35);
        }
        .locationIcon {
          font-size: 26px;
          line-height: 1;
        }
        .locationBody {
          display: flex;
          flex-direction: column;
          gap: 4px;
          min-width: 0;
        }
        .locationLabel {
          color: #b7ecdc;
          font-size: 11px;
          font-weight: 850;
          text-transform: uppercase;
          letter-spacing: 0.1em;
        }
        .locationPath {
          display: flex;
          flex-wrap: wrap;
          align-items: baseline;
          gap: 6px;
          color: white;
          font-size: 16px;
          font-weight: 900;
          letter-spacing: -0.01em;
          overflow-wrap: anywhere;
        }
        .locationRoot {
          color: #b7ecdc;
          font-weight: 800;
        }
        .locationSegment {
          display: inline-flex;
          align-items: baseline;
          gap: 6px;
        }
        .locationSep {
          color: #7fd9bf;
          font-weight: 700;
        }
        .locationActions {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
          margin-top: 4px;
        }
        .pathActions {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
          margin-top: 8px;
        }
        .pathActionButton {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 7px 11px;
          border-radius: 999px;
          font-size: 12px;
          font-weight: 800;
          background: rgba(255, 255, 255, 0.16);
          color: white;
          border: 1px solid rgba(255, 255, 255, 0.28);
          text-decoration: none;
        }
        .pathActions .pathActionButton {
          background: #eef2f7;
          color: #334155;
          border: 1px solid #e2e8f0;
        }
        .pathActions .pathActionButton:hover {
          background: #d9f2ea;
          color: #0b5c4a;
        }
        .locationActions .pathActionButton:hover {
          background: rgba(255, 255, 255, 0.28);
        }
        .detailGrid {
          display: grid;
          grid-template-columns: 112px 1fr;
          gap: 9px 12px;
          padding: 14px;
          background: #f8fafc;
          border-radius: 18px;
          margin-top: 14px;
        }
        .detailGrid span {
          color: #64748b;
        }
        .detailGrid strong {
          overflow-wrap: anywhere;
        }
        .pathBox {
          display: block;
          white-space: pre-wrap;
          overflow-wrap: anywhere;
          padding: 12px;
          background: #0f172a;
          color: #e2e8f0;
          border-radius: 14px;
          font-size: 12px;
          line-height: 1.45;
        }
        .compactGrid {
          font-size: 13px;
        }
        .noteBox {
          padding: 12px;
          border-radius: 14px;
          background: #f8fafc;
          color: #334155;
          line-height: 1.5;
        }
        .warningBox {
          padding: 12px;
          border-radius: 14px;
          background: #fef3c7;
          color: #92400e;
          font-weight: 800;
        }
        @media (max-width: 1250px) {
          .kpiGrid {
            grid-template-columns: repeat(3, 1fr);
          }
          .filterGrid {
            grid-template-columns: repeat(3, 1fr);
          }
          .analyticsGrid {
            grid-template-columns: 1fr;
          }
          .contentLayout {
            grid-template-columns: 1fr;
          }
          .detailPanel {
            position: static;
            max-height: none;
          }
        }
        @media (max-width: 760px) {
          .pageShell {
            padding: 14px;
          }
          .hero {
            align-items: flex-start;
            flex-direction: column;
            border-radius: 22px;
          }
          .kpiGrid,
          .filterGrid {
            grid-template-columns: 1fr;
          }
          .resultHeader {
            flex-direction: column;
            align-items: flex-start;
          }
          td:nth-child(6),
          th:nth-child(6),
          td:nth-child(7),
          th:nth-child(7) {
            display: none;
          }
        }
      `}</style>
    </main>
  );
}
