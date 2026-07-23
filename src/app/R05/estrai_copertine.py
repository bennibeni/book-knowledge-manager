from __future__ import annotations

import argparse
import hashlib
import json
import os
import posixpath
import re
from pathlib import Path
from typing import TypeAlias
from xml.etree import ElementTree
import zipfile

Row: TypeAlias = dict[str, object]


def windows_long_path(path: Path) -> str:
    """Restituisce un path robusto su Windows per nomi lunghi (> 260
    caratteri, il classico limite MAX_PATH): aggiunge il prefisso \\?\
    quando serve. Stesso meccanismo usato in check_corrupted_ebooks.py."""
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


def open_binary(path: Path):
    return open(windows_long_path(path), "rb")

# Cartella dati condivisa: src/app/data/, la stessa letta/scritta da tutti
# gli altri script. Qui lo script LEGGE ebooks_classificati.json come
# elenco dei libri da cui cercare le copertine (non scansiona il Desktop:
# usa direttamente il campo "percorso" già presente in ogni libro), e
# scrive copertine.json con il risultato.
APP_DATA_DIR = Path(__file__).resolve().parent.parent / "data"
LIBRARY_JSON = APP_DATA_DIR / "ebooks_classificati.json"
COVERS_JSON = APP_DATA_DIR / "copertine.json"

# Le immagini vanno in public/, l'unica cartella che Next.js serve come file
# statici via URL diretto (es. /covers/B000001.jpg).
ROOT_DIR = Path(__file__).resolve().parents[3]
COVERS_DIR = ROOT_DIR / "public" / "covers"

OK = "OK"
NON_TROVATA = "NON_TROVATA"
ERRORE = "ERRORE"

COMMON_COVER_NAMES = {"cover.jpg", "cover.jpeg", "cover.png", "cover.gif"}


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "Estrae le copertine incorporate negli EPUB elencati in "
            "ebooks_classificati.json (solo EPUB; i PDF non sono ancora "
            "supportati)."
        ),
    )
    parser.add_argument(
        "--forza",
        action="store_true",
        help="Rielabora anche i libri che hanno già una copertina estratta.",
    )
    parser.add_argument(
        "--limite",
        type=int,
        default=None,
        help="Numero massimo di libri da elaborare in questa esecuzione.",
    )
    return parser.parse_args()


def clean(value: object) -> str:
    return str(value or "").strip()


def load_library() -> list[Row]:
    if not LIBRARY_JSON.exists():
        raise SystemExit(
            f"Non trovo {LIBRARY_JSON}. Lancia prima classify_desktop_ebooks.py "
            "per generare la libreria."
        )
    with LIBRARY_JSON.open(encoding="utf-8") as handle:
        return json.load(handle)


def load_existing_covers() -> dict[str, Row]:
    if not COVERS_JSON.exists():
        return {}
    try:
        with COVERS_JSON.open(encoding="utf-8") as handle:
            data = json.load(handle)
    except (OSError, json.JSONDecodeError):
        return {}
    return {clean(row["id_libro"]): row for row in data if row.get("id_libro")}


def local_tag(element: ElementTree.Element) -> str:
    """Nome del tag XML senza namespace (es. '{...}manifest' -> 'manifest')."""
    tag = element.tag
    return tag.split("}", 1)[1] if "}" in tag else tag


def find_opf_path(archive: zipfile.ZipFile) -> str | None:
    try:
        container_xml = archive.read("META-INF/container.xml")
    except KeyError:
        return None
    try:
        root = ElementTree.fromstring(container_xml)
    except ElementTree.ParseError:
        return None
    for element in root.iter():
        if local_tag(element) == "rootfile":
            full_path = element.get("full-path")
            if full_path:
                return full_path
    return None


IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".gif", ".webp", ".svg", ".bmp"}


def looks_like_image(href: str, media_type: str) -> bool:
    if media_type.startswith("image/"):
        return True
    return Path(href).suffix.lower() in IMAGE_EXTENSIONS


