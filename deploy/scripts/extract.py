"""Validate a Linux release before copying regular files into a fresh directory."""
import shutil
import sys
import tarfile
from pathlib import Path, PurePosixPath

REQUIRED = {
    "frontend/dist/index.html",
    "backend/package.json",
    "backend/package-lock.json",
    "backend/src/server.js",
    "backend/src/app.js",
    "backend/node_modules/express/package.json",
}
ROOTS = ("frontend/dist/", "backend/src/", "backend/node_modules/")
DIRECTORIES = {"frontend", "frontend/dist", "backend", "backend/src", "backend/node_modules"}
MAX_BYTES = 256 * 1024 * 1024


def validate(archive):
    files = set()
    directories = set()
    seen = set()
    size = 0
    for entry in archive:
        name = entry.name
        parts = name.split("/")
        if (len(seen) >= 30000 or len(name) > 1024 or not name.isprintable()
                or "\\" in name or any(part in ("", ".", "..") for part in parts)):
            raise ValueError("Unsafe path or release too large")
        if name in seen or entry.type not in (tarfile.REGTYPE, tarfile.AREGTYPE, tarfile.DIRTYPE):
            raise ValueError("Duplicate, link or special file")
        seen.add(name)
        if entry.issparse() or entry.size < 0 or (entry.isdir() and entry.size):
            raise ValueError("Invalid entry size or sparse file")
        size += entry.size
        if size > MAX_BYTES:
            raise ValueError("Release exceeds unpacked size limit")
        if not (name.startswith(ROOTS) or name in REQUIRED or name in DIRECTORIES):
            raise ValueError("Unexpected release content")
        for part in parts:
            lower = part.lower()
            if (lower.startswith(".env") or lower in {".npmrc", ".git", "credentials", "secrets", "credentials.json"}
                    or lower.endswith((".pem", ".key", ".p12", ".pfx"))
                    or "serviceaccount" in lower.replace("-", "").replace("_", "")
                    or "firebase-adminsdk" in lower):
                raise ValueError("Forbidden configuration or credential filename")
        if entry.isdir():
            directories.add(name)
        else:
            if name in DIRECTORIES or (name in REQUIRED and not entry.size):
                raise ValueError("Invalid release structure")
            files.add(name)
        directories.update(str(parent) for parent in PurePosixPath(name).parents)
    if not REQUIRED <= files or files & directories:
        raise ValueError("Missing runtime files or conflicting paths")


def extract(source, destination):
    with tarfile.open(source, "r:gz") as archive:
        validate(archive)
        destination.mkdir()
        # Never restore archive ownership, permissions, links or device nodes.
        for entry in archive:
            if entry.isdir():
                continue
            target = destination / entry.name
            target.parent.mkdir(parents=True, exist_ok=True)
            with archive.extractfile(entry) as stream, target.open("xb") as output:
                shutil.copyfileobj(stream, output)


if __name__ == "__main__":
    extract(sys.argv[1], Path(sys.argv[2]))
