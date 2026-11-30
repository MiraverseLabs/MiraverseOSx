"""MiraverseOSx batch citizen restoration. Python standard library only.
Place in maintenance/ and run from the project root. See --help.
"""
import argparse
import csv
import json
import sqlite3
from collections import Counter, defaultdict
from contextlib import closing
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FIELDS = ('species_id', 'birthplace', 'primary_affinity', 'regional_lineage')
REVIEW_FIELDS = ('approve', 'character_id', 'name', 'home_realm', 'occupation',
                 'legacy_species', 'current_species_id', 'species_id',
                 'birthplace', 'primary_affinity', 'regional_lineage',
                 'suggestion_reason')
VIEW = '''CREATE VIEW MaidCitizenDirectory AS
SELECT m.Maid, m.RegionCode, m.Status AS RegistrationStatus,
       m.CharacterId AS StoredCharacterId,
       CASE WHEN m.Status = 'active' AND c.CharacterId IS NOT NULL
                  AND g.CharacterId IS NULL AND m.CharacterId = c.CharacterId
            THEN c.CharacterId
            WHEN m.Status = 'active' AND c.CharacterId IS NULL
                  AND g.CharacterId IS NOT NULL AND m.CharacterId IS NULL
            THEN g.CharacterId END AS ResolvedCharacterId,
       CASE WHEN m.Status != 'active' THEN m.Status
            WHEN c.CharacterId IS NOT NULL AND g.CharacterId IS NULL
                 AND m.CharacterId = c.CharacterId THEN 'original-linked'
            WHEN c.CharacterId IS NULL AND g.CharacterId IS NOT NULL
                 AND m.CharacterId IS NULL THEN 'generated-linked-by-maid'
            ELSE 'review-required' END AS LinkStatus,
       COALESCE(c.Name, g.Name) AS Name
FROM MaidRegistry m
LEFT JOIN Characters c ON c.Maid = m.Maid
LEFT JOIN GeneratedCitizens g ON g.Maid = m.Maid'''


def blank(value):
    return value is None or str(value).strip() == ''


def verify(conn):
    integrity = [r[0] for r in conn.execute('PRAGMA integrity_check')]
    violations = conn.execute('PRAGMA foreign_key_check').fetchall()
    if integrity != ['ok'] or violations:
        raise RuntimeError(f'Database validation failed: {integrity}; FK errors: {len(violations)}')
    for field in ('CharacterId', 'Maid'):
        duplicates = conn.execute(f'''SELECT {field}, COUNT(*) FROM (
            SELECT {field} FROM Characters UNION ALL
            SELECT {field} FROM GeneratedCitizens)
            WHERE {field} IS NOT NULL AND trim({field}) <> ''
            GROUP BY {field} HAVING COUNT(*) > 1''').fetchall()
        if duplicates:
            raise RuntimeError(f'Duplicate {field}: {list(map(tuple, duplicates))}')


def backup(conn, db, root):
    folder = root / 'backups'
    folder.mkdir(exist_ok=True)
    stamp = datetime.now().strftime('%Y-%m-%d %H-%M-%S-%f')
    target = folder / f'Miraverse before citizen restoration {stamp}.db'
    with closing(sqlite3.connect(target)) as dest:
        conn.backup(dest)
        if dest.execute('PRAGMA integrity_check').fetchall() != [('ok',)]:
            raise RuntimeError('Backup failed integrity check')
    print('Verified backup:', target)


def write_csv(path, fields, rows):
    with path.open('w', encoding='utf-8-sig', newline='') as f:
        writer = csv.DictWriter(f, fieldnames=fields, extrasaction='ignore')
        writer.writeheader()
        writer.writerows(rows)


def originals(conn):
    return list(conn.execute('''SELECT c.CharacterId, c.Name, c.Kind,
        c.HomeRealm, c.Occupation, s.* FROM Characters c
        LEFT JOIN CharacterSpeciesProfiles s ON c.CharacterId = s.character_id
        ORDER BY c.HomeRealm, c.Name'''))


def source_profiles(conn):
    evidence = defaultdict(list)
    for row in conn.execute("SELECT CharacterId, DataJson FROM CharacterProfiles WHERE Collection='defaultInputs'"):
        data = json.loads(row['DataJson'])
        if isinstance(data, dict):
            evidence[row['CharacterId']].append(data)
    return evidence


def single_value(records, key):
    values = {r[key].strip() for r in records if isinstance(r.get(key), str) and r[key].strip()}
    return next(iter(values)) if len(values) == 1 else ''


