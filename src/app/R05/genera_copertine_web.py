from __future__ import annotations

import argparse
from pathlib import Path

try:
    from PIL import Image
except ImportError as exc:  # pragma: no cover
    raise SystemExit(
        "Manca la libreria Pillow. Installala con:\n"
        "  py -3.13 -m pip install Pillow --break-system-packages\n"
        "(oppure semplicemente: pip install Pillow)"
    ) from exc

# Risoluzione dinamica (non un accesso diretto Image.LANCZOS / Image.Resampling.LANCZOS)
# per evitare falsi allarmi di Pylance sui type stub di Pillow, che variano tra versioni:
# in Pillow >= 9.1 LANCZOS vive in Image.Resampling, prima stava direttamente in Image.
RESAMPLE_LANCZOS = getattr(getattr(Image, "Resampling", Image), "LANCZOS")


# Legge le copertine a piena risoluzione da public/covers/ (locale, mai
# pushata su GitHub: vedi .gitignore) e genera una versione compressa in
# public/covers-web/, l'unica pensata per essere committata e servita
# online. Il resto dell'app (R05) sceglie in automatico quale delle due
# usare a runtime: covers-web se esiste, altrimenti covers/ (comportamento
# in R05/page.js, non in questo script).
ROOT_DIR = Path(__file__).resolve().parents[3]
COVERS_DIR = ROOT_DIR / "public" / "covers"
COVERS_WEB_DIR = ROOT_DIR / "public" / "covers-web"

# 360px di larghezza massima è più che sufficiente per la griglia (celle di
# ~150-220px) e per la modale (160px): a schermi retina resta comunque
# nitido, e il peso per immagine scende tipicamente a 15-35 KB contro le
# centinaia di KB dell'originale estratto dall'EPUB.
MAX_WIDTH = 360
JPEG_QUALITY = 72


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "Genera thumbnail compresse (JPEG, max 360px di larghezza) delle "
            "copertine in public/covers/, da committare in public/covers-web/ "
            "per l'uso online (Vercel)."
        ),
    )
    parser.add_argument(
        "--forza",
        action="store_true",
        help="Rigenera anche le thumbnail già presenti e aggiornate.",
    )
    return parser.parse_args()


def needs_rebuild(source: Path, dest: Path, forza: bool) -> bool:
    if forza or not dest.exists():
        return True
    return source.stat().st_mtime > dest.stat().st_mtime


def main() -> None:
    args = parse_args()

    if not COVERS_DIR.exists():
        print(
            f"Cartella non trovata: {COVERS_DIR}\n"
            "Esegui prima `npm run extract-covers`."
        )
        return

    COVERS_WEB_DIR.mkdir(parents=True, exist_ok=True)

    sources = sorted(
        p for p in COVERS_DIR.iterdir() if p.is_file() and p.name != ".gitkeep"
    )
    if not sources:
        print(f"Nessuna copertina trovata in {COVERS_DIR}.")
        return

    totale_originale = 0
    totale_web = 0
    creati = 0
    saltati = 0
    errori = 0

    for source in sources:
        dest = COVERS_WEB_DIR / f"{source.stem}.jpg"
        totale_originale += source.stat().st_size

        if not needs_rebuild(source, dest, args.forza):
            saltati += 1
            totale_web += dest.stat().st_size
            continue

        try:
            with Image.open(source) as img:
                img = img.convert("RGB")
                if img.width > MAX_WIDTH:
                    ratio = MAX_WIDTH / img.width
                    new_size = (MAX_WIDTH, max(1, round(img.height * ratio)))
                    img = img.resize(new_size, RESAMPLE_LANCZOS)
                img.save(dest, "JPEG", quality=JPEG_QUALITY, optimize=True)
        except Exception as exc:
            errori += 1
            print(f"Errore su {source.name}: {exc}")
            continue

        creati += 1
        totale_web += dest.stat().st_size

    print()
    print("=== Riepilogo generazione thumbnail ===")
    print(f"Copertine originali:  {len(sources)} ({totale_originale / 1_048_576:.1f} MB)")
    print(f"Thumbnail generate:   {creati}")
    print(f"Già aggiornate:       {saltati}")
    print(f"Errori:               {errori}")
    print(f"Peso totale covers-web/: {totale_web / 1_048_576:.1f} MB")
    print()
    print("Prossimo passo: committa e pusha public/covers-web/")


if __name__ == "__main__":
    main()
