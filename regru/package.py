#!/usr/bin/env python3
"""Prepare the static preview or package the PHP edition for REG.RU."""

import argparse
from pathlib import Path
import re
import shutil
from tempfile import TemporaryDirectory
from zipfile import ZipFile, ZIP_DEFLATED


ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist"
REG = ROOT / "regru"
PRIVATE_FILES = ("album-data.php", "bootstrap.php", "config.example.php", "schema.sql")
PUBLIC_API = ("admin.php", "album.php", "photo.php")


def unpack_photos():
    """GitHub stores the imported WebP files in small sets for publication."""
    for path in sorted((ROOT / "photo-packs").glob("photos-*.zip")):
        with ZipFile(path) as archive:
            for entry in archive.infolist():
                if not re.fullmatch(r"new-\d+\.webp", entry.filename):
                    raise ValueError(f"Unexpected photo entry in {path.name}: {entry.filename}")
                with archive.open(entry) as photo, (DIST / "media" / entry.filename).open("wb") as target:
                    shutil.copyfileobj(photo, target)


def package(output):
    with TemporaryDirectory(dir=output.parent) as temp:
        target = Path(temp) / output.name
        with ZipFile(target, "w", ZIP_DEFLATED, compresslevel=6) as archive:
            for source in sorted(DIST.rglob("*")):
                relative = source.relative_to(DIST)
                if not source.is_file() or any(name.startswith(".") for name in relative.parts):
                    continue
                if relative == Path("index.html"):
                    html = source.read_text(encoding="utf-8")
                    html = html.replace("<head>", '<head>\n  <meta name="album-api" content="api/album.php">', 1)
                    archive.writestr("public/index.html", html)
                else:
                    archive.write(source, "public/" + relative.as_posix())
            for name in PUBLIC_API:
                archive.write(REG / "public/api" / name, "public/api/" + name)
            for name in PRIVATE_FILES:
                archive.write(REG / "private" / name, "private/" + name)
            archive.write(REG / "private/SETUP.md", "SETUP.md")
        with ZipFile(target) as archive:
            if archive.testzip() is not None:
                raise ValueError("The hosting archive failed its integrity check.")
        target.chmod(0o600)
        target.replace(output)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--pages", action="store_true", help="unpack photographs for GitHub Pages")
    mode.add_argument("--output", type=Path, help="write the REG.RU installation ZIP")
    arguments = parser.parse_args()
    unpack_photos()
    if not (DIST / "index.html").is_file() or not (DIST / "new-photos.js").is_file():
        raise FileNotFoundError("The album is missing index.html or new-photos.js.")
    if arguments.output:
        package(arguments.output.expanduser().resolve())


if __name__ == "__main__":
    main()
