"use client";

import { useMemo, useState } from "react";
import DemoDataBanner from "../components/DemoDataBanner";
import ebooksRaw from "../data/ebooks_classificati.json";
import {
  emptyBookRow,
  isDemoData,
  nextBookId,
  norm,
  splitList,
} from "../lib/books";

function toEditableRow(raw) {
  return {
    ...raw,
    macro_categoria: Array.isArray(raw.macro_categoria)
      ? raw.macro_categoria.join(", ")
      : raw.macro_categoria || "",
    categorie: Array.isArray(raw.categorie)
      ? raw.categorie.join(", ")
      : raw.categorie || "",
  };
}

function toSavedRow(row) {
  return {
    ...row,
    macro_categoria: splitList(row.macro_categoria),
    categorie: splitList(row.categorie),
  };
}

function downloadJson(filename, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

const STATO_OPTIONS = ["Classificato", "Da verificare"];

// Su Vercel (o qualsiasi hosting serverless) il filesystem non è scrivibile
// in modo permanente: qui disattiviamo a monte ogni azione di modifica per
// evitare tentativi di salvataggio confusi o modifiche che sembrano riuscite
// ma restano solo nella sessione del browser. In locale (npm run dev/start)
// resta tutto pienamente editabile.
const IS_READONLY = process.env.NEXT_PUBLIC_IS_VERCEL === "true";

export default function R03Page() {
  const [rows, setRows] = useState(() => ebooksRaw.map(toEditableRow));
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState(null);
  const [saving, setSaving] = useState(false);
  const [pageSize, setPageSize] = useState(50);
  const [page, setPage] = useState(1);

  const filteredRows = useMemo(() => {
    const q = norm(query);
    if (!q) return rows;
    return rows.filter(
      (r) =>
        norm(r.id).includes(q) ||
        norm(r.titolo).includes(q) ||
        norm(r.autore).includes(q),
    );
  }, [rows, query]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageRows = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredRows.slice(start, start + pageSize);
  }, [filteredRows, currentPage, pageSize]);

  function handleQueryChange(value) {
    setQuery(value);
    setPage(1);
  }

  function handlePageSizeChange(value) {
    setPageSize(value);
    setPage(1);
  }

  function updateRow(id, field, value) {
    if (IS_READONLY) return;
    setRows((prev) =>
      prev.map((row) => (row.id === id ? { ...row, [field]: value } : row)),
    );
  }

  function deleteRow(id, titolo) {
    if (IS_READONLY) return;
    if (!window.confirm(`Eliminare "${titolo}" (${id}) dalla libreria?`))
      return;
    setRows((prev) => prev.filter((row) => row.id !== id));
  }

  function addRow() {
    if (IS_READONLY) return;
    const empty = emptyBookRow();
    empty.id = nextBookId(rows);
    empty.titolo = "Nuovo libro";
    setRows((prev) => [toEditableRow(empty), ...prev]);
  }

  function handleExport() {
    downloadJson("ebooks_classificati.json", rows.map(toSavedRow));
    setStatus({ kind: "ok", text: "JSON esportato (scaricato dal browser)." });
  }

  async function handleSaveToDisk() {
    if (IS_READONLY) return;
    setSaving(true);
    setStatus(null);
    try {
      const res = await fetch("/api/ebooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(rows.map(toSavedRow)),
      });
      const data = await res.json();
      if (res.ok) {
        setStatus({
          kind: "ok",
          text: `Salvato su disco: ${data.count} libri in src/app/data/ebooks_classificati.json.`,
        });
      } else {
        setStatus({
          kind: "error",
          text: data.error || "Salvataggio fallito.",
        });
      }
    } catch (error) {
      setStatus({ kind: "error", text: `Errore di rete: ${error.message}` });
    } finally {
      setSaving(false);
    }
  }

  async function handleReload() {
    setStatus(null);
    try {
      const res = await fetch("/api/ebooks");
      const data = await res.json();
      if (res.ok) {
        setRows(data.map(toEditableRow));
        setStatus({ kind: "ok", text: "Dati ricaricati da disco." });
      } else {
        setStatus({ kind: "error", text: data.error || "Ricarica fallita." });
      }
    } catch (error) {
      setStatus({ kind: "error", text: `Errore di rete: ${error.message}` });
    }
  }

  function handleClearAll() {
    if (IS_READONLY) return;
    if (rows.length === 0) {
      setStatus({ kind: "error", text: "La libreria è già vuota." });
      return;
    }

    const confirmed = window.confirm(
      `Eliminare tutti i ${rows.length} libri? Verrà scaricato un backup automatico prima di procedere.`,
    );
    if (!confirmed) return;

    // Backup automatico prima di cancellare, per poterlo sempre reimportare.
    downloadJson(
      `ebooks_classificati_backup_${new Date().toISOString().slice(0, 10)}.json`,
      rows.map(toSavedRow),
    );
    setRows([]);
    setStatus({
      kind: "ok",
      text: `Libreria svuotata (${rows.length} libri rimossi). È stato scaricato un backup automatico prima della cancellazione. Ricorda di premere "Salva su disco" o "Esporta JSON" se vuoi rendere permanente lo svuotamento.`,
    });
  }

  return (
    <main className="r03Shell">
      {isDemoData(rows) ? (
        <DemoDataBanner command="npm run classify-books" />
      ) : null}
      {IS_READONLY ? (
        <div className="r03ReadonlyBanner">
          🔒 Modalità sola lettura: questa è la versione online, pensata solo
          per consultare la libreria. Le modifiche (aggiungi, modifica,
          elimina, salva, svuota) sono disponibili solo eseguendo l&apos;app
          in locale sul tuo PC, per non rompere la sincronizzazione con
          GitHub.
        </div>
      ) : null}
      <section className="r03Hero">
        <p className="r03Eyebrow">R03 · Operazioni dirette sul JSON</p>
        <h1>
          {IS_READONLY ? "Consulta la libreria" : "Modifica la libreria direttamente"}
        </h1>
        <p className="r03Subtitle">
          {rows.length.toLocaleString("it-IT")} libri in memoria.{" "}
          {IS_READONLY
            ? "Vista di sola lettura (versione online)."
            : "Le modifiche restano solo in questa pagina finché non le salvi."}
        </p>
        <div className="r03Actions">
          {!IS_READONLY ? (
            <button
              type="button"
              className="r03Button r03ButtonPrimary"
              onClick={addRow}
            >
              + Aggiungi libro
            </button>
          ) : null}
          <button type="button" className="r03Button" onClick={handleExport}>
            ⬇ Esporta JSON
          </button>
          {!IS_READONLY ? (
            <>
              <button
                type="button"
                className="r03Button"
                onClick={handleSaveToDisk}
                disabled={saving}
              >
                {saving ? "Salvataggio..." : "💾 Salva su disco"}
              </button>
              <button
                type="button"
                className="r03Button r03ButtonGhost"
                onClick={handleReload}
              >
                ↻ Ricarica da disco
              </button>
              <button
                type="button"
                className="r03Button r03ButtonDanger"
                onClick={handleClearAll}
              >
                🗑️ Svuota tutto
              </button>
            </>
          ) : null}
        </div>
        {status ? (
          <p
            className={
              status.kind === "error" ? "r03Status r03StatusError" : "r03Status"
            }
          >
            {status.text}
          </p>
        ) : null}
        {!IS_READONLY ? (
          <p className="r03Hint">
            &quot;Salva su disco&quot; funziona solo quando l&apos;app gira in
            locale (<code>npm run dev</code> / <code>npm start</code>) su un
            server Node.js con accesso al filesystem — non su hosting
            serverless/statico. In quel caso usa &quot;Esporta JSON&quot; e
            sostituisci il file a mano.
          </p>
        ) : null}
        <input
          className="r03Search"
          type="text"
          placeholder="Cerca per ID, titolo o autore..."
          value={query}
          onChange={(e) => handleQueryChange(e.target.value)}
        />
      </section>

      <section className="r03Pagination">
        <div className="r03PaginationInfo">
          {filteredRows.length === 0
            ? "Nessun libro"
            : `${(currentPage - 1) * pageSize + 1}–${Math.min(currentPage * pageSize, filteredRows.length)} di ${filteredRows.length.toLocaleString("it-IT")}`}
        </div>
        <div className="r03PaginationControls">
          <label className="r03PageSizeLabel">
            Righe per pagina
            <select
              className="r03PageSizeSelect"
              value={pageSize}
              onChange={(e) => handlePageSizeChange(Number(e.target.value))}
            >
              {[25, 50, 100, 200].map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="r03PageButton"
            onClick={() => setPage(1)}
            disabled={currentPage <= 1}
          >
            «
          </button>
          <button
            type="button"
            className="r03PageButton"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={currentPage <= 1}
          >
            ‹ Precedente
          </button>
          <span className="r03PageIndicator">
            Pagina {currentPage} di {totalPages}
          </span>
          <button
            type="button"
            className="r03PageButton"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={currentPage >= totalPages}
          >
            Successiva ›
          </button>
          <button
            type="button"
            className="r03PageButton"
            onClick={() => setPage(totalPages)}
            disabled={currentPage >= totalPages}
          >
            »
          </button>
        </div>
      </section>

      <section className="r03TableWrap">
        <table className="r03Table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Titolo</th>
              <th>Autore</th>
              <th>Anno</th>
              <th>Categorie</th>
              <th>Macro</th>
              <th>Editore</th>
              <th>Stato</th>
              <th>★</th>
              <th>Note</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {pageRows.map((row) => (
              <tr key={row.id}>
                <td className="r03IdCell" title={row.percorso}>
                  {row.id}
                </td>
                <td>
                  <input
                    className="r03Input"
                    value={row.titolo}
                    readOnly={IS_READONLY}
                    onChange={(e) =>
                      updateRow(row.id, "titolo", e.target.value)
                    }
                  />
                </td>
                <td>
                  <input
                    className="r03Input"
                    value={row.autore}
                    readOnly={IS_READONLY}
                    onChange={(e) =>
                      updateRow(row.id, "autore", e.target.value)
                    }
                  />
                </td>
                <td>
                  <input
                    className="r03Input r03InputSmall"
                    value={row.anno}
                    readOnly={IS_READONLY}
                    onChange={(e) => updateRow(row.id, "anno", e.target.value)}
                  />
                </td>
                <td>
                  <input
                    className="r03Input"
                    value={row.categorie}
                    readOnly={IS_READONLY}
                    onChange={(e) =>
                      updateRow(row.id, "categorie", e.target.value)
                    }
                    placeholder="Categoria A, Categoria B"
                  />
                </td>
                <td>
                  <input
                    className="r03Input"
                    value={row.macro_principale}
                    readOnly={IS_READONLY}
                    onChange={(e) =>
                      updateRow(row.id, "macro_principale", e.target.value)
                    }
                  />
                </td>
                <td>
                  <input
                    className="r03Input"
                    value={row.editore}
                    readOnly={IS_READONLY}
                    onChange={(e) =>
                      updateRow(row.id, "editore", e.target.value)
                    }
                  />
                </td>
                <td>
                  <select
                    className="r03Select"
                    value={row.stato}
                    disabled={IS_READONLY}
                    onChange={(e) => updateRow(row.id, "stato", e.target.value)}
                  >
                    {STATO_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="r03CenterCell">
                  <input
                    type="checkbox"
                    checked={row.preferito === "1"}
                    disabled={IS_READONLY}
                    onChange={(e) =>
                      updateRow(
                        row.id,
                        "preferito",
                        e.target.checked ? "1" : "0",
                      )
                    }
                  />
                </td>
                <td>
                  <input
                    className="r03Input"
                    value={row.note}
                    readOnly={IS_READONLY}
                    onChange={(e) => updateRow(row.id, "note", e.target.value)}
                  />
                </td>
                <td className="r03CenterCell">
                  {!IS_READONLY ? (
                    <button
                      type="button"
                      className="r03DeleteButton"
                      onClick={() => deleteRow(row.id, row.titolo)}
                      aria-label={`Elimina ${row.titolo}`}
                    >
                      🗑
                    </button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {totalPages > 1 ? (
        <section className="r03Pagination r03PaginationBottom">
          <div className="r03PaginationControls">
            <button
              type="button"
              className="r03PageButton"
              onClick={() => setPage(1)}
              disabled={currentPage <= 1}
            >
              «
            </button>
            <button
              type="button"
              className="r03PageButton"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={currentPage <= 1}
            >
              ‹ Precedente
            </button>
            <span className="r03PageIndicator">
              Pagina {currentPage} di {totalPages}
            </span>
            <button
              type="button"
              className="r03PageButton"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage >= totalPages}
            >
              Successiva ›
            </button>
            <button
              type="button"
              className="r03PageButton"
              onClick={() => setPage(totalPages)}
              disabled={currentPage >= totalPages}
            >
              »
            </button>
          </div>
        </section>
      ) : null}

      <style jsx global>{`
        .r03Shell {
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
        .r03ReadonlyBanner {
          max-width: 1000px;
          margin: 0 auto 16px;
          padding: 12px 16px;
          border-radius: 14px;
          background: #fff7ed;
          border: 1px solid #fed7aa;
          color: #9a3412;
          font-size: 13px;
          font-weight: 700;
          line-height: 1.5;
        }
        .r03Hero {
          max-width: 1000px;
          margin: 0 auto 20px;
        }
        .r03Eyebrow {
          margin: 0 0 8px;
          text-transform: uppercase;
          letter-spacing: 0.14em;
          font-size: 12px;
          font-weight: 850;
          color: #0f7a63;
        }
        .r03Hero h1 {
          margin: 0;
          font-size: clamp(24px, 4vw, 36px);
          letter-spacing: -0.03em;
        }
        .r03Subtitle {
          margin: 10px 0 16px;
          color: #475569;
          font-size: 14px;
        }
        .r03Actions {
          display: flex;
          flex-wrap: wrap;
          gap: 10px;
          margin-bottom: 10px;
        }
        .r03Button {
          padding: 10px 16px;
          border-radius: 999px;
          border: 1px solid #cbd5e1;
          background: white;
          color: #172033;
          font-weight: 800;
          font-size: 13px;
          cursor: pointer;
        }
        .r03ButtonPrimary {
          background: #0f7a63;
          border-color: #0f7a63;
          color: white;
        }
        .r03ButtonGhost {
          background: transparent;
        }
        .r03ButtonDanger {
          background: #fef2f2;
          border-color: #fecaca;
          color: #b91c1c;
          margin-left: auto;
        }
        .r03ButtonDanger:hover {
          background: #fee2e2;
          border-color: #fca5a5;
        }
        .r03Button:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }
        .r03Status {
          margin: 4px 0 0;
          font-size: 13px;
          font-weight: 700;
          color: #0b5c4a;
        }
        .r03StatusError {
          color: #b91c1c;
        }
        .r03Hint {
          margin: 10px 0 16px;
          font-size: 12px;
          color: #64748b;
          max-width: 720px;
          line-height: 1.5;
        }
        .r03Hint code {
          background: rgba(15, 122, 99, 0.1);
          color: #0b5c4a;
          padding: 1px 5px;
          border-radius: 5px;
        }
        .r03Search {
          width: 100%;
          max-width: 420px;
          padding: 10px 14px;
          border-radius: 999px;
          border: 1px solid #cbd5e1;
          font-size: 13px;
          outline: none;
        }
        .r03Search:focus {
          border-color: #0f7a63;
          box-shadow: 0 0 0 4px rgba(15, 122, 99, 0.14);
        }
        .r03Pagination {
          max-width: 1400px;
          margin: 0 auto 12px;
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
        }
        .r03PaginationBottom {
          margin: 12px auto 0;
          justify-content: center;
        }
        .r03PaginationInfo {
          font-size: 12.5px;
          color: #64748b;
          font-weight: 700;
        }
        .r03PaginationControls {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 8px;
        }
        .r03PageSizeLabel {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 12.5px;
          font-weight: 700;
          color: #475569;
          margin-right: 6px;
        }
        .r03PageSizeSelect {
          padding: 6px 10px;
          border-radius: 999px;
          border: 1px solid #cbd5e1;
          font-size: 12.5px;
          outline: none;
          background: white;
        }
        .r03PageButton {
          padding: 6px 12px;
          border-radius: 999px;
          border: 1px solid #cbd5e1;
          background: white;
          color: #172033;
          font-size: 12.5px;
          font-weight: 700;
          cursor: pointer;
          white-space: nowrap;
        }
        .r03PageButton:hover:not(:disabled) {
          background: #eef2f7;
        }
        .r03PageButton:disabled {
          opacity: 0.4;
          cursor: not-allowed;
        }
        .r03PageIndicator {
          font-size: 12.5px;
          font-weight: 700;
          color: #334155;
          white-space: nowrap;
          padding: 0 4px;
        }
        .r03TableWrap {
          max-width: 1400px;
          margin: 0 auto;
          background: #fdfefe;
          border: 1px solid #e2e8f0;
          border-radius: 20px;
          box-shadow: 0 14px 35px rgba(15, 23, 42, 0.06);
          overflow: auto;
          max-height: 72vh;
        }
        .r03Table {
          width: 100%;
          border-collapse: collapse;
          font-size: 13px;
        }
        .r03Table th {
          position: sticky;
          top: 0;
          background: #f0faf6;
          color: #0b5c4a;
          text-align: left;
          padding: 10px 8px;
          font-size: 11px;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          border-bottom: 1px solid #d7ece5;
          z-index: 1;
        }
        .r03Table td {
          padding: 6px 8px;
          border-bottom: 1px solid #eef2f7;
          vertical-align: middle;
        }
        .r03IdCell {
          font-weight: 800;
          color: #0f7a63;
          white-space: nowrap;
          cursor: help;
        }
        .r03Input,
        .r03Select {
          width: 100%;
          min-width: 90px;
          padding: 6px 8px;
          border: 1px solid transparent;
          border-radius: 8px;
          background: transparent;
          font: inherit;
          font-size: 13px;
          color: #172033;
        }
        .r03Input:hover,
        .r03Select:hover {
          border-color: #e2e8f0;
        }
        .r03Input:focus,
        .r03Select:focus {
          outline: none;
          background: white;
          border-color: #0f7a63;
          box-shadow: 0 0 0 3px rgba(15, 122, 99, 0.14);
        }
        .r03InputSmall {
          min-width: 60px;
          max-width: 70px;
        }
        .r03CenterCell {
          text-align: center;
        }
        .r03DeleteButton {
          border: 0;
          background: transparent;
          color: #b91c1c;
          font-size: 15px;
          cursor: pointer;
          padding: 4px 8px;
          border-radius: 8px;
        }
        .r03DeleteButton:hover {
          background: #fee2e2;
        }
      `}</style>
    </main>
  );
}
