from __future__ import annotations

import argparse
import csv
import json
import os
import re
import subprocess
import zipfile
from collections import Counter
from datetime import date
from pathlib import Path
from typing import BinaryIO, TypeAlias

Row: TypeAlias = dict[str, str]

DESKTOP = Path.home() / "Desktop"
PROJECT_DIR = Path(__file__).resolve().parent.parent
OUT_DIR = PROJECT_DIR / "output"
# Cartella dati condivisa: src/app/data/, la stessa letta/scritta da
# classify_desktop_ebooks.py. Il collegamento tra i due script avviene
# tramite il campo "percorso" (percorso assoluto del file), presente
# identico in ebooks_classificati.json e in questo report.
APP_DATA_DIR = Path(__file__).resolve().parent.parent / "data"

# Come classify_desktop_ebooks.py: di default scansiona tutte le cartelle
# di ~/Desktop il cui nome inizia per "LIBRI" (stessa libreria principale).
# Puoi indicare una sottocartella diversa (relativa a ~/Desktop o percorso
# assoluto) per controllare, ad esempio, una cartella di sincronizzazione
# con un e-reader (es. "KOBO_VACANZE"), senza toccare il resto del codice.
BOOK_ROOT_PATTERNS = (re.compile(r"^LIBRI\b", re.I),)

CHECK_EXTENSIONS = {
    ".pdf",
    ".epub",
    ".zip",
    ".cbz",
    ".djvu",
    ".mobi",
    ".azw",
    ".azw3",
    ".rar",
    ".cbr",
    # Facoltativi: controllati solo se ffprobe è disponibile.
    ".mp3",
    ".flac",
    ".m4a",
    ".wav",
    ".ogg",
    ".mp4",
    ".mkv",
    ".avi",
}

SKIP_DIRS = {
    ".git",
    "node_modules",
    ".next",
    "dist",
    "build",
    "__pycache__",
}

PDF_HEADER_BYTES = 4096
PDF_TAIL_BYTES = 8192

OK = "OK"
NON_TROVATO = "NON_TROVATO"
ERRORE_LETTURA = "ERRORE_LETTURA"
CORROTTO = "CORROTTO"
SOSPETTO = "SOSPETTO"
NON_VERIFICATO = "NON_VERIFICATO"

PROBLEM_STATES = {NON_TROVATO, ERRORE_LETTURA, CORROTTO, SOSPETTO}


def windows_long_path(path: Path) -> str:
    """Restituisce un path robusto su Windows per nomi lunghi.

    Su Windows aggiunge il prefisso \\\\?\\ quando serve.
    """
    raw = str(path)
    if os.name != "nt":
        return raw
    if raw.startswith("\\\\?\\"):
        return raw
    absolute = str(path.resolve())
    if absolute.startswith("\\\\"):
        # UNC path: \\server\share -> \\?\UNC\server\share
        return "\\\\?\\UNC\\" + absolute.lstrip("\\")
    return "\\\\?\\" + absolute


def path_exists(path: Path) -> bool:
    try:
        if path.exists():
            return True
    except OSError:
        pass
    try:
        return os.path.exists(windows_long_path(path))
    except OSError:
        return False


def open_binary(path: Path) -> BinaryIO:
    return open(windows_long_path(path), "rb")


def is_book_root(path: Path) -> bool:
    return any(pattern.search(path.name) for pattern in BOOK_ROOT_PATTERNS)


def iter_files(target: Path | None = None) -> list[Path]:
    paths: list[Path] = []

    if target is not None:
        roots = [target]
    else:
        try:
            roots = [
                root
                for root in DESKTOP.iterdir()
                if root.is_dir() and is_book_root(root)
            ]
        except OSError:
            return paths

    for root in roots:
        if not root.is_dir():
            continue
        for dirpath, dirnames, filenames in os.walk(root):
            dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]
            for filename in filenames:
                path = Path(dirpath) / filename
                if path.suffix.lower() in CHECK_EXTENSIONS:
                    paths.append(path)
    return sorted(paths, key=lambda p: str(p).lower())


def safe_size(path: Path) -> int | None:
    try:
        return os.stat(windows_long_path(path), follow_symlinks=False).st_size
    except OSError:
        return None


def size_mb(path: Path) -> str:
    size = safe_size(path)
    if size is None:
        return ""
    return f"{size / 1024 / 1024:.2f}"