def find_image_in_html_page(archive: zipfile.ZipFile, html_path: str) -> str | None:
    """Alcuni EPUB puntano la copertina a una pagina (x)html 'di frontespizio'
    invece che all'immagine stessa. Qui si cerca il primo <img>/<image> dentro
    quella pagina, e si risolve il suo percorso relativo alla pagina."""
    try:
        page = archive.read(html_path)
    except KeyError:
        return None
    try:
        root = ElementTree.fromstring(page)
    except ElementTree.ParseError:
        return None

    for element in root.iter():
        tag = local_tag(element)
        src = None
        if tag == "img":
            src = element.get("src")
        elif tag == "image":
            # SVG <image>, l'attributo href può avere namespace xlink.
            for key, value in element.attrib.items():
                if key.endswith("href"):
                    src = value
                    break
        if src:
            page_dir = posixpath.dirname(html_path)
            return posixpath.normpath(posixpath.join(page_dir, src))
    return None


def find_cover_href(archive: zipfile.ZipFile, opf_path: str, opf_xml: bytes) -> str | None:
    try:
        root = ElementTree.fromstring(opf_xml)
    except ElementTree.ParseError:
        return None

    manifest_items: dict[str, dict[str, str]] = {}
    cover_item_id: str | None = None
    first_image_href: str | None = None

    for element in root.iter():
        tag = local_tag(element)
        if tag == "item":
            item_id = element.get("id")
            href = element.get("href")
            media_type = element.get("media-type", "")
            properties = element.get("properties", "")
            if item_id and href:
                manifest_items[item_id] = {"href": href, "media_type": media_type}
                if "cover-image" in properties.split():
                    cover_item_id = item_id
                if first_image_href is None and media_type.startswith("image/"):
                    first_image_href = href
        elif tag == "meta" and element.get("name") == "cover":
            content = element.get("content")
            if content:
                cover_item_id = cover_item_id or content

    opf_dir = posixpath.dirname(opf_path) if opf_path else ""

    def resolve(rel_href: str) -> str:
        return posixpath.normpath(posixpath.join(opf_dir, rel_href))

    if cover_item_id and cover_item_id in manifest_items:
        candidate = manifest_items[cover_item_id]
        if looks_like_image(candidate["href"], candidate["media_type"]):
            return resolve(candidate["href"])

        # Il riferimento non è un'immagine (es. punta a una pagina xhtml di
        # frontespizio): proviamo a trovare l'immagine vera dentro quella
        # pagina, prima di arrenderci. find_image_in_html_page restituisce
        # già un percorso risolto rispetto alla radice dello zip.
        wrapper_path = resolve(candidate["href"])
        resolved = find_image_in_html_page(archive, wrapper_path)
        if resolved:
            return resolved

    # Euristica di ripiego: alcuni EPUB non dichiarano esplicitamente la
    # copertina. La prima immagine elencata nel manifest è spesso la
    # copertina (non garantito, ma un buon tentativo senza librerie esterne).
    if first_image_href:
        return resolve(first_image_href)

    return None


def extract_cover_bytes(path: Path) -> tuple[bytes, str] | None:
    try:
        with open_binary(path) as handle, zipfile.ZipFile(handle) as archive:
            opf_path = find_opf_path(archive)
            cover_path = None

            if opf_path:
                try:
                    cover_path = find_cover_href(archive, opf_path, archive.read(opf_path))
                except KeyError:
                    cover_path = None

            if cover_path and Path(cover_path).suffix.lower() in IMAGE_EXTENSIONS:
                try:
                    data = archive.read(cover_path)
                    ext = Path(cover_path).suffix.lstrip(".").lower() or "jpg"
                    return data, ext
                except KeyError:
                    pass

            # Ripiego finale: cerca un file con un nome convenzionale.
            for name in archive.namelist():
                if Path(name).name.lower() in COMMON_COVER_NAMES:
                    data = archive.read(name)
                    ext = Path(name).suffix.lstrip(".").lower() or "jpg"
                    return data, ext

        return None
    except (zipfile.BadZipFile, OSError):
        return None


