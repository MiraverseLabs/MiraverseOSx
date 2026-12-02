import sqlite3
import tempfile
import unittest
from pathlib import Path
from contextlib import closing
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from observatory_state import live_pointer


class ObservatoryPointerTests(unittest.TestCase):
    def test_missing_db_is_not_created(self):
        with tempfile.TemporaryDirectory() as folder:
            p=Path(folder)/'missing.db'
            self.assertIsNone(live_pointer(p))
            self.assertFalse(p.exists())

    def test_pointer_tracks_revision_and_reset(self):
        with tempfile.TemporaryDirectory() as folder:
            p=Path(folder)/'world.db'
            with closing(sqlite3.connect(p)) as c:
                self.assertIsNone(live_pointer(p))
                c.executescript("CREATE TABLE LivingWorldRuns(RunId TEXT PRIMARY KEY, Revision INTEGER); CREATE TABLE LivingWorldRealtime(Id INTEGER PRIMARY KEY, RunId TEXT); INSERT INTO LivingWorldRuns VALUES ('old', 3), ('new', 0);")
                self.assertIsNone(live_pointer(p))
                c.execute("INSERT INTO LivingWorldRealtime VALUES(1,'old')"); c.commit()
                self.assertEqual(live_pointer(p),('old',3))
                c.execute("UPDATE LivingWorldRuns SET Revision=4 WHERE RunId='old'"); c.commit()
                self.assertEqual(live_pointer(p),('old',4))
                c.execute("UPDATE LivingWorldRealtime SET RunId='new' WHERE Id=1"); c.commit()
                self.assertEqual(live_pointer(p),('new',0))
                c.execute("UPDATE LivingWorldRealtime SET RunId='missing' WHERE Id=1"); c.commit()
                self.assertIsNone(live_pointer(p))

    def test_experiment_current_realm_round_trips_without_affecting_other_run(self):
        from population import PopulationModel
        from test_living_world import _citizens
        with tempfile.TemporaryDirectory() as folder:
            db = Path(folder) / "runs.db"
            first = PopulationModel(database=db, characters=_citizens())
            second = PopulationModel(database=db, characters=_citizens())
            a = next(c for c in first.agents if c.character_id == "TEST-ADA")
            previous = a.realm
            a.realm = "Fross" if previous != "Fross" else "Kaji"
            first.save()
            reload_first = PopulationModel(database=db, run_id=first.run_id, characters=_citizens())
            reload_second = PopulationModel(database=db, run_id=second.run_id, characters=_citizens())
            self.assertEqual(next(c for c in reload_first.agents if c.character_id == "TEST-ADA").realm, a.realm)
            self.assertEqual(next(c for c in reload_second.agents if c.character_id == "TEST-ADA").realm, previous)
