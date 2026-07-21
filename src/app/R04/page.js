"use client";

import { useMemo, useState } from "react";
import DemoDataBanner from "../components/DemoDataBanner";
import checksRaw from "../data/controllo_integrita.json";
import coversRaw from "../data/copertine.json";
import ebooksRaw from "../data/ebooks_classificati.json";
import {
  clean,
  hashGroupTitlesAreRelated,
  isDemoData,
  norm,
  normalizeBook,
} from "../lib/books";

const STATE_LABELS = {
  OK: "OK",
  SOSPETTO: "Sospetto",
  CORROTTO: "Corrotto",
  NON_TROVATO: "Non trovato",
  ERRORE_LETTURA: "Errore di lettura",
  NON_VERIFICATO: "Non verificato",
};

const STATE_ORDER = [
  "OK",
  "SOSPETTO",
  "CORROTTO",
  "NON_TROVATO",
  "ERRORE_LETTURA",
  "NON_VERIFICATO",
];

const PROBLEM_STATES = new Set([
  "SOSPETTO",
  "CORROTTO",
  "NON_TROVATO",
  "ERRORE_LETTURA",
]);

// Stesso limite di sicurezza usato in estrai_copertine.py: se un hash è
// condiviso da troppi libri è quasi certamente un'immagine placeholder
// generica, non un vero gruppo di duplicati.
const MAX_HASH_GROUP_SIZE = 4;

function normalizePercorso(value) {
  return clean(value).replace(/\\/g, "/").toLowerCase();
}

