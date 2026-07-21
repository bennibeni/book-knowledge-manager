"use client";

import { useMemo, useState } from "react";
import DemoDataBanner from "../components/DemoDataBanner";
import ebooksRaw from "../data/ebooks_classificati.json";
import { categoryMacro, isDemoData, norm, normalizeBook } from "../lib/books";

function slugify(text) {
  return (
    "macro-" +
    String(text)
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "")
  );
}

function buildTree(books) {
  const macroMap = new Map();

  for (const book of books) {
    const macros = book.macroArray.length
      ? book.macroArray
      : [book.macro_principale];
    const categories = book.categorieArray;

    for (const macroName of new Set(macros)) {
      if (!macroMap.has(macroName)) {
        macroMap.set(macroName, {
          name: macroName,
          count: 0,
          categories: new Map(),
        });
      }
      const macroEntry = macroMap.get(macroName);
      macroEntry.count += 1;

      // Solo le categorie che appartengono DAVVERO a questa macro (non
      // tutte le categorie del libro): un libro con categorie scorrelate
      // (es. "Criminologia" e "Giochi" insieme) non deve far comparire
      // "Giochi" anche sotto "Criminologia".
      const ownCategories = categories.filter(
        (categoryName) => categoryMacro(categoryName) === macroName,
      );
      const categoriesForThisMacro = ownCategories.length
        ? ownCategories
        : categories;

      for (const categoryName of new Set(categoriesForThisMacro)) {
        if (!macroEntry.categories.has(categoryName)) {
          macroEntry.categories.set(categoryName, {
            name: categoryName,
            books: [],
          });
        }
        macroEntry.categories.get(categoryName).books.push(book);
      }
    }
  }

  return [...macroMap.values()]
    .map((macro) => ({
      ...macro,
      categories: [...macro.categories.values()]
        .map((cat) => ({
          ...cat,
          books: cat.books.sort((a, b) =>
            a.titolo.localeCompare(b.titolo, "it", { sensitivity: "base" }),
          ),
        }))
        .sort((a, b) =>
          a.name.localeCompare(b.name, "it", { sensitivity: "base" }),
        ),
    }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "it"));
}

