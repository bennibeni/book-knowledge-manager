"use client";

import Link from "next/link";
import { useState } from "react";
import { APPS } from "./apps-registry";

const COMMANDS = [
  {
    command: "npm install",
    label: "Installa le dipendenze",
    note: "Solo la prima volta (o dopo aver aggiornato package.json).",
  },
  {
    command: "npm run dev",
    label: "Avvia in sviluppo",
    note: "Su http://localhost:3000, con ricarica automatica ad ogni modifica.",
  },
  {
    command: "npm run classify-books",
    label: "Genera i dati dalla tua libreria",
    note: 'Scansiona ~/Desktop (cartelle "LIBRI*") e aggiorna ebooks_classificati.json.',
  },
  {
    command: 'npm run classify-books -- "LIBRI INFORMATICA"',
    label: "Aggiorna solo una cartella",
    note: "Aggiornamento incrementale: non ritocca il resto della libreria già indicizzata.",
  },
  {
    command: "npm run check-integrity",
    label: "Controlla file corrotti o mancanti",
    note: "Verifica PDF, EPUB e altri formati; risultati consultabili in R04.",
  },
  {
    command: 'npm run check-integrity -- "KOBO_VACANZE"',
    label: "Controlla una cartella specifica",
    note: 'Utile anche per cartelle fuori dalla libreria principale, come KOBO_VACANZE. Senza argomento controlla tutte le cartelle "LIBRI*".',
  },
  {
    command: "npm run extract-covers",
    label: "Estrai le copertine",
    note: "Solo EPUB per ora; salva le immagini e le rende visibili in R05.",
  },
  {
    command: "npm run extract-covers -- --forza",
    label: "Rielabora anche le copertine già estratte",
    note: 'Utile dopo un fix allo script. Nota il "--" prima di --forza: senza, npm lo interpreta come un suo flag e non lo passa allo script.',
  },
  {
    command: "npm run extract-covers -- --limite 20",
    label: "Elabora solo i primi N libri",
    note: "Utile per una prova rapida senza aspettare l'elaborazione dell'intera libreria.",
  },
  {
    command: "npm run sync-kobo",
    label: "Sincronizza KOBO_VACANZE (solo file nuovi)",
    note: "Copia gli EPUB della libreria in KOBO_VACANZE/LIBRI_IT, LIBRI_EN e LIBRI Smullyan, evitando duplicati già presenti in EX. Non tocca nulla di già esistente.",
  },
  {
    command: "npm run sync-kobo -- --rebuild",
    label: "Ricostruisci KOBO_VACANZE da zero",
    note: "Svuota e ripopola LIBRI_IT/LIBRI_EN/LIBRI Smullyan dalla libreria attuale (utile dopo aver ripulito duplicati). EX non viene mai toccata.",
  },
  {
    command: "npm run build && npm start",
    label: "Build di produzione",
    note: "Compila e avvia la versione ottimizzata (serve dopo ogni modifica se non usi npm run dev).",
  },
];

const POWERSHELL_COMMANDS = [
  {
    command: 'Get-Content "src\\app\\data\\ebooks_classificati.json"',
    label: "Vedi il contenuto di un file JSON",
    note: "Sostituisci il percorso per ispezionare copertine.json o controllo_integrita.json.",
  },
  {
    command:
      'Select-String -Path "src\\app\\R01\\classify_desktop_ebooks.py" -Pattern "Nome Autore"',
    label: "Cerca del testo dentro un file",
    note: "Utile per verificare se una regola è già presente (es. un autore in AUTHOR_RULES) prima di segnalare un bug.",
  },
  {
    command: 'Set-Content -Path "src\\app\\data\\copertine.json" -Value "[]"',
    label: "Svuota un file JSON (azzera i dati)",
    note: "Utile per ripartire da zero su un dataset senza toccare gli altri. Verifica sempre dopo con Get-Content.",
  },
  {
    command:
      '(Get-Content "src\\app\\data\\ebooks_classificati.json" | ConvertFrom-Json).Count',
    label: "Conta quanti libri ci sono in libreria",
    note: "PowerShell nativo, senza bisogno di Python.",
  },
  {
    command:
      '(Get-Content "src\\app\\data\\ebooks_classificati.json" | ConvertFrom-Json | Where-Object { $_.possibile_duplicato -eq "SI" }).Count',
    label: "Conta i possibili duplicati",
    note: 'Cambia la condizione (es. $_.stato -eq "Da verificare") per contare altri campi.',
  },
  {
    command:
      'Copy-Item "src\\app\\data\\ebooks_classificati.json" "src\\app\\data\\ebooks_classificati.backup.json"',
    label: "Fai un backup di un file prima di modificarlo",
    note: "Buona abitudine prima di svuotare o rielaborare dati importanti.",
  },
];

