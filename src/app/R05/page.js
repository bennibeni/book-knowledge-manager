"use client";

import { useEffect, useMemo, useState } from "react";
import DemoDataBanner from "../components/DemoDataBanner";
import coversRaw from "../data/copertine.json";
import ebooksRaw from "../data/ebooks_classificati.json";
import {
  clean,
  hashGroupTitlesAreRelated,
  isDemoData,
  norm,
  normalizeBook,
} from "../lib/books";

function initials(text) {
  return String(text || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
}

function folderSegments(book) {
  const segments = clean(book.sottocartella)
    .split(/[\\/]+/)
    .map(clean)
    .filter(Boolean);
  return segments.length ? segments : [book.cartella_principale];
}

function formatSize(book) {
  const mb = Number(book.dimensione);
  if (!Number.isFinite(mb) || mb <= 0) return "—";
  if (mb < 1) {
    return `${Math.round(mb * 1024)} KB`;
  }
  return `${mb.toFixed(2)} MB`;
}

function CoverPlaceholder({ titolo }) {
  return (
    <div className="r05Placeholder" aria-hidden="true">
      <span>{initials(titolo)}</span>
    </div>
  );
}

// Le pagine dell'app puntano sempre alla thumbnail compressa in
// public/covers-web/ (generata con `npm run generate-cover-thumbs` a
// partire da public/covers/), mai alla copertina a piena risoluzione:
// così locale e online mostrano esattamente le stesse immagini, ed è
// public/covers-web/ (piccola, poche decine di MB) ad essere pushata su
// GitHub — non public/covers/ (piena risoluzione, centinaia di MB,
// esclusa da .gitignore).
function coverWebSrc(coverFile) {
  if (!coverFile) return null;
  const base = coverFile.split("/").pop();
  const stem = base.replace(/\.[^.]+$/, "");
  return `/covers-web/${stem}.jpg`;
}

function CoverImage({ coverFile, titolo, className, loading }) {
  const [failed, setFailed] = useState(false);
  const src = coverWebSrc(coverFile);

  if (!src || failed) {
    return <CoverPlaceholder titolo={titolo} />;
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className={className}
      src={src}
      alt={`Copertina di ${titolo}`}
      loading={loading}
      onError={() => setFailed(true)}
    />
  );
}

function BookModal({ book, onClose }) {
  useEffect(() => {
    function handleKey(e) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);

  return (
    <div className="r05ModalBackdrop" onClick={onClose}>
      <div
        className="r05Modal"
        role="dialog"
        aria-modal="true"
        aria-label={book.titolo}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className="r05ModalClose"
          onClick={onClose}
          aria-label="Chiudi"
        >
          ✕
        </button>
        <div className="r05ModalBody">
          <div className="r05ModalCover">
            <CoverImage coverFile={book.coverFile} titolo={book.titolo} />
          </div>
          <div className="r05ModalInfo">
            <h2 className="r05ModalTitle">{book.titolo}</h2>
            <p className="r05ModalAuthor">{book.autore}</p>

            {book.isTextDuplicate ||
            (book.sameCoverTitles && book.sameCoverTitles.length) ? (
              <div className="r05ModalWarning">
                ⚠️ Possibile duplicato
                {book.sameCoverTitles && book.sameCoverTitles.length
                  ? ` — stessa copertina di: ${book.sameCoverTitles.join(", ")}`
                  : ""}
              </div>
            ) : null}

            <div className="r05ModalFolder">
              <span aria-hidden="true">📂</span>
              <div className="r05ModalFolderPath">
                <span className="r05ModalFolderRoot">Desktop</span>
                {folderSegments(book).map((seg, i) => (
                  <span className="r05ModalFolderSeg" key={`${seg}-${i}`}>
                    <span aria-hidden="true">›</span>
                    {seg}
                  </span>
                ))}
              </div>
            </div>

            <div className="r05ModalGrid">
              <span>ID</span>
              <strong>{book.id}</strong>
              <span>Anno</span>
              <strong>{book.anno || "—"}</strong>
              <span>Formato</span>
              <strong>{book.formato}</strong>
              <span>Dimensione</span>
              <strong>{formatSize(book)}</strong>
              <span>Lingua</span>
              <strong>{book.lingua}</strong>
              <span>Macro</span>
              <strong>{book.macro_principale}</strong>
              <span>Categorie</span>
              <strong>{book.categorie}</strong>
              <span>Editore</span>
              <strong>{book.editore || "—"}</strong>
              <span>Stato</span>
              <strong>{book.stato}</strong>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const SORT_OPTIONS = [
  { value: "titolo", label: "Titolo (A-Z)" },
  { value: "autore", label: "Autore (A-Z)" },
  { value: "macro", label: "Macro-categoria" },
  { value: "libreria", label: "Ordine libreria (come nel JSON)" },
];

// Stesso limite di sicurezza usato in estrai_copertine.py: se un hash è
// condiviso da troppi libri è quasi certamente un'immagine placeholder
// generica, non un vero duplicato.
const MAX_HASH_GROUP_SIZE = 4;

export default function R05Page() {
  const [query, setQuery] = useState("");
  const [selectedBook, setSelectedBook] = useState(null);
  const [sortBy, setSortBy] = useState("titolo");
  const [onlyDuplicates, setOnlyDuplicates] = useState(false);
  const [onlyWithCover, setOnlyWithCover] = useState(false);
  const [onlyItalian, setOnlyItalian] = useState(false);
  const [onlyEpub, setOnlyEpub] = useState(false);

  const coverById = useMemo(() => {
    const map = new Map();
    for (const row of coversRaw) {
      if (row.id_libro) map.set(row.id_libro, row);
    }
    return map;
  }, []);

  // ID libro -> ID degli altri libri con hash MD5 della copertina identico
  // (stesso identico file immagine). Un hash identico da solo non basta:
  // può derivare da un'immagine placeholder generica condivisa da libri
  // scorrelati, quindi si accetta il gruppo solo se ogni coppia di titoli
  // condivide almeno una parola significativa.
  const coverDuplicatesById = useMemo(() => {
    const byHash = new Map();
    for (const row of coversRaw) {
      if (row.stato === "OK" && row.cover_md5 && row.id_libro) {
        if (!byHash.has(row.cover_md5)) byHash.set(row.cover_md5, []);
        byHash.get(row.cover_md5).push(row);
      }
    }
    const result = new Map();
    for (const groupRows of byHash.values()) {
      if (groupRows.length < 2 || groupRows.length > MAX_HASH_GROUP_SIZE)
        continue;
      const titles = groupRows.map((r) => r.titolo || "");
      if (!hashGroupTitlesAreRelated(titles)) continue;
      const ids = groupRows.map((r) => r.id_libro);
      for (const id of ids) {
        result.set(
          id,
          ids.filter((other) => other !== id),
        );
      }
    }
    return result;
  }, []);

  const books = useMemo(() => {
    const list = ebooksRaw.map((raw) => {
      const book = normalizeBook(raw);
      const cover = coverById.get(book.id);
      return {
        ...book,
        coverFile: cover && cover.stato === "OK" ? cover.cover_file : null,
      };
    });
    const byId = new Map(list.map((b) => [b.id, b]));
    return list.map((book) => {
      const sameCoverIds = coverDuplicatesById.get(book.id);
      return {
        ...book,
        isTextDuplicate: book.possibile_duplicato === "SI",
        sameCoverTitles: sameCoverIds
          ? sameCoverIds.map((id) => byId.get(id)?.titolo).filter(Boolean)
          : null,
      };
    });
  }, [coverById, coverDuplicatesById]);

  const withCover = books.filter((b) => b.coverFile).length;
  const italianCount = books.filter(
    (b) => norm(b.lingua) === "italiano",
  ).length;
  const epubCount = books.filter((b) => norm(b.formato) === "epub").length;
  const duplicateCount = books.filter(
    (b) => b.isTextDuplicate || (b.sameCoverTitles && b.sameCoverTitles.length),
  ).length;

  const filteredBooks = useMemo(() => {
    const q = norm(query);
    let list = books;
    if (onlyDuplicates) {
      list = list.filter(
        (b) =>
          b.isTextDuplicate || (b.sameCoverTitles && b.sameCoverTitles.length),
      );
    }
    if (onlyWithCover) {
      list = list.filter((b) => b.coverFile);
    }
    if (onlyItalian) {
      list = list.filter((b) => norm(b.lingua) === "italiano");
    }
    if (onlyEpub) {
      list = list.filter((b) => norm(b.formato) === "epub");
    }
    if (q) {
      list = list.filter(
        (b) => norm(b.titolo).includes(q) || norm(b.autore).includes(q),
      );
    }
    const sorted = [...list];
    if (sortBy === "titolo") {
      sorted.sort((a, b) =>
        a.titolo.localeCompare(b.titolo, "it", { sensitivity: "base" }),
      );
    } else if (sortBy === "autore") {
      sorted.sort(
        (a, b) =>
          a.autore.localeCompare(b.autore, "it", { sensitivity: "base" }) ||
          a.titolo.localeCompare(b.titolo, "it", { sensitivity: "base" }),
      );
    } else if (sortBy === "macro") {
      sorted.sort(
        (a, b) =>
          a.macro_principale.localeCompare(b.macro_principale, "it", {
            sensitivity: "base",
          }) || a.titolo.localeCompare(b.titolo, "it", { sensitivity: "base" }),
      );
    }
    // "libreria": nessun riordino, resta l'ordine di ebooks_classificati.json
    return sorted;
  }, [
    books,
    query,
    sortBy,
    onlyDuplicates,
    onlyWithCover,
    onlyItalian,
    onlyEpub,
  ]);

  return (
    <main className="r05Shell">
      {isDemoData(books) ? (
        <DemoDataBanner command="npm run classify-books && npm run extract-covers" />
      ) : null}
      <section className="r05Hero">
        <p className="r05Eyebrow">R05 · Copertine</p>
        <h1>Galleria delle copertine</h1>
        <p className="r05Subtitle">
          {withCover.toLocaleString("it-IT")} di{" "}
          {books.length.toLocaleString("it-IT")} libri hanno una copertina
          estratta
          {duplicateCount > 0 ? (
            <>
              ,{" "}
              <button
                type="button"
                className="r05DuplicateLink"
                onClick={() => setOnlyDuplicates(true)}
              >
                <strong>{duplicateCount} possibili duplicati</strong>
              </button>{" "}
              evidenziati in ambra
            </>
          ) : null}
          . Lancia <code>npm run extract-covers</code> per estrarle dagli EPUB
          della tua libreria (solo EPUB, per ora — i PDF non sono ancora
          supportati).
        </p>
        <div className="r05Controls">
          <input
            className="r05Search"
            type="text"
            placeholder="Cerca per titolo o autore..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <label className="r05SortLabel">
            Ordina per
            <select
              className="r05Sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
          <label className="r05DuplicatesToggle">
            <input
              type="checkbox"
              checked={onlyDuplicates}
              onChange={(e) => setOnlyDuplicates(e.target.checked)}
            />
            Mostra solo i possibili duplicati ({duplicateCount})
          </label>
          <label className="r05CoverToggle">
            <input
              type="checkbox"
              checked={onlyWithCover}
              onChange={(e) => setOnlyWithCover(e.target.checked)}
            />
            Solo libri con copertina ({withCover})
          </label>
          <label className="r05FilterToggle">
            <input
              type="checkbox"
              checked={onlyItalian}
              onChange={(e) => setOnlyItalian(e.target.checked)}
            />
            Solo libri in italiano ({italianCount})
          </label>
          <label className="r05FilterToggle">
            <input
              type="checkbox"
              checked={onlyEpub}
              onChange={(e) => setOnlyEpub(e.target.checked)}
            />
            Solo EPUB ({epubCount})
          </label>
        </div>
      </section>

      <section className="r05Grid">
        {filteredBooks.length === 0 ? (
          <p className="r05GridEmpty">
            {(() => {
              const activeFilters = [
                onlyDuplicates && "possibili duplicati",
                onlyWithCover && "con copertina reale",
                onlyItalian && "in italiano",
                onlyEpub && "in formato EPUB",
              ].filter(Boolean);
              return activeFilters.length
                ? `Nessun libro ${activeFilters.join(", ")} corrisponde alla ricerca.`
                : "Nessun libro corrisponde alla ricerca.";
            })()}
          </p>
        ) : (
          filteredBooks.map((book) => {
            const isDuplicate =
              book.isTextDuplicate ||
              (book.sameCoverTitles && book.sameCoverTitles.length);
            return (
              <button
                type="button"
                className={isDuplicate ? "r05Card r05CardDuplicate" : "r05Card"}
                key={book.id}
                onClick={() => setSelectedBook(book)}
              >
                <div className="r05CoverWrap">
                  <CoverImage
                    coverFile={book.coverFile}
                    titolo={book.titolo}
                    className="r05CoverImg"
                    loading="lazy"
                  />
                  {isDuplicate ? (
                    <span className="r05DuplicateBadge">⚠️ Duplicato</span>
                  ) : null}
                  <div className="r05HoverOverlay">
                    <span aria-hidden="true">📂</span>
                    <span className="r05HoverFolder">
                      {folderSegments(book).join(" › ")}
                    </span>
                    {isDuplicate ? (
                      <span className="r05HoverDuplicate">
                        ⚠️ Possibile duplicato
                      </span>
                    ) : null}
                  </div>
                </div>
                <div className="r05CardBody">
                  <div className="r05CardTitle">{book.titolo}</div>
                  <div className="r05CardAuthor">{book.autore}</div>
                </div>
              </button>
            );
          })
        )}
      </section>

      {selectedBook ? (
        <BookModal book={selectedBook} onClose={() => setSelectedBook(null)} />
      ) : null}

      <style jsx global>{`
        .r05Shell {
          min-height: calc(100vh - 60px);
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
        .r05Hero {
          max-width: 720px;
          margin: 0 auto 28px;
          text-align: center;
        }
        .r05Eyebrow {
          margin: 0 0 8px;
          text-transform: uppercase;
          letter-spacing: 0.14em;
          font-size: 12px;
          font-weight: 850;
          color: #0f7a63;
        }
        .r05Hero h1 {
          margin: 0;
          font-size: clamp(26px, 4vw, 40px);
          letter-spacing: -0.03em;
        }
        .r05Subtitle {
          margin: 12px 0 18px;
          color: #475569;
          font-size: 14px;
        }
        .r05Subtitle code {
          background: rgba(15, 122, 99, 0.1);
          color: #0b5c4a;
          padding: 1px 6px;
          border-radius: 5px;
        }
        .r05Controls {
          display: flex;
          flex-wrap: wrap;
          justify-content: center;
          align-items: center;
          gap: 12px;
        }
        .r05Search {
          width: 100%;
          max-width: 420px;
          padding: 10px 16px;
          border-radius: 999px;
          border: 1px solid #cbd5e1;
          font-size: 14px;
          outline: none;
        }
        .r05Search:focus {
          border-color: #0f7a63;
          box-shadow: 0 0 0 4px rgba(15, 122, 99, 0.14);
        }
        .r05SortLabel {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 13px;
          font-weight: 700;
          color: #475569;
        }
        .r05Sort {
          padding: 8px 12px;
          border-radius: 999px;
          border: 1px solid #cbd5e1;
          font-size: 13px;
          outline: none;
          background: white;
        }
        .r05Sort:focus {
          border-color: #0f7a63;
          box-shadow: 0 0 0 4px rgba(15, 122, 99, 0.14);
        }
        .r05DuplicatesToggle {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 13px;
          font-weight: 700;
          color: #92400e;
          padding: 8px 14px;
          border-radius: 999px;
          background: #fffbeb;
          border: 1px solid #fde68a;
          cursor: pointer;
        }
        .r05CoverToggle {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 13px;
          font-weight: 700;
          color: #0b5c4a;
          padding: 8px 14px;
          border-radius: 999px;
          background: #e3f5f0;
          border: 1px solid #b9e4d8;
          cursor: pointer;
        }
        .r05FilterToggle {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 13px;
          font-weight: 700;
          color: #334155;
          padding: 8px 14px;
          border-radius: 999px;
          background: #eef2f7;
          border: 1px solid #cbd5e1;
          cursor: pointer;
        }
        .r05DuplicateLink {
          background: none;
          border: 0;
          padding: 0;
          font: inherit;
          color: #92400e;
          text-decoration: underline;
          cursor: pointer;
        }
        .r05GridEmpty {
          grid-column: 1 / -1;
          text-align: center;
          color: #64748b;
          padding: 40px 0;
        }
        .r05Grid {
          max-width: 1100px;
          margin: 0 auto;
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
          gap: 16px;
        }
        .r05Card {
          background: #fdfefe;
          border: 1px solid #e2e8f0;
          border-radius: 16px;
          overflow: hidden;
          box-shadow: 0 10px 24px rgba(15, 23, 42, 0.06);
          display: flex;
          flex-direction: column;
          padding: 0;
          font: inherit;
          text-align: left;
          cursor: pointer;
          transition:
            transform 0.15s ease,
            box-shadow 0.15s ease;
        }
        .r05Card:hover {
          transform: translateY(-2px);
          box-shadow: 0 16px 32px rgba(15, 122, 99, 0.16);
        }
        .r05CardDuplicate {
          border: 2px solid #f59e0b;
          box-shadow: 0 10px 24px rgba(245, 158, 11, 0.18);
        }
        .r05CardDuplicate:hover {
          box-shadow: 0 16px 32px rgba(245, 158, 11, 0.28);
        }
        .r05DuplicateBadge {
          position: absolute;
          top: 8px;
          left: 8px;
          padding: 3px 8px;
          border-radius: 999px;
          background: #f59e0b;
          color: white;
          font-size: 10px;
          font-weight: 850;
          box-shadow: 0 4px 10px rgba(245, 158, 11, 0.4);
        }
        .r05CoverWrap {
          position: relative;
        }
        .r05CoverImg {
          display: block;
          width: 100%;
          aspect-ratio: 2 / 3;
          object-fit: cover;
          background: #eef2f7;
        }
        .r05Placeholder {
          width: 100%;
          aspect-ratio: 2 / 3;
          display: flex;
          align-items: center;
          justify-content: center;
          background: linear-gradient(135deg, #0f7a63, #0b5c4a);
          color: white;
          font-size: 32px;
          font-weight: 900;
          letter-spacing: -0.02em;
        }
        .r05HoverOverlay {
          position: absolute;
          inset: 0;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          text-align: center;
          gap: 6px;
          padding: 10px;
          background: rgba(11, 92, 74, 0.88);
          color: white;
          opacity: 0;
          transition: opacity 0.15s ease;
        }
        .r05Card:hover .r05HoverOverlay {
          opacity: 1;
        }
        .r05HoverOverlay span[aria-hidden] {
          font-size: 20px;
        }
        .r05HoverFolder {
          font-size: 11px;
          font-weight: 800;
          line-height: 1.4;
          overflow-wrap: anywhere;
        }
        .r05HoverDuplicate {
          margin-top: 2px;
          font-size: 10px;
          font-weight: 850;
          color: #fde68a;
        }
        .r05CardBody {
          padding: 10px 12px;
        }
        .r05CardTitle {
          font-size: 13px;
          font-weight: 800;
          line-height: 1.3;
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
          overflow: hidden;
        }
        .r05CardAuthor {
          margin-top: 4px;
          font-size: 12px;
          color: #64748b;
        }
        .r05ModalBackdrop {
          position: fixed;
          inset: 0;
          background: rgba(15, 23, 42, 0.55);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 20px;
          z-index: 50;
        }
        .r05Modal {
          position: relative;
          background: white;
          border-radius: 24px;
          max-width: 640px;
          width: 100%;
          max-height: 88vh;
          overflow-y: auto;
          box-shadow: 0 30px 70px rgba(15, 23, 42, 0.3);
        }
        .r05ModalClose {
          position: absolute;
          top: 14px;
          right: 14px;
          width: 32px;
          height: 32px;
          border-radius: 999px;
          border: 1px solid #e2e8f0;
          background: white;
          color: #334155;
          font-size: 14px;
          cursor: pointer;
          z-index: 1;
        }
        .r05ModalClose:hover {
          background: #f1f5f9;
        }
        .r05ModalBody {
          display: flex;
          gap: 20px;
          padding: 28px;
        }
        .r05ModalCover {
          flex-shrink: 0;
          width: 160px;
        }
        .r05ModalCover img,
        .r05ModalCover .r05Placeholder {
          width: 100%;
          aspect-ratio: 2 / 3;
          border-radius: 14px;
          object-fit: cover;
        }
        .r05ModalInfo {
          min-width: 0;
          flex: 1;
        }
        .r05ModalTitle {
          margin: 0;
          font-size: 20px;
          letter-spacing: -0.02em;
        }
        .r05ModalAuthor {
          margin: 4px 0 14px;
          color: #64748b;
          font-weight: 700;
          font-size: 14px;
        }
        .r05ModalWarning {
          padding: 9px 12px;
          border-radius: 12px;
          background: #fffbeb;
          border: 1px solid #fde68a;
          color: #92400e;
          font-size: 12.5px;
          font-weight: 700;
          margin-bottom: 14px;
        }
        .r05ModalFolder {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 10px 12px;
          border-radius: 14px;
          background: linear-gradient(120deg, #0f7a63, #0b5c4a);
          color: white;
          margin-bottom: 16px;
        }
        .r05ModalFolderPath {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
          font-size: 12px;
          font-weight: 800;
        }
        .r05ModalFolderRoot {
          color: #b7ecdc;
        }
        .r05ModalFolderSeg {
          display: inline-flex;
          gap: 6px;
        }
        .r05ModalFolderSeg span[aria-hidden] {
          color: #7fd9bf;
        }
        .r05ModalGrid {
          display: grid;
          grid-template-columns: 90px 1fr;
          gap: 8px 12px;
          font-size: 13px;
        }
        .r05ModalGrid span {
          color: #94a3b8;
        }
        .r05ModalGrid strong {
          font-weight: 700;
        }
        @media (max-width: 520px) {
          .r05ModalBody {
            flex-direction: column;
          }
          .r05ModalCover {
            width: 120px;
          }
        }
      `}</style>
    </main>
  );
}
