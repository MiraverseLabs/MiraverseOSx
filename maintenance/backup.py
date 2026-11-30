import sqlite3
from pathlib import Path
from datetime import datetime
from contextlib import closing

ROOT = Path(__file__).resolve().parents[1]
DB = ROOT / "miraverse.db"

BACKUPS = ROOT / "backups"
BACKUPS.mkdir(exist_ok=True)

if not DB.is_file():
    raise FileNotFoundError(DB)

timestamp = datetime.now().strftime("%Y-%m-%d %H-%M-%S-%f")
destination = BACKUPS / f"Miraverse {timestamp}.db"

with closing(sqlite3.connect(
    DB.as_uri() + "?mode=ro", uri=True
)) as source:

    with closing(sqlite3.connect(destination)) as target:
        source.backup(target)

        integrity = target.execute(
            "PRAGMA integrity_check"
        ).fetchall()

print("=" * 60)
print("MIRAVERSE DATABASE BACKUP")
print("=" * 60)

print("Source:", DB)
print("Backup:", destination)
print("Integrity:", integrity)

if integrity == [("ok",)]:
    print("BACKUP SUCCESSFUL")
else:
    raise RuntimeError("Backup integrity check failed")
