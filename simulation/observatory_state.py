"""Read the authoritative live-run pointer without creating a run or a database."""
from contextlib import closing
from pathlib import Path
import sqlite3


def live_pointer(database):
    path = Path(database).resolve()
    if not path.is_file():
        return None
    with closing(sqlite3.connect(path.as_uri() + "?mode=ro", uri=True, timeout=5)) as conn:
        tables = {r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('LivingWorldRealtime','LivingWorldRuns')")}
        if len(tables) != 2:
            return None
        row = conn.execute("SELECT r.RunId, r.Revision FROM LivingWorldRealtime l JOIN LivingWorldRuns r ON r.RunId=l.RunId WHERE l.Id=1").fetchone()
        return (str(row[0]), int(row[1])) if row else None