def check_pdf(path: Path) -> tuple[str, str, str]:
    """Controllo PDF leggero, senza pypdf.

    Non tenta riparazioni e non legge tutte le pagine. Intercetta solo problemi
    strutturali evidenti: file vuoto, header PDF mancante, EOF mancante,
    startxref/xref non rilevati.
    """
    size = safe_size(path)
    if size is None:
        return ERRORE_LETTURA, "Impossibile leggere la dimensione del file", ""
    if size == 0:
        return CORROTTO, "File vuoto", ""

    try:
        with open_binary(path) as handle:
            head = handle.read(PDF_HEADER_BYTES)
            handle.seek(max(size - PDF_TAIL_BYTES, 0))
            tail = handle.read(PDF_TAIL_BYTES)
    except OSError as exc:
        return ERRORE_LETTURA, "Impossibile aprire o leggere il file", str(exc)

    problems: list[str] = []
    if b"%PDF-" not in head:
        problems.append("header %PDF mancante")
    if b"%%EOF" not in tail:
        problems.append("marcatore %%EOF mancante")
    if b"startxref" not in tail:
        problems.append("startxref mancante")

    head_tail = head + tail
    if (
        b"xref" not in head_tail
        and b"/XRef" not in head_tail
        and b"/Type/XRef" not in head_tail
    ):
        problems.append("xref non rilevato")

    if not problems:
        return OK, "", ""

    severe = {"header %PDF mancante", "marcatore %%EOF mancante"}
    if any(problem in severe for problem in problems):
        return CORROTTO, "; ".join(problems), ""
    return SOSPETTO, "; ".join(problems), ""


def check_zip_based(path: Path) -> tuple[str, str, str]:
    try:
        with zipfile.ZipFile(windows_long_path(path)) as archive:
            bad_member = archive.testzip()
            if bad_member:
                return CORROTTO, f"Elemento corrotto nell'archivio: {bad_member}", ""

            if path.suffix.lower() == ".epub":
                names = set(archive.namelist())
                if "mimetype" not in names:
                    return SOSPETTO, "EPUB senza file mimetype", ""
                if not any(name.lower().endswith(".opf") for name in names):
                    return SOSPETTO, "EPUB senza file OPF", ""
        return OK, "", ""
    except zipfile.BadZipFile as exc:
        return CORROTTO, "Archivio ZIP/EPUB non leggibile", str(exc)
    except OSError as exc:
        return ERRORE_LETTURA, "Impossibile aprire o leggere il file", str(exc)


def check_rar_like(path: Path) -> tuple[str, str, str]:
    try:
        with open_binary(path) as handle:
            head = handle.read(16)
    except OSError as exc:
        return ERRORE_LETTURA, "Impossibile aprire o leggere il file", str(exc)

    if head.startswith(b"Rar!\x1a\x07"):
        return OK, "Controllo leggero: firma RAR valida", ""
    return SOSPETTO, "Firma RAR non rilevata", ""


def check_djvu(path: Path) -> tuple[str, str, str]:
    try:
        with open_binary(path) as handle:
            head = handle.read(16)
    except OSError as exc:
        return ERRORE_LETTURA, "Impossibile aprire o leggere il file", str(exc)

    if head.startswith(b"AT&TFORM") and b"DJV" in head:
        return OK, "", ""
    return SOSPETTO, "Header DJVU non riconosciuto", ""


def command_exists(command: str) -> bool:
    try:
        subprocess.run(
            [command, "-version"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            check=False,
            timeout=5,
        )
        return True
    except (OSError, subprocess.TimeoutExpired):
        return False


def check_media_with_ffprobe(path: Path) -> tuple[str, str, str]:
    if not command_exists("ffprobe"):
        return NON_VERIFICATO, "ffprobe non disponibile", ""

    try:
        result = subprocess.run(
            [
                "ffprobe",
                "-v",
                "error",
                "-show_format",
                "-show_streams",
                windows_long_path(path),
            ],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.PIPE,
            text=True,
            timeout=30,
            check=False,
        )
    except subprocess.TimeoutExpired as exc:
        return SOSPETTO, "ffprobe timeout", str(exc)
    except OSError as exc:
        return ERRORE_LETTURA, "Errore ffprobe", str(exc)

    if result.returncode == 0:
        return OK, "", ""
    return CORROTTO, "ffprobe ha restituito errore", result.stderr.strip()[:1000]


def check_file(path: Path) -> tuple[str, str, str]:
    if not path_exists(path):
        return NON_TROVATO, "Il file non esiste nel percorso indicato", ""

    ext = path.suffix.lower()
    if ext == ".pdf":
        return check_pdf(path)
    if ext in {".epub", ".zip", ".cbz"}:
        return check_zip_based(path)
    if ext in {".rar", ".cbr"}:
        return check_rar_like(path)
    if ext == ".djvu":
        return check_djvu(path)
    if ext in {".mp3", ".flac", ".m4a", ".wav", ".ogg", ".mp4", ".mkv", ".avi"}:
        return check_media_with_ffprobe(path)

    return NON_VERIFICATO, "Formato non gestito", ""


def make_row(path: Path, index: int) -> Row:
    exists = path_exists(path)
    status, reason, exception = check_file(path)
    try:
        relative_parent = str(path.parent.relative_to(DESKTOP))
    except ValueError:
        relative_parent = str(path.parent)

    return {
        "id_controllo": f"C{index:06d}",
        "stato_controllo": status,
        "esiste": "SI" if exists else "NO",
        "motivo": reason,
        "eccezione": exception,
        "formato": path.suffix.lower().lstrip(".").upper(),
        "dimensione_mb": size_mb(path),
        "nome_file": path.name,
        "sottocartella": relative_parent,
        "percorso": str(path),
    }


def write_csv(path: Path, rows: list[Row], fields: list[str]) -> None:
    with path.open("w", newline="", encoding="utf-8-sig") as handle:
        writer = csv.DictWriter(handle, fieldnames=fields, delimiter=";")
        writer.writeheader()
        writer.writerows(rows)


def write_json(path: Path, rows: list[Row]) -> None:
    with path.open("w", encoding="utf-8") as handle:
        json.dump(rows, handle, ensure_ascii=False, indent=2)
        handle.write("\n")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Controlla l'integrità dei file ebook/media presenti sul Desktop.",
    )
    parser.add_argument(
        "subdir",
        nargs="?",
        default=None,
        help=(
            "Sottocartella da controllare: nome relativo a ~/Desktop "
            "(es. 'KOBO_VACANZE') oppure percorso assoluto. Se omesso, "
            "controlla tutte le cartelle di ~/Desktop il cui nome inizia "
            "per 'LIBRI' (stessa selezione di classify_desktop_ebooks.py)."
        ),
    )
    return parser.parse_args()