TITLE_STOPWORDS = {
    "e",
    "o",
    "di",
    "il",
    "lo",
    "la",
    "i",
    "gli",
    "le",
    "un",
    "uno",
    "una",
    "a",
    "da",
    "in",
    "con",
    "su",
    "per",
    "tra",
    "fra",
    "the",
    "of",
    "and",
    "or",
    "to",
    "altri",
    "altre",
    "altro",
}


def normalized_title_words(title: str) -> set[str]:
    """Parole significative del titolo (>=4 lettere, senza stopword), per
    verificare se due titoli sono davvero collegati prima di fidarsi ciecamente
    di un hash di copertina identico (che può derivare da un'immagine
    placeholder generica condivisa da libri completamente diversi)."""
    normalized = re.sub(r"[^a-zà-ÿ0-9]+", " ", title.lower())
    return {
        word
        for word in normalized.split()
        if len(word) >= 4 and word not in TITLE_STOPWORDS
    }


def hash_group_titles_are_related(titles: list[str]) -> bool:
    """True se OGNI coppia di titoli nel gruppo condivide almeno una parola
    significativa. Un hash di copertina identico non basta da solo: due
    libri completamente diversi (es. due raccolte di enigmi di autori/temi
    diversi) possono condividere la stessa immagine placeholder generica.
    """
    word_sets = [normalized_title_words(t) for t in titles]
    for i in range(len(word_sets)):
        for j in range(i + 1, len(word_sets)):
            if not (word_sets[i] & word_sets[j]):
                return False
    return True


def flag_hash_duplicates_in_library(rows: list[Row], max_group_size: int = 4) -> tuple[int, int]:
    """Marca possibile_duplicato='SI' in ebooks_classificati.json per i
    libri la cui copertina estratta ha lo stesso hash MD5 di un altro
    libro E i cui titoli condividono almeno una parola significativa: prova
    quasi certa che siano la stessa identica edizione/file, anche quando
    titolo e autore sono scritti in modo troppo diverso per essere
    intercettati dal confronto testuale di classify_desktop_ebooks.py.

    Il controllo sui titoli è necessario perché un hash identico da solo
    NON garantisce che siano lo stesso libro: capita che libri diversi
    condividano una copertina placeholder generica (es. conversioni fatte
    dalla stessa fonte per titoli di nicchia senza copertina reale).

    Se lo stesso hash compare su troppi libri (più di max_group_size), è
    più probabile un'immagine placeholder generica riusata da un
    convertitore che una vera catena di duplicati: in quel caso il gruppo
    viene ignorato (segnalato ma non marcato), per evitare falsi positivi
    di massa.

    Restituisce (numero di libri marcati, numero di gruppi ignorati per
    dimensione sospetta o titoli non correlati).
    """
    hash_to_rows: dict[str, list[Row]] = {}
    for row in rows:
        md5 = clean(row.get("cover_md5"))
        book_id = clean(row.get("id_libro"))
        if md5 and book_id:
            hash_to_rows.setdefault(md5, []).append(row)

    duplicate_ids: set[str] = set()
    ignored_groups = 0
    for group_rows in hash_to_rows.values():
        if len(group_rows) < 2:
            continue
        if len(group_rows) > max_group_size:
            ignored_groups += 1
            continue
        titles = [clean(r.get("titolo")) for r in group_rows]
        if not hash_group_titles_are_related(titles):
            ignored_groups += 1
            continue
        duplicate_ids.update(clean(r.get("id_libro")) for r in group_rows)

    if not duplicate_ids or not LIBRARY_JSON.exists():
        return 0, ignored_groups

    with LIBRARY_JSON.open(encoding="utf-8") as handle:
        library = json.load(handle)

    updated = 0
    for book in library:
        if book.get("id") in duplicate_ids and book.get("possibile_duplicato") != "SI":
            book["possibile_duplicato"] = "SI"
            updated += 1

    if updated:
        with LIBRARY_JSON.open("w", encoding="utf-8") as handle:
            json.dump(library, handle, ensure_ascii=False, indent=2)
            handle.write("\n")

    return updated, ignored_groups