def fill(conn, cid, field, value):
    if field not in FIELDS or blank(value):
        return 0
    return conn.execute(f'''UPDATE CharacterSpeciesProfiles
        SET {field} = ?, updated_at = datetime('now')
        WHERE character_id = ? AND ({field} IS NULL OR trim({field}) = '')''',
        (value, cid)).rowcount


def recover(conn, catalog, evidence):
    changes = []
    for row in originals(conn):
        cid = row['CharacterId']
        if row['Kind'].lower() == 'companion' or row['character_id'] is None:
            continue
        records = evidence.get(cid, [])
        label = single_value(records, 'species')
        matches = [s for s in catalog if s['name'].casefold() == label.casefold()
                   and s['is_sapient'] and s['is_biological_species']]
        values = {'species_id': matches[0]['id'] if label and len(matches) == 1 else '',
                  'birthplace': single_value(records, 'place'),
                  'primary_affinity': single_value(records, 'affinity'),
                  'regional_lineage': single_value(records, 'ancestry')}
        for field, value in values.items():
            if fill(conn, cid, field, value):
                changes.append((cid, field, value))
    return changes


def apply_review(conn, path, catalog):
    allowed = {s['id'] for s in catalog if s['is_sapient'] and s['is_biological_species']}
    people = {r['CharacterId']: r for r in originals(conn)}
    changes, seen = [], set()
    with path.open(encoding='utf-8-sig', newline='') as f:
        reader = csv.DictReader(f)
        if not set(REVIEW_FIELDS).issubset(reader.fieldnames or []):
            raise ValueError('Review CSV is missing expected columns')
        for entry in reader:
            if (entry.get('approve') or '').strip().lower() not in ('yes', 'true', '1'):
                continue
            cid = entry['character_id'].strip()
            if cid in seen:
                raise ValueError(f'Duplicate approved character: {cid}')
            seen.add(cid)
            row = people.get(cid)
            if row is None or row['character_id'] is None or row['Kind'].lower() == 'companion':
                raise ValueError(f'Invalid approved character: {cid}')
            for field in FIELDS:
                value = (entry.get(field) or '').strip()
                if not value:
                    continue
                if field == 'species_id' and value not in allowed:
                    raise ValueError(f'{cid}: invalid biological species ID {value}')
                if not blank(row[field]) and str(row[field]) != value:
                    raise ValueError(f'{cid}: refusing to overwrite {field}; existing value differs')
                if fill(conn, cid, field, value):
                    changes.append((cid, field, value))
    return changes


