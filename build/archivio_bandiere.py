"""Archivio permanente delle bandiere AI."""

import hashlib
import json
import os
import re
import tempfile
import unicodedata
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path

from PIL import Image


def chiave_archivio(nome, governo):
    nome = unicodedata.normalize("NFC", nome).translate(str.maketrans("’‘\x60´", chr(39)*4))
    governo = governo.strip().upper()
    if governo not in {"A", "C", "D", "E", "F", "G", "I", "M", "R"}:
        raise ValueError(f"Forma di governo non riconosciuta: {governo}")
    nome = " ".join(nome.lower().split())
    if not nome:
        raise ValueError("Nome dello stato mancante")
    return f"{nome}|{governo}"


def scrivi_atomico(file, bytes_):
    file.parent.mkdir(parents=True, exist_ok=True)
    fd, temp = tempfile.mkstemp(dir=file.parent, prefix=file.name + ".", suffix=".tmp")
    try:
        with os.fdopen(fd, "wb") as stream:
            stream.write(bytes_)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temp, file)
    finally:
        Path(temp).unlink(missing_ok=True)


class ArchivioBandiere:
    def __init__(self, percorso):
        self.radice = Path(percorso)
        self.indice = self.radice / "indice.json"

    def voci(self):
        if not self.indice.exists():
            return {}
        with self.indice.open(encoding="utf-8") as file:
            data = json.load(file)
        if data.get("versione") != 1 or not isinstance(data.get("bandiere"), dict):
            raise ValueError(f"Indice bandiere incompatibile: {self.indice}")
        return data["bandiere"]

    def cerca(self, nome, governo):
        record = self.voci().get(chiave_archivio(nome, governo))
        if not record:
            return None
        file = record.get("png", "")
        if not re.fullmatch(r"png/[0-9a-f]{64}\.png", file):
            raise ValueError(f"Percorso non valido nell’archivio: {file}")
        return record if (self.radice / file).is_file() else None

    @contextmanager
    def scrittura(self):
        # L'indice è riletto sotto lock per conservare anche scritture di processi concorrenti.
        self.radice.mkdir(parents=True, exist_ok=True)
        with (self.radice / "scrittura.lock").open("a+b") as lock:
            if os.name == "nt":
                import msvcrt
                lock.seek(0)
                msvcrt.locking(lock.fileno(), msvcrt.LK_LOCK, 1)
                try:
                    yield
                finally:
                    lock.seek(0)
                    msvcrt.locking(lock.fileno(), msvcrt.LK_UNLCK, 1)
            else:
                import fcntl
                fcntl.flock(lock.fileno(), fcntl.LOCK_EX)
                try:
                    yield
                finally:
                    fcntl.flock(lock.fileno(), fcntl.LOCK_UN)

    def conserva(self, nome, governo, scheda, sorgente):
        chiave = chiave_archivio(nome, governo)
        sorgente = Path(sorgente)
        with Image.open(sorgente) as immagine:
            if immagine.format != "PNG" or immagine.size != (1536, 1024):
                raise ValueError("È richiesto un PNG 1536 × 1024")
            immagine.verify()
        png = sorgente.read_bytes()
        target = f"png/{hashlib.sha256(png).hexdigest()}.png"
        with self.scrittura():
            voci = self.voci()
            if esiste := self.cerca(nome, governo):
                return esiste, False
            record = {"nome": nome, "governo": governo.strip().upper(), "png": target, "scheda": scheda,
                      "data": datetime.now(timezone.utc).isoformat(timespec="seconds")}
            if not (self.radice / target).exists():
                scrivi_atomico(self.radice / target, png)
            voci[chiave] = record
            indice = {"versione": 1, "bandiere": voci}
            scrivi_atomico(self.indice, (json.dumps(indice, ensure_ascii=False, indent=2, sort_keys=True)+"\n").encode("utf-8"))
            return record, True