function CopyCommandButton({ command }) {
  const [copied, setCopied] = useState(false);

  async function handleClick() {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <button type="button" className="guideCopyButton" onClick={handleClick}>
      {copied ? "✓ Copiato" : "📋 Copia"}
    </button>
  );
}

export default function Home() {
  return (
    <main className="homeShell">
      <section className="homeHero">
        <p className="homeEyebrow">I miei strumenti</p>
        <h1>Le tue app, in un unico posto</h1>
        <p className="homeSubtitle">
          Ogni cartella <code>Rxx</code> del progetto è un&apos;applicazione
          indipendente. Scegline una per iniziare.
        </p>
      </section>

      <section className="homeGrid">
        {APPS.map((app) => (
          <Link key={app.id} href={app.path} className="homeCard">
            <span className="homeCardIcon" aria-hidden="true">
              {app.icon}
            </span>
            <span className="homeCardId">{app.id}</span>
            <h2>{app.title}</h2>
            <p>{app.description}</p>
            <span className="homeCardCta">Apri →</span>
          </Link>
        ))}
      </section>

      <section className="guideSection">
        <h2 className="guideTitle">Guida rapida al lancio</h2>
        <p className="guideSubtitle">
          Da terminale, nella cartella del progetto (dove sta{" "}
          <code>package.json</code>):
        </p>
        <div className="guideCallout">
          ⚠️ Per passare un&apos;opzione (es. <code>--forza</code>,{" "}
          <code>--limite</code>, un nome di cartella) a uno di questi script
          tramite <code>npm run</code>, serve sempre un <code>--</code> prima:{" "}
          <code>npm run extract-covers -- --forza</code>. Senza, npm interpreta
          l&apos;opzione come sua e non la passa allo script (a volte con un
          avviso, a volte in silenzio).
        </div>
        <ol className="guideList">
          {COMMANDS.map((item) => (
            <li className="guideItem" key={item.command}>
              <div className="guideItemHeader">
                <span className="guideLabel">{item.label}</span>
                <CopyCommandButton command={item.command} />
              </div>
              <code className="guideCommand">{item.command}</code>
              <p className="guideNote">{item.note}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="guideSection guideSectionAdvanced">
        <h2 className="guideTitle">🛠️ Comandi avanzati (PowerShell)</h2>
        <p className="guideSubtitle">
          Per ispezionare o modificare i file dati a mano, senza aprire Python.
          Utili soprattutto per debug e manutenzione.
        </p>
        <ol className="guideList">
          {POWERSHELL_COMMANDS.map((item) => (
            <li className="guideItem" key={item.command}>
              <div className="guideItemHeader">
                <span className="guideLabel">{item.label}</span>
                <CopyCommandButton command={item.command} />
              </div>
              <code className="guideCommand guideCommandLong">
                {item.command}
              </code>
              <p className="guideNote">{item.note}</p>
            </li>
          ))}
        </ol>
      </section>

      <style jsx global>{`
        .homeShell {
          min-height: calc(100vh - 60px);
          padding: 48px 28px;
          background: linear-gradient(
            160deg,
            #eafaf3 0%,
            #eaf1fb 45%,
            #fdf3e6 100%
          );
          font-family:
            Inter,
            ui-sans-serif,
            system-ui,
            -apple-system,
            BlinkMacSystemFont,
            "Segoe UI",
            sans-serif;
          color: #172033;
        }
        .homeHero {
          max-width: 720px;
          margin: 0 auto 40px;
          text-align: center;
        }
        .homeEyebrow {
          margin: 0 0 10px;
          text-transform: uppercase;
          letter-spacing: 0.16em;
          font-size: 12px;
          font-weight: 850;
          color: #0f7a63;
        }
        .homeHero h1 {
          margin: 0;
          font-size: clamp(30px, 5vw, 48px);
          letter-spacing: -0.04em;
        }
        .homeSubtitle {
          margin: 14px 0 0;
          color: #475569;
          font-size: 16px;
        }
        .homeSubtitle code {
          background: rgba(15, 122, 99, 0.12);
          color: #0b5c4a;
          padding: 2px 6px;
          border-radius: 6px;
          font-size: 14px;
        }
        .homeGrid {
          max-width: 960px;
          margin: 0 auto;
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
          gap: 18px;
        }
        .homeCard {
          display: flex;
          flex-direction: column;
          gap: 6px;
          padding: 22px;
          border-radius: 22px;
          background: white;
          border: 1px solid #e2e8f0;
          box-shadow: 0 16px 34px rgba(15, 23, 42, 0.08);
          text-decoration: none;
          color: inherit;
          transition:
            transform 0.15s ease,
            box-shadow 0.15s ease,
            border-color 0.15s ease;
        }
        .homeCard:hover {
          transform: translateY(-2px);
          border-color: #0f7a63;
          box-shadow: 0 20px 42px rgba(15, 122, 99, 0.18);
        }
        .homeCardIcon {
          font-size: 30px;
        }
        .homeCardId {
          font-size: 12px;
          font-weight: 850;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: #0f7a63;
        }
        .homeCard h2 {
          margin: 2px 0 0;
          font-size: 19px;
          letter-spacing: -0.01em;
        }
        .homeCard p {
          margin: 0;
          color: #64748b;
          font-size: 14px;
          line-height: 1.4;
        }
        .homeCardCta {
          margin-top: 10px;
          font-weight: 850;
          color: #0f7a63;
          font-size: 14px;
        }
        .guideSection {
          max-width: 720px;
          margin: 48px auto 0;
        }
        .guideTitle {
          margin: 0 0 6px;
          font-size: 22px;
          letter-spacing: -0.02em;
          text-align: center;
        }
        .guideSubtitle {
          margin: 0 0 20px;
          color: #64748b;
          font-size: 14px;
          text-align: center;
        }
        .guideSubtitle code {
          background: rgba(15, 122, 99, 0.1);
          color: #0b5c4a;
          padding: 1px 6px;
          border-radius: 5px;
        }
        .guideCallout {
          max-width: 640px;
          margin: 0 auto 20px;
          padding: 12px 16px;
          border-radius: 14px;
          background: #fffbeb;
          border: 1px solid #fde68a;
          color: #92400e;
          font-size: 13px;
          line-height: 1.6;
          text-align: center;
        }
        .guideCallout code {
          background: rgba(146, 64, 14, 0.1);
          color: #78350f;
          padding: 1px 6px;
          border-radius: 5px;
          font-weight: 700;
        }
        .guideList {
          list-style: none;
          margin: 0;
          padding: 0;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        .guideItem {
          background: #fdfefe;
          border: 1px solid #e2e8f0;
          border-radius: 16px;
          padding: 14px 16px;
          box-shadow: 0 10px 24px rgba(15, 23, 42, 0.05);
        }
        .guideItemHeader {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
        }
        .guideLabel {
          font-weight: 850;
          font-size: 14px;
        }
        .guideCopyButton {
          padding: 5px 11px;
          border-radius: 999px;
          border: 1px solid #e2e8f0;
          background: #f0faf6;
          color: #0b5c4a;
          font-size: 12px;
          font-weight: 800;
          cursor: pointer;
          white-space: nowrap;
        }
        .guideCopyButton:hover {
          background: #d9f2ea;
        }
        .guideCommand {
          display: block;
          margin-top: 8px;
          padding: 9px 12px;
          border-radius: 10px;
          background: #0f172a;
          color: #d1fae5;
          font-size: 13px;
          overflow-x: auto;
          white-space: pre;
        }
        .guideCommandLong {
          white-space: pre-wrap;
          word-break: break-word;
          font-size: 12px;
        }
        .guideSectionAdvanced {
          margin-top: 20px;
        }
        .guideSectionAdvanced .guideTitle {
          color: #334155;
        }
        .guideSectionAdvanced .guideCopyButton {
          background: #eef2f7;
          color: #334155;
        }
        .guideSectionAdvanced .guideCopyButton:hover {
          background: #e2e8f0;
        }
        .guideNote {
          margin: 8px 0 0;
          color: #64748b;
          font-size: 12.5px;
          line-height: 1.4;
        }
      `}</style>
    </main>
  );
}
