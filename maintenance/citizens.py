import sqlite3
from pathlib import Path
from contextlib import closing

ROOT = Path(__file__).resolve().parents[1]
DB = ROOT / "miraverse.db"

TABLES = [
    "Characters",
    "GeneratedCitizens",
    "CharacterProfiles",
    "CharacterSpeciesProfiles",
    "MaidRegistry",
    "RetiredCharacters"
]

with closing(sqlite3.connect(
    DB.as_uri() + "?mode=ro", uri=True
)) as conn:

    print("=" * 65)
    print("MIRAVERSE CITIZEN AUDIT")
    print("=" * 65)

    for table in TABLES:

        print(f"\nTABLE: {table}")
        print("-" * 65)

        count = conn.execute(
            f'SELECT COUNT(*) FROM "{table}"'
        ).fetchone()[0]

        print("Total records:", count)

        columns = conn.execute(
            f'PRAGMA table_info("{table}")'
        ).fetchall()

        print(f"\n{'FIELD':30} {'TYPE':12} {'MISSING':>8}")

        for column in columns:
            name = column[1]
            datatype = column[2]
            field = '"' + name.replace('"', '""') + '"'

            missing = conn.execute(f"""
                SELECT COUNT(*)
                FROM "{table}"
                WHERE {field} IS NULL
                OR TRIM(CAST({field} AS TEXT)) = ''
            """).fetchone()[0]

            print(f"{name:30} {datatype:12} {missing:>8}")

    print("\nCITIZEN AUDIT COMPLETE")
