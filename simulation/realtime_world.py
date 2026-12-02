"""Persistent real-time world; experimental runs remain manually controlled.

Single-writer design:
- The Living World API background worker is the sole writer that advances and saves
  the one persistent live world.
- On startup, ensure_live_world() creates Meridion at its starting time (08:00) on
  first launch or reopens the existing persistent world on every subsequent launch.
- Offline catch-up runs in manageable batches (CATCHUP_BATCH_MINUTES = 180m), saving
  atomically after each batch so closing mid-catch-up resumes cleanly with no
  duplicate payroll or scheduled releases.
- Observatory and browser polls read the saved snapshot without racing to write.
"""
from __future__ import annotations

import time
from contextlib import closing

MINUTE_MS = 60_000
DEFAULT_INITIAL_MINUTES = 480  # 08:00, Day 1
CATCHUP_BATCH_MINUTES = 180    # 3 in-world hours per saved catch-up batch


def unix_ms() -> int:
    return int(time.time() * 1000)


def target_minutes(anchor: dict, now_ms: int | None = None) -> int:
    now_ms = unix_ms() if now_ms is None else now_ms
    return int(anchor['anchorMinutes']) + max(0, (now_ms - int(anchor['anchorUnixMs'])) // MINUTE_MS)


def remaining_minutes(model, now_ms: int | None = None) -> int:
    anchor = model._extensions.get('realtime')
    if not anchor:
        return 0
    return max(0, target_minutes(anchor, now_ms) - int(model.world_clock.elapsed_minutes))


def sync_model(model, now_ms: int | None = None, *, max_batch_minutes: int | None = CATCHUP_BATCH_MINUTES) -> bool:
    """Replay up to one batch of elapsed NPC time and save atomically.

    Player stamina and assignment state are deliberately not part of this model.
    A single save commits each completed batch so payroll and scheduled releases
    execute at most once even if the service is stopped mid-catch-up.
    """
    anchor = model._extensions.get('realtime')
    if not anchor:
        return False
    final_target = target_minutes(anchor, now_ms)
    current = int(model.world_clock.elapsed_minutes)
    if final_target <= current:
        return False
    batch_target = (
        min(final_target, current + max_batch_minutes)
        if max_batch_minutes is not None and max_batch_minutes > 0
        else final_target
    )
    interval = model.world_clock.step_minutes
    model._defer_persistence = True
    model._realtime_catchup = True
    try:
        while model.world_clock.elapsed_minutes < batch_target:
            model.world_clock.set_step_minutes(min(interval, batch_target - model.world_clock.elapsed_minutes))
            model.step()
    finally:
        model.world_clock.set_step_minutes(interval)
        model._defer_persistence = False
        model._realtime_catchup = False
    try:
        import social_feed
        social_feed.sync_autonomous_posts(model)
    except Exception:
        pass
    model.save()
    return True


def _get_live_run_id(server) -> str | None:
    with closing(server.store._connect()) as connection:
        connection.execute('CREATE TABLE IF NOT EXISTS LivingWorldRealtime (Id INTEGER PRIMARY KEY CHECK(Id=1), RunId TEXT NOT NULL)')
        row = connection.execute('SELECT RunId FROM LivingWorldRealtime WHERE Id=1').fetchone()
        return str(row['RunId']) if row else None


def ensure_live_world(server, *, initial_minutes: int = DEFAULT_INITIAL_MINUTES, linked_run_id: str | None = None, now_ms: int | None = None) -> str:
    """Create Meridion's one persistent live world on first launch, or return the existing runId."""
    from population import PopulationModel
    now_ms = unix_ms() if now_ms is None else now_ms
    with server.clock_lock:
        with closing(server.store._connect()) as connection:
            connection.execute('CREATE TABLE IF NOT EXISTS LivingWorldRealtime (Id INTEGER PRIMARY KEY CHECK(Id=1), RunId TEXT NOT NULL)')
            row = connection.execute('SELECT RunId FROM LivingWorldRealtime WHERE Id=1').fetchone()
            if row:
                return str(row['RunId'])
            model = PopulationModel(
                database=server.database,
                run_id=linked_run_id or None,
                characters=server.characters,
                persist=False,
            )
            start_min = max(int(initial_minutes), int(model.world_clock.elapsed_minutes))
            model.world_clock.elapsed_minutes = start_min
            model._extensions['realtime'] = {
                'anchorUnixMs': now_ms // MINUTE_MS * MINUTE_MS,
                'anchorMinutes': start_min,
            }
            model._is_playing = False
            try:
                import social_feed
                social_feed.sync_autonomous_posts(model)
            except Exception:
                pass
            if linked_run_id:
                model.save()
                run_id = model.run_id
            else:
                run_id = server.store.create_run('Living World · Real time', model._export_state())
            connection.execute('INSERT INTO LivingWorldRealtime(Id,RunId) VALUES(1,?)', (run_id,))
            connection.commit()
            return str(run_id)


def reset_live_world(server, *, initial_minutes: int = DEFAULT_INITIAL_MINUTES, now_ms: int | None = None) -> dict:
    """Reset the persistent live world back to point zero with a fresh real-time anchor."""
    from population import PopulationModel
    now_ms = unix_ms() if now_ms is None else now_ms
    with server.clock_lock:
        model = PopulationModel(database=server.database, characters=server.characters, persist=False)
        model.world_clock.elapsed_minutes = int(initial_minutes)
        model._extensions['realtime'] = {
            'anchorUnixMs': now_ms // MINUTE_MS * MINUTE_MS,
            'anchorMinutes': int(initial_minutes),
        }
        model._is_playing = False
        try:
            import social_feed
            social_feed.sync_autonomous_posts(model)
        except Exception:
            pass
        new_run_id = server.store.create_run('Living World · Real time', model._export_state())
        with closing(server.store._connect()) as connection:
            connection.execute('CREATE TABLE IF NOT EXISTS LivingWorldRealtime (Id INTEGER PRIMARY KEY CHECK(Id=1), RunId TEXT NOT NULL)')
            connection.execute('INSERT OR REPLACE INTO LivingWorldRealtime(Id,RunId) VALUES(1,?)', (new_run_id,))
            connection.commit()
        return clock_record(server, now_ms=now_ms, allow_write=False)


def advance_live_batch(server, *, now_ms: int | None = None, batch_minutes: int = CATCHUP_BATCH_MINUTES) -> tuple[bool, int]:
    """Sole-writer batch advance called only by the Living World background worker.

    Returns (did_advance, remaining_minutes_after_batch).
    """
    from population import PopulationModel
    run_id = ensure_live_world(server, now_ms=now_ms)
    with server.run_lock(run_id):
        model = PopulationModel(database=server.database, run_id=run_id, characters=server.characters)
        did_sync = sync_model(model, now_ms=now_ms, max_batch_minutes=batch_minutes)
        rem = remaining_minutes(model, now_ms=now_ms)
        return did_sync, rem


def clock_record(server, initial_minutes=None, linked_run_id=None, now_ms=None, *, allow_write: bool = False):
    """Read the persistent live world clock status (sole writer advances it in the background)."""
    from population import PopulationModel
    now_ms = unix_ms() if now_ms is None else now_ms
    run_id = _get_live_run_id(server)
    if not run_id:
        if initial_minutes is None:
            return None
        run_id = ensure_live_world(server, initial_minutes=int(initial_minutes), linked_run_id=linked_run_id, now_ms=now_ms)

    with server.run_lock(run_id):
        model = PopulationModel(database=server.database, run_id=run_id, characters=server.characters)
        if allow_write:
            sync_model(model, now_ms=now_ms, max_batch_minutes=CATCHUP_BATCH_MINUTES)
        anchor = model._extensions['realtime']
        tgt = target_minutes(anchor, now_ms)
        elapsed = int(model.world_clock.elapsed_minutes)
        rem = max(0, tgt - elapsed)
        return {
            **anchor,
            'runId': run_id,
            'serverUnixMs': now_ms,
            'elapsedMinutes': elapsed,
            'targetMinutes': tgt,
            'remainingMinutes': rem,
            'catchingUp': rem > 0,
            'batchMinutes': CATCHUP_BATCH_MINUTES,
            'revision': model._revision,
        }


def start_worker(server):
    """Sole writer thread: starts/resumes the live world immediately and advances in batches."""
    import threading
    ensure_live_world(server)

    def work():
        wait_seconds = 0.5
        while not server.realtime_stop.wait(wait_seconds):
            try:
                with server.clock_lock:
                    _, rem = advance_live_batch(server)
                # Catch up smoothly batch-by-batch if behind; otherwise tick every 10s
                wait_seconds = 0.25 if rem > 0 else 10.0
            except Exception as error:
                print(f'[LivingWorld realtime] Catch-up will retry: {error}', flush=True)
                wait_seconds = 10.0

    server.realtime_stop = threading.Event()
    server.realtime_thread = threading.Thread(
        target=work, daemon=True, name='living-world-realtime'
    )
    server.realtime_thread.start()


def load_live_or_experiment():
    """Read-only loader for Observatory; never mutates or saves the live world."""
    from paths import RUN_DATABASE
    from population import PopulationModel
    import sqlite3
    with closing(sqlite3.connect(RUN_DATABASE)) as connection:
        exists = connection.execute("SELECT 1 FROM sqlite_master WHERE name='LivingWorldRealtime'").fetchone()
        row = connection.execute('SELECT RunId FROM LivingWorldRealtime WHERE Id=1').fetchone() if exists else None
    return PopulationModel(run_id=row[0]) if row else PopulationModel()