def report(conn, root, catalog, evidence):
    folder = root / 'reports'
    folder.mkdir(exist_ok=True)
    stamp = datetime.now().strftime('%Y-%m-%d %H-%M-%S-%f')
    batch = folder / f'Citizen restoration {stamp}'
    batch.mkdir()
    base = {s['realm']: s for s in catalog if s['classification_type'] == 'elemental_human'
            and s['is_sapient'] and s['is_biological_species'] and s['is_playable_lineage']}
    rows = []
    for r in originals(conn):
        if r['Kind'].lower() == 'companion' or r['character_id'] is None:
            continue
        if all(not blank(r[f]) for f in FIELDS):
            continue
        label = single_value(evidence.get(r['CharacterId'], []), 'species')
        proposed = r['species_id'] or ''
        reason = 'Existing species; review missing personal fields only'
        if not proposed:
            if label:
                reason = 'Legacy label needs a registry mapping; no substitution made'
            elif r['HomeRealm'] in base:
                candidate = base[r['HomeRealm']]
                proposed = candidate['id']
                reason = f"Optional {candidate['name']} suggestion based on home realm only; not evidence of ancestry"
            else:
                reason = 'No suggested species'
        rows.append(dict(approve='', character_id=r['CharacterId'], name=r['Name'],
                         home_realm=r['HomeRealm'], occupation=r['Occupation'],
                         legacy_species=label, current_species_id=r['species_id'],
                         species_id=proposed, birthplace=r['birthplace'],
                         primary_affinity=r['primary_affinity'], regional_lineage=r['regional_lineage'],
                         suggestion_reason=reason))
    write_csv(batch / 'Citizen review.csv', REVIEW_FIELDS, rows)
    species_cols = ('id', 'name', 'realm', 'classification_type', 'affinity', 'canon_status',
                    'is_provisional', 'is_sapient', 'is_biological_species', 'is_playable_lineage')
    write_csv(batch / 'Species reference.csv', species_cols, map(dict, catalog))
    places = [dict(r) for r in conn.execute("SELECT Name, Description, DataJson FROM WorldRecords WHERE Domain='places' ORDER BY Name")]
    write_csv(batch / 'Place reference.csv', ('Name','Description','DataJson'), places)
    careers = [dict(r) for r in conn.execute('SELECT * FROM Careers ORDER BY name')]
    write_csv(batch / 'Career reference.csv', tuple(careers[0]) if careers else ('id','name'), careers)
    registry = [dict(r) for r in conn.execute('SELECT * FROM MaidCitizenDirectory ORDER BY Maid')]
    write_csv(batch / 'MAID connections.csv', tuple(registry[0]) if registry else ('Maid',), registry)
    # Export all occupations and statuses in one report, without inventing career mappings.
    occupations = [dict(r) for r in conn.execute('''SELECT Occupation, Source, Status, COUNT(*) AS Total FROM (
        SELECT Occupation, 'Original' AS Source, Status FROM Characters UNION ALL
        SELECT Occupation, 'Generated' AS Source, Status FROM GeneratedCitizens)
        GROUP BY Occupation, Source, Status ORDER BY Occupation, Source''')]
    write_csv(batch / 'Occupations.csv', ('Occupation','Source','Status','Total'), occupations)
    employers = [dict(r) for r in conn.execute("SELECT CharacterId,Name,Occupation,EmploymentStatus,Employer FROM GeneratedCitizens WHERE Employer IS NULL OR trim(Employer)='' ORDER BY Name")]
    write_csv(batch / 'Employer review.csv', ('CharacterId','Name','Occupation','EmploymentStatus','Employer'), employers)
    inventory = [dict(Table=r[0], Records=conn.execute('SELECT COUNT(*) FROM "'+r[0].replace('"','""')+'"').fetchone()[0])
                 for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")]
    write_csv(batch / 'Table inventory.csv', ('Table','Records'), inventory)
    conflicts = [dict(r) for r in conn.execute('''SELECT g.CharacterId,g.Name,g.SpeciesId,s.species_id,
        g.PrimaryAffinity,s.primary_affinity,g.RegionalLineage,s.regional_lineage, g.SubspeciesId,s.subspecies_id
        FROM GeneratedCitizens g LEFT JOIN CharacterSpeciesProfiles s ON g.CharacterId=s.character_id
        WHERE s.character_id IS NULL OR g.SpeciesId IS NOT s.species_id
        OR g.PrimaryAffinity IS NOT s.primary_affinity OR g.RegionalLineage IS NOT s.regional_lineage
        OR g.SubspeciesId IS NOT s.subspecies_id''')]
    write_csv(batch / 'Generated profile discrepancies.csv', ('CharacterId','Name','SpeciesId','species_id','PrimaryAffinity','primary_affinity','RegionalLineage','regional_lineage','SubspeciesId','subspecies_id'), conflicts)
    print('\nMAID connection summary:', dict(Counter(r['LinkStatus'] for r in registry)))
    print('Original characters needing review (excluding companions):', len(rows))
    print('Generated profile discrepancies:', len(conflicts))
    print('Generated citizens with blank employer:', len(employers))
    print('Reports:', batch)
    print('Review CSV:', batch / 'Citizen review.csv')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--db', type=Path, default=ROOT / 'miraverse.db')
    parser.add_argument('--apply-reviewed', type=Path, help='Apply approved rows from a prior Citizen review.csv')
    args = parser.parse_args()
    db = args.db.resolve()
    if not db.is_file():
        raise FileNotFoundError(db)
    root = db.parent
    with closing(sqlite3.connect(db.as_uri() + '?mode=rw', uri=True, timeout=30)) as conn:
        conn.row_factory = sqlite3.Row
        conn.execute('PRAGMA foreign_keys=ON')
        verify(conn)
        backup(conn, db, root)
        catalog = list(conn.execute('SELECT * FROM Species ORDER BY id'))
        evidence = source_profiles(conn)
        with conn:
            conn.execute('BEGIN IMMEDIATE')
            existing = conn.execute("SELECT type, sql FROM sqlite_master WHERE name='MaidCitizenDirectory'").fetchone()
            if existing is None:
                conn.execute(VIEW)
            elif existing['type'] != 'view' or existing['sql'].strip().rstrip(';') != VIEW.strip().rstrip(';'):
                raise RuntimeError('Existing MaidCitizenDirectory differs; refusing to overwrite')
            changes = recover(conn, catalog, evidence)
            if args.apply_reviewed:
                changes.extend(apply_review(conn, args.apply_reviewed, catalog))
            verify(conn)
        print('\nCommitted field changes:', len(changes))
        for cid, field, value in changes:
            print(f'  {cid}: {field} = {value}')
        print('Species registry count:', len(catalog))
        report(conn, root, catalog, evidence)
        print('\nCITIZEN RESTORATION COMPLETE')


if __name__ == '__main__':
    main()
