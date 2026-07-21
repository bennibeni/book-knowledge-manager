"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { APPS } from "../apps-registry";

export default function AppNav() {
  const pathname = usePathname();

  return (
    <nav className="appNav">
      <Link href="/" className="appNavBrand">
        <span className="appNavBrandIcon" aria-hidden="true">
          🗂️
        </span>
        I miei strumenti
      </Link>
      <div className="appNavLinks">
        {APPS.map((app) => {
          const active = pathname?.startsWith(app.path);
          return (
            <Link
              key={app.id}
              href={app.path}
              className={active ? "appNavLink active" : "appNavLink"}
            >
              <span aria-hidden="true">{app.icon}</span>
              {app.id}
            </Link>
          );
        })}
      </div>
      <style jsx global>{`
        .appNav {
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 12px;
          padding: 14px 28px;
          background: linear-gradient(120deg, #0b1420, #12293a 55%, #0f5c49);
          color: white;
        }
        .appNavBrand {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          color: white;
          font-weight: 900;
          font-size: 14px;
          text-decoration: none;
          letter-spacing: -0.01em;
        }
        .appNavBrandIcon {
          font-size: 16px;
        }
        .appNavLinks {
          display: flex;
          gap: 8px;
          flex-wrap: wrap;
        }
        .appNavLink {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 7px 13px;
          border-radius: 999px;
          font-size: 13px;
          font-weight: 800;
          color: #d7e6e2;
          text-decoration: none;
          background: rgba(255, 255, 255, 0.08);
          border: 1px solid rgba(255, 255, 255, 0.14);
        }
        .appNavLink:hover {
          background: rgba(255, 255, 255, 0.16);
          color: white;
        }
        .appNavLink.active {
          background: #0f7a63;
          color: white;
          border-color: #0f7a63;
        }
      `}</style>
    </nav>
  );
}
