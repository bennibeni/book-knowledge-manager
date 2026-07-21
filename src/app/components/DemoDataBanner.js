"use client";

import { useState } from "react";

export default function DemoDataBanner({ command }) {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;

  return (
    <div className="demoBanner">
      <span className="demoBannerIcon" aria-hidden="true">
        📋
      </span>
      <span className="demoBannerText">
        Stai vedendo <strong>dati di esempio</strong> (percorsi fittizi tipo{" "}
        <code>C:/Users/Ben/Desktop/...</code>), inclusi nel progetto per
        mostrarti l&apos;app già funzionante. Per vedere i tuoi dati reali,
        lancia <code>{command}</code>.
      </span>
      <button
        type="button"
        className="demoBannerClose"
        onClick={() => setDismissed(true)}
        aria-label="Chiudi avviso"
      >
        ✕
      </button>

      <style jsx global>{`
        .demoBanner {
          max-width: 900px;
          margin: 0 auto 20px;
          display: flex;
          align-items: flex-start;
          gap: 10px;
          padding: 12px 16px;
          border-radius: 14px;
          background: #eef4fb;
          border: 1px solid #bfdbfe;
          color: #1e3a5f;
          font-size: 13px;
          line-height: 1.5;
        }
        .demoBannerIcon {
          font-size: 16px;
          flex-shrink: 0;
        }
        .demoBannerText {
          flex: 1;
        }
        .demoBannerText code {
          background: rgba(30, 58, 95, 0.1);
          padding: 1px 6px;
          border-radius: 5px;
          font-weight: 700;
        }
        .demoBannerClose {
          flex-shrink: 0;
          background: transparent;
          border: 0;
          color: #1e3a5f;
          font-size: 13px;
          cursor: pointer;
          padding: 2px 6px;
          border-radius: 6px;
        }
        .demoBannerClose:hover {
          background: rgba(30, 58, 95, 0.1);
        }
      `}</style>
    </div>
  );
}
