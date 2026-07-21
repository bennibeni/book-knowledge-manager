// Registro centrale di tutte le app "Rxx" del progetto.
// Per aggiungere una nuova app:
//   1. crea la cartella src/app/R02/ (page.js + componente, come per R01)
//   2. aggiungi una voce qui sotto: appare automaticamente nel menu di
//      navigazione e nella home, senza altre modifiche.
export const APPS = [
  {
    id: "R01",
    path: "/R01",
    title: "Book Knowledge Manager",
    description: "Esplora, filtra e analizza la libreria ebook classificata.",
    icon: "📚",
  },
  {
    id: "R02",
    path: "/R02",
    title: "Libri per categoria",
    description: "Sfoglia la libreria organizzata per macro-categoria e categoria.",
    icon: "🗂️",
  },
  {
    id: "R03",
    path: "/R03",
    title: "Editor JSON",
    description: "Modifica, aggiungi o elimina libri direttamente nel JSON.",
    icon: "🛠️",
  },
  {
    id: "R04",
    path: "/R04",
    title: "Controllo integrità",
    description: "Trova file corrotti, sospetti o mancanti nella libreria.",
    icon: "🩺",
  },
  {
    id: "R05",
    path: "/R05",
    title: "Copertine",
    description: "Galleria delle copertine estratte dagli EPUB della libreria.",
    icon: "🖼️",
  },
  // { id: "R06", path: "/R06", title: "...", description: "...", icon: "🧩" },
];
