"""Sincronizza KOBO_VACANZE/LIBRI_IT, LIBRI_EN e LIBRI Smullyan a partire
dalla libreria in ebooks_classificati.json.

Regola di selezione:
  - Solo file EPUB.
  - Cartella di provenienza "LIBRI Smullyan" -> va in KOBO_VACANZE/LIBRI Smullyan.
  - Cartelle di provenienza escluse (LIBRI ALGEBRA, LIBRI INFORMATICA) -> ignorate.
  - Tutto il resto si divide per lingua: Italiano -> LIBRI_IT, altro -> LIBRI_EN.

KOBO_VACANZE/EX non viene mai toccata: serve solo per capire cosa è già
coperto (per titolo), così non si reintroducono libri già presenti lì.

Uso, da qualunque cartella (i percorsi sono calcolati dalla posizione dello
script stesso), oppure con lo script npm dedicato dalla cartella del
progetto:

    python src/app/R06/sync_kobo_vacanze.py     # modalità incrementale:
                                                # aggiunge solo i file nuovi
    python src/app/R06/sync_kobo_vacanze.py --rebuild
                                                # svuota e ricrea da zero
                                                # LIBRI_IT / LIBRI_EN / LIBRI Smullyan
                                                # (EX non viene mai toccata)

    npm run sync-kobo
    npm run sync-kobo -- --rebuild
"""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
from pathlib import Path

DESKTOP = Path.home() / "Desktop"
KOBO_ROOT = DESKTOP / "KOBO_VACANZE"
EX_DIR = KOBO_ROOT / "EX"
IT_DIR = KOBO_ROOT / "LIBRI_IT"
EN_DIR = KOBO_ROOT / "LIBRI_EN"
SMULLYAN_DIR = KOBO_ROOT / "LIBRI Smullyan"

# Cartella dati condivisa: src/app/data/, la stessa letta/scritta da tutti
# gli altri script (classify_desktop_ebooks.py, check_corrupted_ebooks.py,
# estrai_copertine.py). Calcolata dalla posizione dello script stesso, così
# funziona a prescindere da dove lo lanci.
APP_DATA_DIR = Path(__file__).resolve().parent.parent / "data"


def windows_long_path(path: Path) -> str:
    """Restituisce un path robusto su Windows per nomi di file molto lunghi
    (i nomi stile Anna's Archive, con tutti i metadati nel filename,
    superano spesso il limite classico di 260 caratteri di Windows)."""
    raw = str(path)
    if os.name != "nt":
        return raw
    if raw.startswith("\\\\?\\"):
        return raw
    absolute = str(path.resolve())
    if absolute.startswith("\\\\"):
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


def copy_file_safe(source: Path, dest: Path) -> None:
    """Copia un file leggendo/scrivendo byte a byte con percorsi
    Windows-safe, invece di shutil.copy2 (che con nomi molto lunghi dà
    'FileNotFoundError: [WinError 3]')."""
    with open(windows_long_path(source), "rb") as src_handle:
        data = src_handle.read()
    with open(windows_long_path(dest), "wb") as dst_handle:
        dst_handle.write(data)
    try:
        shutil.copystat(windows_long_path(source), windows_long_path(dest))
    except OSError:
        pass  # non critico se i metadata (data modifica ecc.) non si copiano

LIBRARY_JSON = APP_DATA_DIR / "ebooks_classificati.json"

SMULLYAN_SOURCE_FOLDER = "LIBRI Smullyan"
EXCLUDED_SOURCE_FOLDERS = {"LIBRI ALGEBRA", "LIBRI INFORMATICA"}

STOPWORDS = {
    "e", "o", "di", "il", "lo", "la", "i", "gli", "le", "un", "uno", "una",
    "a", "da", "in", "con", "su", "per", "tra", "fra", "the", "of", "and",
    "or", "to", "an",
}

MIN_SHARED_WORDS_FOR_EX_MATCH = 2


def normalize_title_words(title: str) -> set[str]:
    normalized = re.sub(r"[^a-zà-ÿ0-9]+", " ", title.lower())
    return {
        word
        for word in normalized.split()
        if len(word) >= 4 and word not in STOPWORDS
    }


def raw_title_from_filename(filename: str) -> str:
    stem = Path(filename).stem
    if " -- " in stem:
        stem = stem.split(" -- ", 1)[0]
    return stem


def load_library() -> list[dict]:
    if not LIBRARY_JSON.exists():
        raise SystemExit(
            f"Non trovo {LIBRARY_JSON}. Lancia prima "
            "classify_desktop_ebooks.py per generare la libreria."
        )
    with LIBRARY_JSON.open(encoding="utf-8") as handle:
        return json.load(handle)


