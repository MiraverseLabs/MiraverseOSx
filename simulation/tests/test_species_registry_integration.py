"""Comprehensive verification tests for Meridion Species Registry integration."""
from __future__ import annotations

import json
import sqlite3
import sys
import unittest
from pathlib import Path

import numpy as np

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
SIM_DIR = REPO_ROOT / "simulation"
if str(SIM_DIR) not in sys.path:
    sys.path.insert(0, str(SIM_DIR))

import species_genetics

DB_PATH = REPO_ROOT / "miraverse.db"


class SpeciesRegistryIntegrationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.conn = sqlite3.connect(f"file:{DB_PATH}?mode=ro", uri=True)
        cls.conn.row_factory = sqlite3.Row

    @classmethod
    def tearDownClass(cls) -> None:
        cls.conn.close()

    def test_all_386_records_imported_with_exact_ids(self) -> None:
        total = self.conn.execute("SELECT COUNT(*) FROM Species").fetchone()[0]
        self.assertEqual(total, 386)
        ids = {r[0] for r in self.conn.execute("SELECT id FROM Species").fetchall()}
        self.assertEqual(len(ids), 386)
        for i in range(1, 387):
            self.assertIn(f"MR-{i:03d}", ids)

    def test_foreign_key_integrity_and_existing_data_preserved(self) -> None:
        fk_errors = self.conn.execute("PRAGMA foreign_key_check").fetchall()
        self.assertEqual(len(fk_errors), 0, f"Foreign key errors: {fk_errors}")
        self.assertGreaterEqual(self.conn.execute("SELECT COUNT(*) FROM Characters").fetchone()[0], 62)
        # Restored baseline: 141 permanent generated citizens. The 37 visitor
        # slots are capacity targets, not mandatory point-zero citizens.
        self.assertGreaterEqual(self.conn.execute("SELECT COUNT(*) FROM GeneratedCitizens").fetchone()[0], 141)
        self.assertGreaterEqual(self.conn.execute("SELECT COUNT(*) FROM MaidRegistry").fetchone()[0], 205)
        roster = """SELECT CharacterId, Maid FROM Characters
                    WHERE Kind='person' AND Status IN ('existing','document-only')
                    UNION ALL SELECT CharacterId, Maid FROM GeneratedCitizens WHERE Status='active'"""
        count, distinct_ids, distinct_maids, linked = self.conn.execute(f"""
            WITH roster AS ({roster})
            SELECT COUNT(*), COUNT(DISTINCT r.CharacterId), COUNT(DISTINCT r.Maid),
                   SUM(CASE WHEN m.Status='active' THEN 1 ELSE 0 END)
            FROM roster r LEFT JOIN MaidRegistry m ON r.Maid=m.Maid
        """).fetchone()
        self.assertGreaterEqual(count, 202)
        self.assertEqual((distinct_ids, distinct_maids, linked), (count, count, count))

    def test_taxonomic_separation_not_all_biological_species(self) -> None:
        bio_count = self.conn.execute("SELECT COUNT(*) FROM Species WHERE is_biological_species = 1").fetchone()[0]
        self.assertLess(bio_count, 386)
        self.assertEqual(self.conn.execute("SELECT COUNT(*) FROM AngelicChoirs").fetchone()[0], 9)
        self.assertEqual(self.conn.execute("SELECT COUNT(*) FROM WitchTraditions").fetchone()[0], 31)
        self.assertEqual(self.conn.execute("SELECT COUNT(*) FROM PractitionerTypes").fetchone()[0], 19)
        self.assertEqual(self.conn.execute("SELECT COUNT(*) FROM SupernaturalStatuses").fetchone()[0], 4)
        self.assertEqual(self.conn.execute("SELECT COUNT(*) FROM Species WHERE classification_type = 'elemental_human'").fetchone()[0], 8)

    def test_canonical_worldbuilding_rules(self) -> None:
        # Elemental human lifespan
        frossian = self.conn.execute("SELECT lifespan, canon_status FROM Species WHERE id = 'MR-001'").fetchone()
        self.assertEqual(frossian["lifespan"], "Up to 200 years")
        self.assertEqual(frossian["canon_status"], "Established")

        # Witchcraft exclusive to Witchkind
        non_excl = self.conn.execute("SELECT COUNT(*) FROM WitchTraditions WHERE witchkind_exclusive != 1").fetchone()[0]
        self.assertEqual(non_excl, 0)

        # Warlock is a male practitioner, not biological species
        warlock = self.conn.execute("SELECT gender_restriction, is_biological_species FROM PractitionerTypes WHERE name = 'Warlock'").fetchone()
        self.assertEqual(warlock["gender_restriction"], "Male")
        self.assertEqual(warlock["is_biological_species"], 0)

        # Angelic choirs separate from ancestry
        choir_sep = self.conn.execute("SELECT COUNT(*) FROM AngelicChoirs WHERE separate_from_ancestry != 1").fetchone()[0]
        self.assertEqual(choir_sep, 0)

        # Supernatural statuses never auto-assigned
        auto_ok = self.conn.execute("SELECT COUNT(*) FROM SupernaturalStatuses WHERE auto_assign_allowed != 0").fetchone()[0]
        self.assertEqual(auto_ok, 0)

        # Nephele 5% pure Nether cap recorded (Nephelian = MR-153)
        neph = self.conn.execute("SELECT pure_nether_cap_pct FROM SpeciesInheritance WHERE species_id = 'MR-153'").fetchone()
        self.assertEqual(neph["pure_nether_cap_pct"], 5.0)

        # Provisional lore preserved as provisional
        prov = self.conn.execute("SELECT COUNT(*) FROM Species WHERE is_provisional = 1").fetchone()[0]
        est = self.conn.execute("SELECT COUNT(*) FROM Species WHERE is_provisional = 0").fetchone()[0]
        self.assertEqual(est, 17)
        self.assertEqual(prov, 369)

        # Pegasi transport-capable; dragons NOT domesticated
        pegasus = self.conn.execute(
            "SELECT w.transport_capable, s.affinity FROM WildlifePopulations w JOIN Species s ON s.id = w.species_id WHERE s.name = 'Pegasus'"
        ).fetchone()
        self.assertEqual(pegasus["transport_capable"], 1)
        dom_dragons = self.conn.execute(
            "SELECT COUNT(*) FROM WildlifePopulations w JOIN Species s ON s.id = w.species_id WHERE s.family_name = 'Draconic' AND w.domestication_status LIKE 'Domesticated%'"
        ).fetchone()[0]
        self.assertEqual(dom_dragons, 0)

    def test_offline_assets_extracted_and_no_base64_in_db(self) -> None:
        assets = self.conn.execute("SELECT asset_id, relative_path, file_size_bytes FROM SpeciesAssets").fetchall()
        self.assertGreaterEqual(len(assets), 35)
        for row in assets:
            self.assertFalse(row["relative_path"].startswith("data:"))
            self.assertGreater(row["file_size_bytes"], 1000)
            pub_file = REPO_ROOT / "frontend" / "public" / row["relative_path"].lstrip("/")
            self.assertTrue(pub_file.exists(), f"Missing extracted asset: {pub_file}")

    def test_genetics_generator_and_wildlife_summary(self) -> None:
        rng = np.random.default_rng(12345)
        # Check Northwake Frossian constraints & never auto-assign immortality/sainthood
        northwake_seen = 0
        for _ in range(40):
            prof = species_genetics.generate_citizen_genetics(self.conn, home_realm="Fross", rng=rng, age=28)
            self.assertEqual(prof["genetics"]["supernaturalStatuses"], [])
            if prof["regional_lineage"] == "Northwake":
                northwake_seen += 1
                self.assertNotIn("Brown", prof["genetics"]["appearance"]["eyeColor"])
                self.assertNotIn("Black", prof["genetics"]["appearance"]["hairColor"])
        self.assertGreater(northwake_seen, 0)

        # Check Nephele 5% pure Nether cap over 400 samples + subspecies_id population for regional_subspecies
        pure_count = 0
        subspecies_populated = 0
        for _ in range(400):
            prof = species_genetics.generate_citizen_genetics(self.conn, home_realm="Nephele", rng=rng)
            if prof["genetics"]["pureNetherManifested"]:
                pure_count += 1
            if prof["genetics"]["classificationType"] == "regional_subspecies":
                self.assertEqual(prof["subspecies_id"], prof["species_id"])
                subspecies_populated += 1
        self.assertLess(pure_count / 400.0, 0.12)
        self.assertGreater(subspecies_populated, 0)

        # Check aggregated wildlife summary
        summary = species_genetics.list_wildlife_summary(DB_PATH)
        self.assertEqual(summary["count"], 172)
        self.assertGreater(len(summary["transportFauna"]), 0)

    def test_wildlife_migration_shifts_counts_without_creating_citizens(self) -> None:
        import shutil
        import tempfile

        with tempfile.TemporaryDirectory() as tmp:
            temp_db = Path(tmp) / "test_migration.db"
            shutil.copy2(DB_PATH, temp_db)
            conn = sqlite3.connect(temp_db)
            try:
                before_citizens = conn.execute("SELECT COUNT(*) FROM Characters").fetchone()[0]
                before_gen = conn.execute("SELECT COUNT(*) FROM GeneratedCitizens").fetchone()[0]
                row = conn.execute(
                    "SELECT species_id, realm, estimated_population FROM WildlifePopulations WHERE estimated_population >= 10 LIMIT 1"
                ).fetchone()
            finally:
                conn.close()
            self.assertIsNotNone(row)
            sp_id, from_realm, before_count = row
            to_realm = "Orynvell" if from_realm != "Orynvell" else "Fross"
            res = species_genetics.migrate_wildlife_population(
                temp_db,
                species_id=sp_id,
                from_realm=from_realm,
                to_realm=to_realm,
                count=5,
            )
            self.assertEqual(res["movedCount"], 5)
            conn = sqlite3.connect(temp_db)
            try:
                after_citizens = conn.execute("SELECT COUNT(*) FROM Characters").fetchone()[0]
                after_gen = conn.execute("SELECT COUNT(*) FROM GeneratedCitizens").fetchone()[0]
                after_from = conn.execute(
                    "SELECT estimated_population FROM WildlifePopulations WHERE species_id = ? AND realm = ?",
                    (sp_id, from_realm),
                ).fetchone()[0]
            finally:
                conn.close()
            self.assertEqual(after_citizens, before_citizens)
            self.assertEqual(after_gen, before_gen)
            self.assertEqual(after_from, before_count - 5)


if __name__ == "__main__":
    unittest.main()