export default function R02Page() {
  const books = useMemo(() => ebooksRaw.map(normalizeBook), []);
  const tree = useMemo(() => buildTree(books), [books]);
  const [query, setQuery] = useState("");
  const [openMacros, setOpenMacros] = useState(
    () => new Set(tree.map((m) => m.name)),
  );
  const [openCategories, setOpenCategories] = useState(() => {
    const initial = new Set();
    for (const macro of tree) {
      for (const cat of macro.categories) {
        if (macro.name === "Da verificare" || cat.name === "Da verificare") {
          initial.add(`${macro.name}::${cat.name}`);
        }
      }
    }
    return initial;
  });

  const filteredTree = useMemo(() => {
    const q = norm(query);
    if (!q) return tree;
    return tree
      .map((macro) => ({
        ...macro,
        categories: macro.categories
          .map((cat) => ({
            ...cat,
            books: cat.books.filter(
              (b) => norm(b.titolo).includes(q) || norm(b.autore).includes(q),
            ),
          }))
          .filter((cat) => cat.books.length > 0),
      }))
      .filter((macro) => macro.categories.length > 0);
  }, [tree, query]);

  function toggleMacro(name) {
    setOpenMacros((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  }

  function toggleCategory(key) {
    setOpenCategories((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  return (
    <main className="r02Shell">
      {isDemoData(books) ? (
        <DemoDataBanner command="npm run classify-books" />
      ) : null}
      <section className="r02Hero">
        <p className="r02Eyebrow">R02 · Libri per categoria</p>
        <h1>Sfoglia la libreria per macro-categoria</h1>
        <p className="r02Subtitle">
          {books.length.toLocaleString("it-IT")} libri organizzati in{" "}
          {tree.length} macro-categorie.
        </p>
        <input
          className="r02Search"
          type="text"
          placeholder="Filtra per titolo o autore..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </section>

      <div className="r02Layout">
        <nav className="r02SideNav" aria-label="Vai alla macro-categoria">
          <span className="r02SideNavTitle">Macro-categorie</span>
          <ul className="r02SideNavList">
            {tree.map((macro) => (
              <li key={macro.name}>
                <a
                  href={`#${slugify(macro.name)}`}
                  className={
                    macro.name === "Da verificare"
                      ? "r02SideNavLink r02SideNavLinkWarning"
                      : "r02SideNavLink"
                  }
                >
                  <span>{macro.name}</span>
                  <span className="r02SideNavCount">{macro.count}</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <section className="r02Tree">
          {filteredTree.length === 0 ? (
            <p className="r02Empty">
              Nessun libro trovato per &quot;{query}&quot;.
            </p>
          ) : (
            filteredTree.map((macro) => {
              const isDaVerificare = macro.name === "Da verificare";
              const isOpen = isDaVerificare
                ? true
                : query
                  ? true
                  : openMacros.has(macro.name);
              return (
                <div
                  className={
                    isDaVerificare
                      ? "r02MacroGroup r02MacroGroupWarning"
                      : "r02MacroGroup"
                  }
                  key={macro.name}
                  id={slugify(macro.name)}
                >
                  {isDaVerificare ? (
                    <div className="r02MacroHeader r02MacroHeaderStatic">
                      <span className="r02MacroName">⚠️ {macro.name}</span>
                      <span className="r02MacroCount">{macro.count}</span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="r02MacroHeader"
                      onClick={() => toggleMacro(macro.name)}
                      aria-expanded={isOpen}
                    >
                      <span className="r02MacroName">{macro.name}</span>
                      <span className="r02MacroCount">{macro.count}</span>
                      <span className="r02MacroChevron" aria-hidden="true">
                        {isOpen ? "▾" : "▸"}
                      </span>
                    </button>
                  )}
                  {isOpen ? (
                    <div className="r02Categories">
                      {macro.categories.map((cat) => {
                        const categoryKey = `${macro.name}::${cat.name}`;
                        const isCategoryLocked =
                          isDaVerificare || cat.name === "Da verificare";
                        const isCategoryOpen = isCategoryLocked
                          ? true
                          : query
                            ? true
                            : openCategories.has(categoryKey);
                        return (
                          <div className="r02Category" key={cat.name}>
                            {isCategoryLocked ? (
                              <div className="r02CategoryHeader r02CategoryHeaderStatic">
                                <span className="r02CategoryName">
                                  {cat.name}
                                </span>
                                <span className="r02CategoryCount">
                                  {cat.books.length}
                                </span>
                              </div>
                            ) : (
                              <button
                                type="button"
                                className="r02CategoryHeader"
                                onClick={() => toggleCategory(categoryKey)}
                                aria-expanded={isCategoryOpen}
                              >
                                <span className="r02CategoryName">
                                  {cat.name}
                                </span>
                                <span className="r02CategoryCount">
                                  {cat.books.length}
                                </span>
                                <span
                                  className="r02CategoryChevron"
                                  aria-hidden="true"
                                >
                                  {isCategoryOpen ? "▾" : "▸"}
                                </span>
                              </button>
                            )}
                            {isCategoryOpen ? (
                              <ul className="r02BookList">
                                {cat.books.map((book) => (
                                  <li
                                    className="r02BookItem"
                                    key={`${book.id}-${cat.name}`}
                                  >
                                    <span className="r02BookTitle">
                                      {book.titolo}
                                    </span>
                                    <span className="r02BookAuthor">
                                      {book.autore}
                                    </span>
                                    {book.anno ? (
                                      <span className="r02BookYear">
                                        {book.anno}
                                      </span>
                                    ) : null}
                                  </li>
                                ))}
                              </ul>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </section>
      </div>

      <style jsx global>{`
        .r02Shell {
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
        .r02Hero {
          max-width: 780px;
          margin: 0 auto 28px;
          text-align: center;
        }
        .r02Eyebrow {
          margin: 0 0 8px;
          text-transform: uppercase;
          letter-spacing: 0.14em;
          font-size: 12px;
          font-weight: 850;
          color: #0f7a63;
        }
        .r02Hero h1 {
          margin: 0;
          font-size: clamp(26px, 4vw, 40px);
          letter-spacing: -0.03em;
        }
        .r02Subtitle {
          margin: 12px 0 18px;
          color: #475569;
          font-size: 15px;
        }
        .r02Search {
          width: 100%;
          max-width: 480px;
          padding: 12px 16px;
          border-radius: 999px;
          border: 1px solid #cbd5e1;
          font-size: 14px;
          outline: none;
        }
        .r02Search:focus {
          border-color: #0f7a63;
          box-shadow: 0 0 0 4px rgba(15, 122, 99, 0.14);
        }
        .r02Layout {
          max-width: 1200px;
          margin: 0 auto;
          display: grid;
          grid-template-columns: 220px minmax(0, 900px);
          gap: 24px;
          align-items: start;
          justify-content: center;
        }
        .r02SideNav {
          position: sticky;
          top: 18px;
          background: #fdfefe;
          border: 1px solid #e2e8f0;
          border-radius: 18px;
          padding: 16px;
          box-shadow: 0 12px 30px rgba(15, 23, 42, 0.06);
        }
        .r02SideNavTitle {
          display: block;
          font-size: 11px;
          text-transform: uppercase;
          letter-spacing: 0.08em;
          font-weight: 850;
          color: #94a3b8;
          margin-bottom: 10px;
        }
        .r02SideNavList {
          list-style: none;
          margin: 0;
          padding: 0;
          display: flex;
          flex-direction: column;
          gap: 2px;
          max-height: 70vh;
          overflow-y: auto;
        }
        .r02SideNavLink {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding: 8px 10px;
          border-radius: 10px;
          text-decoration: none;
          color: #334155;
          font-size: 13px;
          font-weight: 700;
        }
        .r02SideNavLink:hover {
          background: #eef6f2;
          color: #0b5c4a;
        }
        .r02SideNavLinkWarning {
          color: #92400e;
        }
        .r02SideNavLinkWarning:hover {
          background: #fef3c7;
        }
        .r02SideNavCount {
          color: #94a3b8;
          font-size: 11px;
          font-weight: 800;
        }
        .r02Tree {
          max-width: 900px;
          margin: 0;
          display: flex;
          flex-direction: column;
          gap: 14px;
          min-width: 0;
        }
        .r02Empty {
          text-align: center;
          color: #64748b;
        }
        .r02MacroGroup {
          background: #fdfefe;
          border: 1px solid #e2e8f0;
          border-radius: 20px;
          box-shadow: 0 12px 30px rgba(15, 23, 42, 0.06);
          overflow: hidden;
          scroll-margin-top: 18px;
        }
        .r02MacroGroupWarning {
          border-color: #fde68a;
          background: #fffbeb;
        }
        .r02MacroHeader {
          width: 100%;
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 16px 20px;
          background: transparent;
          border: 0;
          cursor: pointer;
          font: inherit;
          text-align: left;
        }
        .r02MacroHeaderStatic {
          cursor: default;
        }
        .r02MacroName {
          flex: 1;
          font-size: 17px;
          font-weight: 900;
          letter-spacing: -0.01em;
        }
        .r02MacroCount {
          padding: 3px 10px;
          border-radius: 999px;
          background: #e3f5f0;
          color: #0b5c4a;
          font-size: 12px;
          font-weight: 850;
        }
        .r02MacroChevron {
          color: #0f7a63;
          font-size: 14px;
        }
        .r02Categories {
          padding: 0 20px 18px;
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .r02Category {
          background: #f8fafc;
          border: 1px solid #eef2f7;
          border-radius: 14px;
          overflow: hidden;
        }
        .r02CategoryHeader {
          width: 100%;
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 10px 14px;
          background: transparent;
          border: 0;
          cursor: pointer;
          font: inherit;
          text-align: left;
        }
        .r02CategoryHeader:hover {
          background: #eef6f2;
        }
        .r02CategoryHeaderStatic {
          cursor: default;
        }
        .r02CategoryHeaderStatic:hover {
          background: transparent;
        }
        .r02CategoryName {
          flex: 1;
          font-size: 13px;
          text-transform: uppercase;
          letter-spacing: 0.06em;
          color: #334155;
          font-weight: 800;
        }
        .r02CategoryCount {
          color: #94a3b8;
          font-weight: 700;
          font-size: 12px;
        }
        .r02CategoryChevron {
          color: #0f7a63;
          font-size: 12px;
        }
        .r02BookList {
          list-style: none;
          margin: 0;
          padding: 4px 14px 12px;
          display: flex;
          flex-direction: column;
          gap: 4px;
        }
        .r02BookItem {
          display: flex;
          flex-wrap: wrap;
          align-items: baseline;
          gap: 8px;
          padding: 8px 12px;
          border-radius: 12px;
        }
        .r02BookItem:hover {
          background: #f1f9f6;
        }
        .r02BookTitle {
          font-weight: 800;
        }
        .r02BookAuthor {
          color: #64748b;
          font-size: 13px;
        }
        .r02BookYear {
          color: #94a3b8;
          font-size: 12px;
        }
        @media (max-width: 860px) {
          .r02Layout {
            grid-template-columns: 1fr;
          }
          .r02SideNav {
            position: static;
          }
          .r02SideNavList {
            flex-direction: row;
            flex-wrap: wrap;
            max-height: none;
            overflow: visible;
          }
          .r02SideNavLink {
            padding: 6px 10px;
            background: #f1f5f9;
          }
        }
      `}</style>
    </main>
  );
}