def resolve_target(subdir: str | None) -> Path | None:
    if subdir is None:
        return None
    candidate = Path(subdir).expanduser()
    if not candidate.is_absolute():
        candidate = DESKTOP / candidate
    candidate = candidate.resolve()
    if not candidate.is_dir():
        raise SystemExit(f"Cartella non trovata: {candidate}")
    return candidate


def main() -> None:
    args = parse_args()
    target = resolve_target(args.subdir)
    OUT_DIR.mkdir(exist_ok=True)

    paths = iter_files(target)
    rows = [make_row(path, index) for index, path in enumerate(paths, start=1)]
    problematic = [row for row in rows if row["stato_controllo"] in PROBLEM_STATES]

    fields = [
        "id_controllo",
        "stato_controllo",
        "esiste",
        "motivo",
        "eccezione",
        "formato",
        "dimensione_mb",
        "nome_file",
        "sottocartella",
        "percorso",
    ]

    all_csv = OUT_DIR / "controllo_file_ebooks.csv"
    problems_csv = OUT_DIR / "file_ebooks_problematici.csv"
    problems_json = OUT_DIR / "file_ebooks_problematici.json"
    summary_txt = OUT_DIR / "riepilogo_controllo_file_ebooks.txt"

    write_csv(all_csv, rows, fields)
    write_csv(problems_csv, problematic, fields)
    write_json(problems_json, problematic)

    # Copia nella cartella dati condivisa (src/app/data/): contiene TUTTE le
    # righe (non solo quelle problematiche), così R04 può calcolare anche i
    # totali e incrociarle con ebooks_classificati.json tramite "percorso".
    APP_DATA_DIR.mkdir(parents=True, exist_ok=True)
    app_json_path = APP_DATA_DIR / "controllo_integrita.json"
    write_json(app_json_path, rows)

    by_status = Counter(row["stato_controllo"] for row in rows)
    by_format = Counter(row["formato"] for row in rows)
    by_exists = Counter(row["esiste"] for row in rows)

    with summary_txt.open("w", encoding="utf-8") as handle:
        handle.write(f"Data controllo: {date.today().isoformat()}\n")
        handle.write(f"Totale file controllati: {len(rows)}\n")
        handle.write(f"File problematici: {len(problematic)}\n\n")

        handle.write("Per stato controllo:\n")
        preferred_order = [
            OK,
            NON_TROVATO,
            CORROTTO,
            ERRORE_LETTURA,
            SOSPETTO,
            NON_VERIFICATO,
        ]
        for key in preferred_order:
            if key in by_status:
                handle.write(f"- {key}: {by_status[key]}\n")
        for key, count in sorted(by_status.items()):
            if key not in preferred_order:
                handle.write(f"- {key}: {count}\n")

        handle.write("\nEsistenza file:\n")
        for key, count in sorted(by_exists.items()):
            handle.write(f"- {key}: {count}\n")

        handle.write("\nPer formato:\n")
        for key, count in by_format.most_common():
            handle.write(f"- {key}: {count}\n")

        if problematic:
            handle.write("\nFile problematici:\n")
            for row in problematic[:200]:
                handle.write(
                    f"- {row['stato_controllo']} | esiste={row['esiste']} | "
                    f"{row['formato']} | {row['nome_file']} | {row['motivo']}"
                )
                if row["eccezione"]:
                    handle.write(f" | {row['eccezione'][:200]}")
                handle.write("\n")
            if len(problematic) > 200:
                handle.write(f"... altri {len(problematic) - 200} file nel CSV.\n")

    print(all_csv)
    print(problems_csv)
    print(problems_json)
    print(app_json_path)
    print(summary_txt)


if __name__ == "__main__":
    main()
