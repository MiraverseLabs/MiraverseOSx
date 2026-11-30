import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DB = ROOT / "miraverse.db"

if not DB.is_file():
    raise FileNotFoundError(DB)

with sqlite3.connect(DB.as_uri() + "?mode=ro", uri=True) as conn:
    print("=" * 60)
    print("MIRAVERSE DATABASE AUDIT")
    print("=" * 60)

    print("\nDatabase:", DB)
    print("Integrity:", conn.execute(
        "PRAGMA integrity_check"
    ).fetchone()[0])

    tables = conn.execute("""
        SELECT name
        FROM sqlite_master
        WHERE type = 'table'
        AND name NOT LIKE 'sqlite_%'
        ORDER BY name
    """).fetchall()

    print("\nTotal tables:", len(tables))
    print("\nTABLE INVENTORY\n")

    for (name,) in tables:
        identifier = '"' + name.replace('"', '""') + '"'
        count = conn.execute(
            f"SELECT COUNT(*) FROM {identifier}"
        ).fetchone()[0]

        print(f"{name:45} {count:>8}")

    violations = conn.execute(
        "PRAGMA foreign_key_check"
    ).fetchall()

    print("\nForeign key violations:", len(violations))
    print("\nAUDIT COMPLETE")