def main() -> None:
    args = parse_args()
    COVERS_DIR.mkdir(parents=True, exist_ok=True)
    APP_DATA_DIR.mkdir(parents=True, exist_ok=True)

    library = load_library()
    existing_covers = load_existing_covers()

    if args.limite is not None:
        library = library[: args.limite]

    rows: list[Row] = []

    for index, book in enumerate(library):
        book_id = clean(book.get("id")) or f"SENZA_ID_{index + 1}"
        titolo = clean(book.get("titolo"))
        percorso = clean(book.get("percorso"))

        previous = existing_covers.get(book_id)
        previous_file_exists = bool(
            previous
            and previous.get("stato") == OK
            and previous.get("cover_file")
            and (ROOT_DIR / "public" / clean(previous.get("cover_file"))).exists()
        )
        if previous and previous_file_exists and not args.forza:
            rows.append(previous)
            continue

        path = Path(percorso) if percorso else None

        if path is None or path.suffix.lower() != ".epub":
            rows.append(
                {
                    "id_libro": book_id,
                    "titolo": titolo,
                    "percorso": percorso,
                    "stato": NON_TROVATA,
                    "motivo": "Non è un EPUB (i PDF non sono ancora supportati)",
                    "cover_file": None,
                }
            )
            continue

        if not path_exists(path):
            rows.append(
                {
                    "id_libro": book_id,
                    "titolo": titolo,
                    "percorso": percorso,
                    "stato": ERRORE,
                    "motivo": "Il file non esiste più a questo percorso",
                    "cover_file": None,
                }
            )
            continue

        result = extract_cover_bytes(path)

        if result is None:
            rows.append(
                {
                    "id_libro": book_id,
                    "titolo": titolo,
                    "percorso": percorso,
                    "stato": NON_TROVATA,
                    "motivo": "Nessuna copertina rilevabile nell'EPUB",
                    "cover_file": None,
                }
            )
            continue

        data, ext = result
        cover_filename = f"{book_id}.{ext}"
        try:
            (COVERS_DIR / cover_filename).write_bytes(data)
        except OSError as exc:
            rows.append(
                {
                    "id_libro": book_id,
                    "titolo": titolo,
                    "percorso": percorso,
                    "stato": ERRORE,
                    "motivo": f"Impossibile scrivere il file di copertina: {exc}",
                    "cover_file": None,
                }
            )
            continue

        rows.append(
            {
                "id_libro": book_id,
                "titolo": titolo,
                "percorso": percorso,
                "stato": OK,
                "motivo": "",
                "cover_file": f"covers/{cover_filename}",
                "cover_md5": hashlib.md5(data).hexdigest(),
            }
        )

    with COVERS_JSON.open("w", encoding="utf-8") as handle:
        json.dump(rows, handle, ensure_ascii=False, indent=2)
        handle.write("\n")

    ok_count = sum(1 for row in rows if row["stato"] == OK)
    print(f"Copertine estratte: {ok_count}/{len(rows)}")
    print(COVERS_JSON)
    print(f"Immagini salvate in: {COVERS_DIR}")

    flagged, ignored_groups = flag_hash_duplicates_in_library(rows)
    if flagged:
        print(
            f"Contrassegnati {flagged} libri come possibile duplicato "
            "(stessa immagine di copertina, hash MD5 identico)."
        )
    if ignored_groups:
        print(
            f"Nota: {ignored_groups} gruppo/i di copertine identiche ignorati "
            "perché condivisi da troppi libri (probabile immagine placeholder "
            "generica, non un vero duplicato)."
        )


if __name__ == "__main__":
    main()