def collect_ex_word_sets() -> list[set[str]]:
    """Parole significative di ogni file già presente in EX (ricorsivamente,
    dato che EX ha sottocartelle per categoria). Usa os.walk invece di
    Path.rglob perché più affidabile con percorsi molto lunghi su Windows."""
    print(f"Cerco EX in: {EX_DIR}")
    if not path_exists(EX_DIR):
        print("ATTENZIONE: la cartella EX non è stata trovata a quel percorso!")
        return []

    word_sets = []
    total_files = 0
    files_without_words = 0
    for dirpath, _dirnames, filenames in os.walk(str(EX_DIR)):
        for filename in filenames:
            total_files += 1
            words = normalize_title_words(raw_title_from_filename(filename))
            if words:
                word_sets.append(words)
            else:
                files_without_words += 1
    print(
        f"EX: {total_files} file trovati sul disco, "
        f"{len(word_sets)} con parole utili estratte, "
        f"{files_without_words} senza parole utilizzabili dal nome file."
    )
    return word_sets


def already_covered_by_ex(title_words: set[str], ex_word_sets: list[set[str]]) -> bool:
    for ex_words in ex_word_sets:
        if len(title_words & ex_words) >= MIN_SHARED_WORDS_FOR_EX_MATCH:
            return True
    return False


def clear_directory_files(directory: Path) -> int:
    """Rimuove solo i FILE dentro directory (non le sottocartelle stesse,
    così se in futuro LIBRI_IT/LIBRI_EN avranno sotto-organizzazione non
    viene distrutta). Non tocca mai EX."""
    if directory == EX_DIR:
        raise RuntimeError("Sicurezza: non si tocca mai la cartella EX.")
    if not path_exists(directory):
        return 0
    removed = 0
    for dirpath, _dirnames, filenames in os.walk(str(directory)):
        for filename in filenames:
            file_path = Path(dirpath) / filename
            try:
                os.remove(windows_long_path(file_path))
                removed += 1
            except OSError:
                pass
    return removed


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Sincronizza KOBO_VACANZE/LIBRI_IT, LIBRI_EN e LIBRI Smullyan.",
    )
    parser.add_argument(
        "--rebuild",
        action="store_true",
        help=(
            "Svuota e ricrea da zero LIBRI_IT, LIBRI_EN e LIBRI Smullyan "
            "in base alla libreria attuale. EX non viene mai toccata."
        ),
    )
    args = parser.parse_args()

    library = load_library()
    ex_word_sets = collect_ex_word_sets()
    print(f"Libreria caricata: {len(library)} libri. File già in EX: {len(ex_word_sets)}.")

    for directory in (IT_DIR, EN_DIR, SMULLYAN_DIR):
        directory.mkdir(parents=True, exist_ok=True)

    if args.rebuild:
        removed = 0
        for directory in (IT_DIR, EN_DIR, SMULLYAN_DIR):
            removed += clear_directory_files(directory)
        print(f"Modalità --rebuild: rimossi {removed} file da LIBRI_IT/LIBRI_EN/LIBRI Smullyan.")

    stats = {
        "copiati_it": 0,
        "copiati_en": 0,
        "copiati_smullyan": 0,
        "esclusi_cartella": 0,
        "gia_in_ex": 0,
        "gia_presenti": 0,
        "non_epub": 0,
        "file_mancante": 0,
    }

    for book in library:
        if str(book.get("formato", "")).upper() != "EPUB":
            stats["non_epub"] += 1
            continue

        percorso = Path(book.get("percorso", ""))
        if not path_exists(percorso):
            stats["file_mancante"] += 1
            continue

        source_folder = book.get("cartella_principale", "")

        if source_folder == SMULLYAN_SOURCE_FOLDER:
            dest_dir = SMULLYAN_DIR
            dest_key = "copiati_smullyan"
        elif source_folder in EXCLUDED_SOURCE_FOLDERS:
            stats["esclusi_cartella"] += 1
            continue
        else:
            lingua = book.get("lingua", "")
            if lingua == "Italiano":
                dest_dir = IT_DIR
                dest_key = "copiati_it"
            else:
                dest_dir = EN_DIR
                dest_key = "copiati_en"

        title_words = normalize_title_words(book.get("titolo", ""))
        if title_words and already_covered_by_ex(title_words, ex_word_sets):
            stats["gia_in_ex"] += 1
            continue

        dest_path = dest_dir / percorso.name
        if path_exists(dest_path):
            stats["gia_presenti"] += 1
            continue

        try:
            copy_file_safe(percorso, dest_path)
        except OSError as exc:
            print(f"Errore copiando {percorso.name!r}: {exc}")
            continue
        stats[dest_key] += 1

    print("\n--- Riepilogo ---")
    print(f"Copiati in LIBRI_IT: {stats['copiati_it']}")
    print(f"Copiati in LIBRI_EN: {stats['copiati_en']}")
    print(f"Copiati in LIBRI Smullyan: {stats['copiati_smullyan']}")
    print(f"Saltati (già coperti da EX): {stats['gia_in_ex']}")
    print(f"Saltati (già presenti a destinazione): {stats['gia_presenti']}")
    print(f"Esclusi (cartella LIBRI ALGEBRA/LIBRI INFORMATICA): {stats['esclusi_cartella']}")
    print(f"Ignorati (non EPUB): {stats['non_epub']}")
    if stats["file_mancante"]:
        print(f"Attenzione: {stats['file_mancante']} file nel JSON non trovati su disco.")


if __name__ == "__main__":
    main()