export default function R04Page() {
  const [query, setQuery] = useState("");
  const [onlyProblems, setOnlyProblems] = useState(true);

  const bookByPath = useMemo(() => {
    const map = new Map();
    for (const raw of ebooksRaw) {
      const book = normalizeBook(raw);
      map.set(normalizePercorso(book.percorso), book);
    }
    return map;
  }, []);

  const rows = useMemo(() => {
    return checksRaw.map((check) => ({
      ...check,
      book: bookByPath.get(normalizePercorso(check.percorso)) || null,
    }));
  }, [bookByPath]);

  const stats = useMemo(() => {
    const counts = {};
    for (const row of rows) {
      counts[row.stato_controllo] = (counts[row.stato_controllo] || 0) + 1;
    }
    return counts;
  }, [rows]);

  const problemCount = STATE_ORDER.filter((s) => PROBLEM_STATES.has(s)).reduce(
    (sum, s) => sum + (stats[s] || 0),
    0,
  );

  // Mappa ID libro -> titoli degli altri libri con hash copertina identico,
  // per mostrare esattamente CON QUALE altro libro condivide la copertina.
  // Un hash identico da solo non basta (può essere un'immagine placeholder
  // generica condivisa da libri scorrelati): si accetta il gruppo solo se
  // ogni coppia di titoli condivide almeno una parola significativa.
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

  const bookById = useMemo(() => {
    const map = new Map();
    for (const raw of ebooksRaw) {
      const book = normalizeBook(raw);
      map.set(book.id, book);
    }
    return map;
  }, []);

  const duplicateBooks = useMemo(() => {
    return Array.from(bookById.values())
      .filter((book) => book.possibile_duplicato === "SI")
      .sort(
        (a, b) =>
          a.autore.localeCompare(b.autore, "it", { sensitivity: "base" }) ||
          a.titolo.localeCompare(b.titolo, "it", { sensitivity: "base" }),
      );
  }, [bookById]);

  const filteredDuplicates = useMemo(() => {
    const q = norm(query);
    if (!q) return duplicateBooks;
    return duplicateBooks.filter(
      (b) => norm(b.titolo).includes(q) || norm(b.autore).includes(q),
    );
  }, [duplicateBooks, query]);

  const filteredRows = useMemo(() => {
    const q = norm(query);
    return rows.filter((row) => {
      if (onlyProblems && !PROBLEM_STATES.has(row.stato_controllo))
        return false;
      if (!q) return true;
      return (
        norm(row.nome_file).includes(q) ||
        (row.book && norm(row.book.titolo).includes(q)) ||
        (row.book && norm(row.book.autore).includes(q))
      );
    });
  }, [rows, query, onlyProblems]);

  return (
    <main className="r04Shell">
      {isDemoData(rows) || isDemoData(duplicateBooks) ? (
        <DemoDataBanner command="npm run classify-books && npm run check-integrity" />
      ) : null}
      <section className="r04Hero">
        <p className="r04Eyebrow">R04 · Controllo integrità</p>
        <h1>File corrotti, mancanti o duplicati</h1>
        <p className="r04Subtitle">
          Report generato da <code>check_corrupted_ebooks.py</code>, incrociato
          con la libreria tramite il percorso del file.{" "}
          {rows.length.toLocaleString("it-IT")} file controllati in totale.
        </p>
      </section>

      <section className="r04KpiGrid">
        {STATE_ORDER.map((state) => (
          <div
            className={
              PROBLEM_STATES.has(state) && stats[state]
                ? "r04Kpi r04KpiWarning"
                : "r04Kpi"
            }
            key={state}
          >
            <div className="r04KpiLabel">{STATE_LABELS[state]}</div>
            <div className="r04KpiValue">{stats[state] || 0}</div>
          </div>
        ))}
        <div
          className={duplicateBooks.length ? "r04Kpi r04KpiWarning" : "r04Kpi"}
        >
          <div className="r04KpiLabel">Possibili duplicati</div>
          <div className="r04KpiValue">{duplicateBooks.length}</div>
        </div>
      </section>

      <section className="r04Controls">
        <input
          className="r04Search"
          type="text"
          placeholder="Cerca per nome file, titolo o autore (in entrambe le liste)..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <label className="r04Toggle">
          <input
            type="checkbox"
            checked={onlyProblems}
            onChange={(e) => setOnlyProblems(e.target.checked)}
          />
          Mostra solo i problemi ({problemCount})
        </label>
      </section>

      <section className="r04List">
        {filteredRows.length === 0 ? (
          <p className="r04Empty">
            {onlyProblems
              ? "Nessun problema trovato 🎉"
              : "Nessun file corrisponde alla ricerca."}
          </p>
        ) : (
          filteredRows.map((row) => (
            <div className="r04Row" key={row.id_controllo}>
              <span className={`r04StateBadge r04State-${row.stato_controllo}`}>
                {STATE_LABELS[row.stato_controllo] || row.stato_controllo}
              </span>
              <div className="r04RowBody">
                <div className="r04RowTitle">
                  {row.book ? row.book.titolo : row.nome_file}
                  {row.book ? (
                    <span className="r04RowId">{row.book.id}</span>
                  ) : (
                    <span className="r04RowUnmatched">non in libreria</span>
                  )}
                </div>
                {row.book ? (
                  <div className="r04RowAuthor">{row.book.autore}</div>
                ) : null}
                {row.motivo ? (
                  <div className="r04RowReason">{row.motivo}</div>
                ) : null}
                <div className="r04RowPath">{row.percorso}</div>
              </div>
            </div>
          ))
        )}
      </section>

      <section className="r04DuplicatesSection">
        <h2 className="r04SectionTitle">
          📚 Possibili duplicati ({filteredDuplicates.length})
        </h2>
        <p className="r04SectionHint">
          Rilevati per cognome autore + titolo/dimensione simili (in{" "}
          <code>classify_desktop_ebooks.py</code>) o per copertina identica
          byte-per-byte (in <code>extract-covers</code>). I libri con la stessa
          copertina esatta sono i più affidabili: quasi certamente sono lo
          stesso identico file.
        </p>
        {filteredDuplicates.length === 0 ? (
          <p className="r04Empty">Nessun possibile duplicato trovato 🎉</p>
        ) : (
          <div className="r04List">
            {filteredDuplicates.map((book) => {
              const sameCoverIds = coverDuplicatesById.get(book.id);
              const sameCoverTitles = sameCoverIds
                ? sameCoverIds
                    .map((id) => bookById.get(id))
                    .filter(Boolean)
                    .map((b) => b.titolo)
                : null;
              return (
                <div className="r04Row" key={book.id}>
                  <span
                    className={
                      sameCoverTitles && sameCoverTitles.length
                        ? "r04StateBadge r04State-CORROTTO"
                        : "r04StateBadge r04State-SOSPETTO"
                    }
                  >
                    {sameCoverTitles && sameCoverTitles.length
                      ? "Stessa copertina"
                      : "Da verificare"}
                  </span>
                  <div className="r04RowBody">
                    <div className="r04RowTitle">
                      {book.titolo}
                      <span className="r04RowId">{book.id}</span>
                    </div>
                    <div className="r04RowAuthor">{book.autore}</div>
                    {sameCoverTitles && sameCoverTitles.length ? (
                      <div className="r04RowReason">
                        🖼️ Stessa copertina di: {sameCoverTitles.join(", ")}
                      </div>
                    ) : null}
                    <div className="r04RowPath">{book.percorso}</div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <style jsx global>{`
        .r04Shell {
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
        .r04Hero {
          max-width: 820px;
          margin: 0 auto 24px;
          text-align: center;
        }
        .r04Eyebrow {
          margin: 0 0 8px;
          text-transform: uppercase;
          letter-spacing: 0.14em;
          font-size: 12px;
          font-weight: 850;
          color: #0f7a63;
        }
        .r04Hero h1 {
          margin: 0;
          font-size: clamp(26px, 4vw, 40px);
          letter-spacing: -0.03em;
        }
        .r04Subtitle {
          margin: 12px 0 0;
          color: #475569;
          font-size: 14px;
        }
        .r04Subtitle code {
          background: rgba(15, 122, 99, 0.1);
          color: #0b5c4a;
          padding: 1px 6px;
          border-radius: 5px;
        }
        .r04KpiGrid {
          max-width: 980px;
          margin: 0 auto 20px;
          display: grid;
          grid-template-columns: repeat(7, minmax(0, 1fr));
          gap: 10px;
        }
        .r04Kpi {
          background: #fdfefe;
          border: 1px solid #e2e8f0;
          border-radius: 16px;
          padding: 12px;
          text-align: center;
          box-shadow: 0 10px 24px rgba(15, 23, 42, 0.05);
        }
        .r04KpiWarning {
          border-color: #fecaca;
          background: #fff5f5;
        }
        .r04KpiLabel {
          font-size: 11px;
          color: #64748b;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          font-weight: 800;
        }
        .r04KpiValue {
          margin-top: 4px;
          font-size: 22px;
          font-weight: 950;
        }
        .r04Controls {
          max-width: 900px;
          margin: 0 auto 16px;
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 14px;
        }
        .r04Search {
          flex: 1;
          min-width: 220px;
          padding: 10px 14px;
          border-radius: 999px;
          border: 1px solid #cbd5e1;
          font-size: 13px;
          outline: none;
        }
        .r04Search:focus {
          border-color: #0f7a63;
          box-shadow: 0 0 0 4px rgba(15, 122, 99, 0.14);
        }
        .r04Toggle {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 13px;
          font-weight: 700;
          color: #334155;
          white-space: nowrap;
        }
        .r04List {
          max-width: 900px;
          margin: 0 auto;
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .r04DuplicatesSection {
          max-width: 900px;
          margin: 40px auto 0;
        }
        .r04SectionTitle {
          font-size: 18px;
          margin: 0 0 6px;
          letter-spacing: -0.01em;
        }
        .r04SectionHint {
          margin: 0 0 16px;
          font-size: 12.5px;
          color: #64748b;
          line-height: 1.5;
        }
        .r04SectionHint code {
          background: rgba(15, 122, 99, 0.1);
          color: #0b5c4a;
          padding: 1px 5px;
          border-radius: 5px;
        }
        .r04Empty {
          text-align: center;
          color: #64748b;
          padding: 30px 0;
        }
        .r04Row {
          display: flex;
          gap: 12px;
          padding: 14px 16px;
          background: #fdfefe;
          border: 1px solid #e2e8f0;
          border-radius: 16px;
          box-shadow: 0 10px 24px rgba(15, 23, 42, 0.05);
        }
        .r04StateBadge {
          flex-shrink: 0;
          height: fit-content;
          padding: 4px 10px;
          border-radius: 999px;
          font-size: 11px;
          font-weight: 850;
          text-transform: uppercase;
          letter-spacing: 0.04em;
          background: #eef2f7;
          color: #334155;
        }
        .r04State-OK {
          background: #e3f5f0;
          color: #0b5c4a;
        }
        .r04State-CORROTTO {
          background: #fee2e2;
          color: #b91c1c;
        }
        .r04State-SOSPETTO,
        .r04State-ERRORE_LETTURA {
          background: #fef3c7;
          color: #92400e;
        }
        .r04State-NON_TROVATO {
          background: #ede9fe;
          color: #5b21b6;
        }
        .r04State-NON_VERIFICATO {
          background: #f1f5f9;
          color: #64748b;
        }
        .r04RowBody {
          min-width: 0;
          flex: 1;
        }
        .r04RowTitle {
          font-weight: 850;
          display: flex;
          align-items: baseline;
          gap: 8px;
          flex-wrap: wrap;
        }
        .r04RowId {
          font-size: 11px;
          font-weight: 800;
          color: #0f7a63;
        }
        .r04RowUnmatched {
          font-size: 11px;
          font-weight: 800;
          color: #94a3b8;
          font-style: italic;
        }
        .r04RowAuthor {
          color: #64748b;
          font-size: 13px;
          margin-top: 2px;
        }
        .r04RowReason {
          margin-top: 6px;
          font-size: 13px;
          color: #92400e;
        }
        .r04RowPath {
          margin-top: 6px;
          font-size: 12px;
          color: #94a3b8;
          overflow-wrap: anywhere;
        }
        @media (max-width: 760px) {
          .r04KpiGrid {
            grid-template-columns: repeat(3, minmax(0, 1fr));
          }
        }
      `}</style>
    </main>
  );
}
