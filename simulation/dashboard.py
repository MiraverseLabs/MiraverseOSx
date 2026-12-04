from __future__ import annotations
import realtime_world
from observatory_state import live_pointer
from paths import RUN_DATABASE
import species_genetics
import world_services
import math

import html
import json
import threading
from collections import Counter
from typing import Callable

import solara
import solara.lab
from engine import ENGINE_NAME, ENGINE_VERSION
from observatory_ui import force_update, make_plot_component, update_counter

from editor import PopulationEditor
from integrity import DataIntegrity, analyze_population_integrity
from overrides_store import load_all_overrides
from population import PopulationModel
from living_world import RunConflictError
from registry import ACTIVITY_ICONS, CitizenRegistry
import entertainment
import dynamic_population
import npc_intelligence


DEFAULT_SEED = 42

ALL_ACTIVITIES: tuple[str, ...] = (
    "Sleeping",
    "Resting",
    "Eating",
    "Civic & professional duties",
    "Creative & studio work",
    "Socializing",
    "Entertainment",
    "Personal activities",
    "Relaxing",
    "Companion duties",
    "Commuting",
    "Hygiene",
    "Exercise",
    "Leisure",
)

SPEED_PRESETS: tuple[tuple[str, int], ...] = (
    ("0.5×", 600),
    ("1×", 300),
    ("2×", 150),
    ("5×", 60),
    ("10×", 25),
)

NAV_PAGES: tuple[tuple[str, str], ...] = (
    ("World Overview", "🌐"),
    ("Living World Engine", "🧭"),
    ("Citizen Intelligence", "🧠"),
    ("Activity Timeline", "🕒"),
    ("Environment", "🌿"),
    ("Entertainment & Fame", "🎭"),
    ("Population Management", "🧬"),
    ("Systems Diagnostics", "🧠"),
    ("Citizen Registry", "👥"),
    ("Data Integrity", "🛡️"),
    ("Population Editor", "✎"),
)


OBSERVATORY_CSS = """
:root {
  --obs-lavender-light: #6d4aff;
  --obs-lavender-dark: #a78bfa;
  --obs-blue-light: #2563eb;
  --obs-blue-dark: #60a5fa;
  --obs-indigo-light: #4f46e5;
  --obs-indigo-dark: #818cf8;

  --obs-bg: #f5f6fc;
  --obs-surface: #ffffff;
  --obs-surface-alt: #eef1fa;
  --obs-sidebar-bg: #eeeef8;
  --obs-toolbar-bg: rgba(255, 255, 255, 0.94);
  --obs-code-bg: #f1f3fb;

  --obs-text: #161b2e;
  --obs-text-secondary: #434c66;
  --obs-text-muted: #5a6480;

  --obs-border: #cfd6ea;
  --obs-border-strong: #94a0c2;

  --obs-lavender: var(--obs-lavender-light);
  --obs-lavender-soft: #ede9fe;
  --obs-lavender-ink: #4c1d95;

  --obs-blue: var(--obs-blue-light);
  --obs-blue-soft: #dbeafe;
  --obs-blue-ink: #1e3a8a;

  --obs-indigo: var(--obs-indigo-light);

  --obs-ok-bg: #dcfce7;
  --obs-ok-ink: #14532d;
  --obs-warn-bg: #fef3c7;
  --obs-warn-ink: #92400e;
  --obs-alert-bg: #ffe4e6;
  --obs-alert-ink: #9f1239;

  --obs-shadow: 0 1px 3px rgba(22, 27, 46, 0.06), 0 1px 2px rgba(22, 27, 46, 0.04);
  --obs-toolbar-h: 62px;

  color-scheme: light dark;
}

@media (prefers-color-scheme: dark) {
  :root {
    --obs-bg: #0e1222;
    --obs-surface: #171c32;
    --obs-surface-alt: #1f2642;
    --obs-sidebar-bg: #13172b;
    --obs-toolbar-bg: rgba(19, 23, 43, 0.95);
    --obs-code-bg: #111629;

    --obs-text: #edf0fb;
    --obs-text-secondary: #b7c0da;
    --obs-text-muted: #8f9ab8;

    --obs-border: #2c3557;
    --obs-border-strong: #4e5b88;

    --obs-lavender: var(--obs-lavender-dark);
    --obs-lavender-soft: rgba(139, 92, 246, 0.2);
    --obs-lavender-ink: #e2d9ff;

    --obs-blue: var(--obs-blue-dark);
    --obs-blue-soft: rgba(59, 130, 246, 0.2);
    --obs-blue-ink: #cfe2ff;

    --obs-indigo: var(--obs-indigo-dark);

    --obs-ok-bg: rgba(20, 184, 102, 0.18);
    --obs-ok-ink: #86efac;
    --obs-warn-bg: rgba(245, 158, 11, 0.2);
    --obs-warn-ink: #fcd34d;
    --obs-alert-bg: rgba(244, 63, 94, 0.22);
    --obs-alert-ink: #fda4af;

    --obs-shadow: 0 2px 8px rgba(0, 0, 0, 0.32);
  }
}

.v-application.v-theme--light,
.v-application.v-theme--light .obs-shell,
.obs-shell.theme-light {
  color-scheme: light;
  --obs-bg: #f5f6fc;
  --obs-surface: #ffffff;
  --obs-surface-alt: #eef1fa;
  --obs-sidebar-bg: #eeeef8;
  --obs-toolbar-bg: rgba(255, 255, 255, 0.94);
  --obs-code-bg: #f1f3fb;
  --obs-text: #161b2e;
  --obs-text-secondary: #434c66;
  --obs-text-muted: #5a6480;
  --obs-border: #cfd6ea;
  --obs-border-strong: #94a0c2;
  --obs-lavender: var(--obs-lavender-light);
  --obs-lavender-soft: #ede9fe;
  --obs-lavender-ink: #4c1d95;
  --obs-blue: var(--obs-blue-light);
  --obs-blue-soft: #dbeafe;
  --obs-blue-ink: #1e3a8a;
  --obs-indigo: var(--obs-indigo-light);
  --obs-ok-bg: #dcfce7;
  --obs-ok-ink: #14532d;
  --obs-warn-bg: #fef3c7;
  --obs-warn-ink: #92400e;
  --obs-alert-bg: #ffe4e6;
  --obs-alert-ink: #9f1239;
  --obs-shadow: 0 1px 3px rgba(22, 27, 46, 0.06), 0 1px 2px rgba(22, 27, 46, 0.04);
}

.v-application.v-theme--dark,
.v-application.v-theme--dark .obs-shell,
.obs-shell.theme-dark {
  color-scheme: dark;
  --obs-bg: #0e1222;
  --obs-surface: #171c32;
  --obs-surface-alt: #1f2642;
  --obs-sidebar-bg: #13172b;
  --obs-toolbar-bg: rgba(19, 23, 43, 0.95);
  --obs-code-bg: #111629;
  --obs-text: #edf0fb;
  --obs-text-secondary: #b7c0da;
  --obs-text-muted: #8f9ab8;
  --obs-border: #2c3557;
  --obs-border-strong: #4e5b88;
  --obs-lavender: var(--obs-lavender-dark);
  --obs-lavender-soft: rgba(139, 92, 246, 0.2);
  --obs-lavender-ink: #e2d9ff;
  --obs-blue: var(--obs-blue-dark);
  --obs-blue-soft: rgba(59, 130, 246, 0.2);
  --obs-blue-ink: #cfe2ff;
  --obs-indigo: var(--obs-indigo-dark);
  --obs-ok-bg: rgba(20, 184, 102, 0.18);
  --obs-ok-ink: #86efac;
  --obs-warn-bg: rgba(245, 158, 11, 0.2);
  --obs-warn-ink: #fcd34d;
  --obs-alert-bg: rgba(244, 63, 94, 0.22);
  --obs-alert-ink: #fda4af;
  --obs-shadow: 0 2px 8px rgba(0, 0, 0, 0.32);
}

/* Reset Solara / Vuetify outer wrappers for full-width normal page scrolling */
html, body {
  margin: 0;
  padding: 0;
  inline-size: 100%;
  min-block-size: 100%;
  overflow-x: clip;
  overflow-y: auto !important;
  background: var(--obs-bg);
  color: var(--obs-text);
}

.v-application,
.v-application__wrap,
.solara-autorouter-content,
.jupyter-widgets,
.widget-vbox,
.widget-hbox {
  inline-size: 100% !important;
  max-inline-size: none !important;
  min-block-size: 0;
}

.v-application,
.v-application__wrap,
.solara-autorouter-content {
  min-block-size: 100dvh !important;
  block-size: auto !important;
  max-block-size: none !important;
  overflow: visible !important;
  padding: 0 !important;
  margin: 0 !important;
  background: var(--obs-bg) !important;
  color: var(--obs-text) !important;
}

/* Shell Layout */
.obs-shell {
  min-block-size: 100dvh;
  inline-size: 100%;
  background: var(--obs-bg);
  color: var(--obs-text);
  font-family: Inter, "Segoe UI", system-ui, -apple-system, sans-serif;
  line-height: 1.45;
  display: flex;
  flex-direction: column;
}

/* Horizontal Top Toolbar */
.obs-toolbar {
  position: sticky;
  inset-block-start: 0;
  z-index: 40;
  min-block-size: var(--obs-toolbar-h);
  padding-block: 7px;
  padding-inline: 14px;
  background: var(--obs-toolbar-bg);
  backdrop-filter: blur(10px);
  border-block-end: 1px solid var(--obs-border);
  display: flex;
  flex-wrap: wrap;
  align-items: safe center;
  gap: 8px 12px;
}

.obs-toolbar-brand {
  display: flex;
  align-items: center;
  gap: 10px;
  min-inline-size: 0;
}

.obs-brand-mark {
  inline-size: 32px;
  block-size: 32px;
  border-radius: 8px;
  background: linear-gradient(135deg, #6d4aff 0%, #2563eb 100%);
  color: #ffffff;
  font-weight: 700;
  font-size: 0.9rem;
  display: grid;
  place-items: center;
  flex: 0 0 auto;
  border: 1px solid rgba(255, 255, 255, 0.25);
}

.obs-brand-title {
  font-weight: 700;
  font-size: 0.98rem;
  letter-spacing: -0.01em;
  color: var(--obs-text);
  white-space: nowrap;
}

.obs-clock-strip {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.obs-clock-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 5px 11px;
  border-radius: 999px;
  background: var(--obs-lavender-soft);
  color: var(--obs-lavender-ink);
  border: 1px solid var(--obs-border);
  font-size: 0.84rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.obs-state-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 0.78rem;
  font-weight: 600;
  border: 1px solid var(--obs-border);
}

.obs-state-running {
  background: var(--obs-ok-bg);
  color: var(--obs-ok-ink);
}

.obs-state-paused {
  background: var(--obs-surface-alt);
  color: var(--obs-text-secondary);
}

.obs-toolbar-controls {
  display: flex;
  align-items: safe center;
  flex-wrap: wrap;
  gap: 8px;
  margin-inline-start: auto;
}

.obs-sim-btn-group,
.obs-speed-group {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  padding: 3px;
  border-radius: 10px;
  background: var(--obs-surface-alt);
  border: 1px solid var(--obs-border);
}

.obs-speed-label {
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--obs-text-secondary);
  padding-inline: 8px 4px;
  white-space: nowrap;
}

/* Body Grid: Compact Sidebar + Full-Width Main */
.obs-body {
  flex: 1 1 auto;
  inline-size: 100%;
  display: grid;
  grid-template-columns: minmax(250px, 290px) minmax(0, 1fr);
  align-items: start;
}

.obs-body.sidebar-collapsed {
  grid-template-columns: minmax(0, 1fr);
}

/* Compact Sidebar */
.obs-sidebar {
  position: sticky;
  inset-block-start: var(--obs-toolbar-h);
  min-block-size: calc(100dvh - var(--obs-toolbar-h));
  background: var(--obs-sidebar-bg);
  border-inline-end: 1px solid var(--obs-border);
  padding: 16px 12px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 16px;
  box-sizing: border-box;
}

.obs-nav-section-label {
  font-size: 0.7rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.07em;
  color: var(--obs-text-muted);
  padding-inline: 8px;
  margin-block-end: 6px;
}

.obs-nav-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.obs-nav-btn.v-btn {
  inline-size: 100%;
  justify-content: flex-start !important;
  text-transform: none !important;
  letter-spacing: 0 !important;
  font-weight: 600 !important;
  font-size: 0.88rem !important;
  border-radius: 8px !important;
  padding-inline: 12px !important;
  min-block-size: 38px !important;
  color: var(--obs-text-secondary) !important;
  background: transparent !important;
  box-shadow: none !important;
}

.obs-nav-btn.v-btn .v-btn__content {
  white-space: normal !important;
  text-align: left;
  line-height: 1.3;
  justify-content: flex-start;
}
.obs-nav-btn.v-btn { height: auto !important; padding-block: 8px !important; }

.obs-nav-btn.v-btn:hover {
  background: var(--obs-surface-alt) !important;
  color: var(--obs-text) !important;
}

.obs-nav-btn-active.v-btn {
  background: var(--obs-lavender-soft) !important;
  color: var(--obs-lavender-ink) !important;
  border: 1px solid var(--obs-lavender) !important;
  font-weight: 700 !important;
}

.obs-sidebar-footer {
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--obs-surface);
  border: 1px solid var(--obs-border);
  font-size: 0.78rem;
  color: var(--obs-text-secondary);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

/* Main Content Area */
.obs-main {
  inline-size: 100%;
  min-inline-size: 0;
  padding: 20px 24px 36px;
  box-sizing: border-box;
}

.obs-page {
  inline-size: 100%;
  min-inline-size: 0;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.obs-page-header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.obs-page-title {
  margin: 0;
  font-size: 1.38rem;
  font-weight: 750;
  letter-spacing: -0.02em;
  color: var(--obs-text);
}

.obs-page-subtitle {
  margin: 4px 0 0;
  font-size: 0.9rem;
  color: var(--obs-text-secondary);
}

.obs-count-pill,
.obs-readonly-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: 999px;
  background: var(--obs-surface);
  border: 1px solid var(--obs-border-strong);
  font-size: 0.82rem;
  color: var(--obs-text-secondary);
}

/* Cards & Grids */
.obs-surface-card {
  background: var(--obs-surface);
  border: 1px solid var(--obs-border);
  border-radius: 12px;
  padding: 16px 18px;
  box-shadow: var(--obs-shadow);
  min-inline-size: 0;
  box-sizing: border-box;
}

.obs-kpi-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
  gap: 14px;
  inline-size: 100%;
}

.obs-kpi-card {
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  border-block-start: 3px solid var(--obs-lavender);
}

.obs-kpi-card.obs-kpi-blue {
  border-block-start-color: var(--obs-blue);
}

.obs-kpi-label {
  font-size: 0.76rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--obs-text-muted);
}

.obs-kpi-value {
  font-size: 1.55rem;
  font-weight: 750;
  color: var(--obs-text);
  font-variant-numeric: tabular-nums;
  line-height: 1.2;
}

.obs-kpi-unit {
  font-size: 0.9rem;
  font-weight: 600;
  color: var(--obs-text-secondary);
}

.obs-kpi-foot {
  font-size: 0.8rem;
  color: var(--obs-text-secondary);
}

.obs-section-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  margin-block-end: 14px;
}

.obs-section-title {
  margin: 0;
  font-size: 1.02rem;
  font-weight: 700;
  color: var(--obs-text);
}

.obs-section-desc {
  margin: 2px 0 0;
  font-size: 0.84rem;
  color: var(--obs-text-secondary);
}

.obs-muted {
  color: var(--obs-text-muted);
  font-size: 0.82rem;
}

/* Overview Two-Column Grids */
.obs-overview-mid-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
  gap: 16px;
  inline-size: 100%;
}

.obs-charts-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(380px, 1fr));
  gap: 16px;
  inline-size: 100%;
}

.obs-chart-wrap {
  inline-size: 100%;
  min-inline-size: 0;
}

.obs-chart-wrap img,
.obs-chart-wrap svg {
  display: block;
  inline-size: 100% !important;
  max-inline-size: 100% !important;
  block-size: auto !important;
}

/* Progress / Distribution Bars */
.obs-dist-list,
.obs-coverage-list,
.obs-vitals-stack {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.obs-dist-row,
.obs-coverage-row,
.obs-vital-row {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.obs-dist-meta,
.obs-coverage-meta,
.obs-vital-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 0.85rem;
}

.obs-dist-label,
.obs-coverage-label,
.obs-vital-label {
  font-weight: 600;
  color: var(--obs-text);
}

.obs-dist-count,
.obs-coverage-stats,
.obs-vital-num {
  font-variant-numeric: tabular-nums;
  color: var(--obs-text-secondary);
}

.obs-meter-track {
  inline-size: 100%;
  block-size: 8px;
  border-radius: 999px;
  background: var(--obs-surface-alt);
  border: 1px solid var(--obs-border);
  overflow: clip;
}

.obs-meter-fill {
  block-size: 100%;
  border-radius: 999px;
  transition: width 180ms ease-out;
}

.obs-meter-lavender {
  background: linear-gradient(90deg, var(--obs-lavender) 0%, var(--obs-blue) 100%);
}

.obs-meter-blue {
  background: var(--obs-blue);
}

.obs-meter-indigo {
  background: var(--obs-indigo);
}

/* Badges & Pills */
.obs-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 0.76rem;
  font-weight: 600;
  border: 1px solid var(--obs-border);
  white-space: nowrap;
}

.obs-badge-lavender {
  background: var(--obs-lavender-soft);
  color: var(--obs-lavender-ink);
}

.obs-badge-blue {
  background: var(--obs-blue-soft);
  color: var(--obs-blue-ink);
}

.obs-badge-neutral {
  background: var(--obs-surface-alt);
  color: var(--obs-text-secondary);
}

.obs-badge-ok {
  background: var(--obs-ok-bg);
  color: var(--obs-ok-ink);
}

.obs-badge-warn {
  background: var(--obs-warn-bg);
  color: var(--obs-warn-ink);
}

.obs-badge-alert {
  background: var(--obs-alert-bg);
  color: var(--obs-alert-ink);
}

.obs-activity-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 11px;
  border-radius: 999px;
  background: var(--obs-lavender-soft);
  color: var(--obs-lavender-ink);
  border: 1px solid var(--obs-lavender);
  font-size: 0.82rem;
  font-weight: 700;
}

.obs-id-pill {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 0.76rem;
  padding: 2px 7px;
  border-radius: 6px;
  background: var(--obs-code-bg);
  color: var(--obs-text-secondary);
  border: 1px solid var(--obs-border);
}

/* Filter Bar */
.obs-filter-bar {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.obs-filter-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}

.obs-filter-item {
  flex: 1 1 180px;
  min-inline-size: 160px;
}

.obs-filter-search {
  flex: 2 1 260px;
}

.obs-filter-bar .v-input__details {
  display: none !important;
}

.obs-filter-summary {
  font-size: 0.83rem;
  color: var(--obs-text-secondary);
}

/* Citizen Registry Side-by-Side Layout */
.obs-registry-grid {
  display: grid;
  grid-template-columns: minmax(320px, 410px) minmax(0, 1fr);
  gap: 18px;
  align-items: start;
  inline-size: 100%;
}

.obs-directory-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.obs-dir-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 11px;
  border-radius: 9px;
  border: 1px solid var(--obs-border);
  background: var(--obs-surface);
  transition: background-color 120ms ease, border-color 120ms ease;
}

.obs-dir-item:hover {
  border-color: var(--obs-border-strong);
  background: var(--obs-surface-alt);
}

.obs-dir-item-active {
  border-color: var(--obs-lavender);
  border-inline-start: 4px solid var(--obs-lavender);
  background: var(--obs-lavender-soft);
}

.obs-dir-item-main {
  flex: 1 1 auto;
  min-inline-size: 0;
}

.obs-dir-top {
  display: flex;
  align-items: center;
  gap: 6px;
}

.obs-dir-name {
  font-weight: 700;
  font-size: 0.9rem;
  color: var(--obs-text);
  overflow-wrap: anywhere;
}

.obs-dir-profiles {
  font-size: 0.72rem;
  font-weight: 600;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--obs-surface-alt);
  color: var(--obs-text-muted);
  border: 1px solid var(--obs-border);
}

.obs-dir-meta {
  font-size: 0.79rem;
  color: var(--obs-text-secondary);
  margin-block-top: 2px;
  overflow-wrap: anywhere;
}

.obs-dir-vitals {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-block-top: 4px;
  font-size: 0.76rem;
  font-variant-numeric: tabular-nums;
}

.obs-dir-act {
  font-weight: 600;
  color: var(--obs-blue);
}

.obs-dir-vital {
  color: var(--obs-text-muted);
}

/* Sticky Citizen Inspector on Wide Viewports (normal document scroll, zero clipping) */
.obs-inspector-column {
  position: sticky;
  inset-block-start: calc(var(--obs-toolbar-h) + 16px);
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-inline-size: 0;
}

.obs-inspector-header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-block-end: 14px;
}

.obs-inspector-name {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 750;
  color: var(--obs-text);
}

.obs-inspector-id-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-block-top: 6px;
}

.obs-meta-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(195px, 1fr));
  gap: 10px;
}

.obs-meta-cell {
  padding: 9px 12px;
  border-radius: 8px;
  background: var(--obs-surface-alt);
  border: 1px solid var(--obs-border);
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.obs-meta-missing {
  background: var(--obs-warn-bg);
}

.obs-meta-key {
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--obs-text-muted);
}

.obs-meta-val {
  font-size: 0.86rem;
  font-weight: 600;
  color: var(--obs-text);
  overflow-wrap: anywhere;
}

.obs-meta-missing .obs-meta-val {
  color: var(--obs-warn-ink);
}

.obs-sim-traits {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 10px;
  margin-block-end: 14px;
}

.obs-trait-box {
  padding: 8px 11px;
  border-radius: 8px;
  background: var(--obs-surface-alt);
  border: 1px solid var(--obs-border);
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.obs-trait-label {
  font-size: 0.73rem;
  color: var(--obs-text-muted);
  font-weight: 600;
}

.obs-trait-value {
  font-size: 0.92rem;
  font-weight: 700;
  color: var(--obs-text);
  font-variant-numeric: tabular-nums;
}

/* Source Profiles Details */
.obs-profiles-stack {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.obs-profile-details {
  border: 1px solid var(--obs-border);
  border-radius: 9px;
  background: var(--obs-surface-alt);
  overflow: clip;
}

.obs-profile-summary {
  cursor: pointer;
  padding: 9px 12px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-weight: 600;
  user-select: none;
}

.obs-profile-summary-left {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.obs-collection-tag {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 0.77rem;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 6px;
  background: var(--obs-lavender-soft);
  color: var(--obs-lavender-ink);
  border: 1px solid var(--obs-border);
}

.obs-profile-ctx {
  font-size: 0.8rem;
  color: var(--obs-text-secondary);
}

.obs-json-pre {
  margin: 0;
  padding: 12px 14px;
  background: var(--obs-code-bg);
  color: var(--obs-text);
  border-block-start: 1px solid var(--obs-border);
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 0.78rem;
  line-height: 1.45;
  overflow-x: auto;
  max-inline-size: 100%;
}

/* Data Integrity Conflict Cards & Ledger */
.obs-conflict-grid {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.obs-conflict-card {
  padding: 13px 15px;
  border-radius: 10px;
  border: 1px solid var(--obs-border);
  background: var(--obs-surface-alt);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.obs-conflict-card-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.obs-conflict-title-wrap {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.obs-conflict-name {
  font-weight: 750;
  font-size: 0.98rem;
  color: var(--obs-text);
}

.obs-conflict-stack {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.obs-conflict-field {
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--obs-surface);
  border: 1px solid var(--obs-border);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.obs-conflict-field-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.obs-field-code {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-weight: 700;
  font-size: 0.82rem;
  color: var(--obs-lavender);
}

.obs-resolved-pill {
  font-size: 0.78rem;
  color: var(--obs-text-secondary);
  margin-inline-start: auto;
}

.obs-conflict-entries {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 8px;
}

.obs-conflict-entry {
  padding: 7px 9px;
  border-radius: 6px;
  background: var(--obs-code-bg);
  border: 1px solid var(--obs-border);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.obs-conflict-val {
  font-size: 0.83rem;
  font-weight: 600;
  color: var(--obs-text);
  overflow-wrap: anywhere;
}

/* Integrity Ledger Grid */
.obs-ledger-list {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--obs-border);
  border-radius: 10px;
  overflow: clip;
}

.obs-ledger-head,
.obs-ledger-row {
  display: grid;
  grid-template-columns: minmax(180px, 1.5fr) 86px repeat(4, minmax(115px, 1fr)) 86px;
  gap: 10px;
  align-items: center;
  padding: 9px 12px;
}

.obs-ledger-head {
  background: var(--obs-surface-alt);
  border-block-end: 1px solid var(--obs-border);
  font-size: 0.74rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--obs-text-muted);
}

.obs-ledger-row {
  border-block-end: 1px solid var(--obs-border);
  font-size: 0.83rem;
  background: var(--obs-surface);
}

.obs-ledger-row:last-child {
  border-block-end: none;
}

.obs-ledger-name {
  font-weight: 700;
  color: var(--obs-text);
}

.obs-ledger-cell {
  min-inline-size: 0;
  overflow: clip;
  text-overflow: ellipsis;
}

.obs-field-label-mobile {
  display: none;
  font-weight: 700;
  color: var(--obs-text-muted);
  margin-inline-end: 4px;
}

.obs-status-ok {
  color: var(--obs-ok-ink);
  font-weight: 600;
  overflow-wrap: anywhere;
}

.obs-status-missing {
  display: inline-block;
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--obs-warn-bg);
  color: var(--obs-warn-ink);
  font-size: 0.76rem;
  font-weight: 700;
}

.obs-empty-state {
  padding: 20px;
  text-align: center;
  color: var(--obs-text-secondary);
  background: var(--obs-surface-alt);
  border-radius: 8px;
  border: 1px dashed var(--obs-border-strong);
}

/* Compact Toolbar & Action Button Overrides */
.obs-ctrl-btn.v-btn,
.obs-speed-btn.v-btn,
.obs-btn-inspect.v-btn,
.obs-btn-inspect-active.v-btn,
.obs-btn-compact.v-btn,
.obs-btn-secondary.v-btn {
  text-transform: none !important;
  letter-spacing: 0 !important;
  font-weight: 600 !important;
  border-radius: 7px !important;
}

.obs-ctrl-btn.v-btn {
  height: 32px !important;
  min-width: 62px !important;
  padding-inline: 9px !important;
  font-size: 0.81rem !important;
}

.obs-speed-btn.v-btn {
  height: 28px !important;
  min-width: 42px !important;
  padding-inline: 7px !important;
  font-size: 0.78rem !important;
}

.obs-speed-btn-active.v-btn {
  background: var(--obs-lavender) !important;
  color: #ffffff !important;
}

.v-application.v-theme--dark .obs-speed-btn-active.v-btn,
.obs-shell.theme-dark .obs-speed-btn-active.v-btn {
  color: #0e1222 !important;
}

.obs-icon-toggle.v-btn {
  min-width: 34px !important;
  width: 34px !important;
  height: 34px !important;
  padding: 0 !important;
  border-radius: 8px !important;
}

/* Realm & Alert Snapshot Mini Grid */
.obs-realm-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.obs-realm-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 7px 10px;
  border-radius: 8px;
  background: var(--obs-surface-alt);
  border: 1px solid var(--obs-border);
  font-size: 0.84rem;
}

.obs-needs-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  margin-block-end: 14px;
}

.obs-need-tile {
  padding: 9px 10px;
  border-radius: 8px;
  background: var(--obs-surface-alt);
  border: 1px solid var(--obs-border);
  text-align: center;
}

.obs-need-num {
  font-size: 1.2rem;
  font-weight: 750;
  color: var(--obs-lavender);
  font-variant-numeric: tabular-nums;
}

.obs-need-lbl {
  font-size: 0.74rem;
  color: var(--obs-text-secondary);
}

/* Taxonomy Pills & Population Editor */
.obs-taxonomy-grid,
.obs-editor-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.obs-editor-tabs {
  margin-block-top: 12px;
  padding-block-start: 12px;
  border-block-start: 1px solid var(--obs-border);
}

.obs-editor-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  inline-size: 100%;
  margin-block-top: 12px;
}

.obs-tax-btn.v-btn {
  text-transform: none !important;
  letter-spacing: 0 !important;
  font-weight: 600 !important;
  font-size: 0.8rem !important;
  border-radius: 999px !important;
  height: 32px !important;
  padding-inline: 12px !important;
}

.obs-tax-btn-active.v-btn {
  background: var(--obs-lavender-soft) !important;
  color: var(--obs-lavender-ink) !important;
  border: 1.5px solid var(--obs-lavender) !important;
  font-weight: 700 !important;
  box-shadow: none !important;
}

.obs-editor-column {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-inline-size: 0;
}

.obs-form-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
  gap: 12px;
  margin-block-bottom: 8px;
}

.obs-editor-column .v-input__details {
  display: none !important;
}

.obs-banner-ok {
  padding: 10px 14px;
  border-radius: 10px;
  background: var(--obs-ok-bg);
  color: var(--obs-ok-ink);
  border: 1px solid var(--obs-border);
  font-size: 0.86rem;
  font-weight: 600;
}

.obs-banner-err {
  padding: 10px 14px;
  border-radius: 10px;
  background: var(--obs-alert-bg);
  color: var(--obs-alert-ink);
  border: 1px solid var(--obs-border);
  font-size: 0.86rem;
  font-weight: 600;
  margin-block-bottom: 10px;
}

.obs-banner-err ul {
  margin: 0;
  padding-inline-start: 18px;
}

.obs-diff-table {
  border: 1px solid var(--obs-border);
  border-radius: 10px;
  overflow: clip;
  margin-block-bottom: 14px;
}

.obs-table-wrap {
  overflow-x: auto;
  inline-size: 100%;
}

.obs-table {
  inline-size: 100%;
  border-collapse: collapse;
  color: var(--obs-text-secondary);
  font-size: 0.8rem;
}

.obs-table th,
.obs-table td {
  padding: 8px 10px;
  border-block-end: 1px solid var(--obs-border);
  text-align: start;
  vertical-align: top;
}

.obs-table th {
  background: var(--obs-surface-alt);
  color: var(--obs-text);
  font-size: 0.72rem;
  text-transform: uppercase;
}

.obs-diff-head,
.obs-diff-row {
  display: grid;
  grid-template-columns: minmax(150px, 0.9fr) minmax(180px, 1.2fr) minmax(180px, 1.2fr);
  gap: 12px;
  padding: 9px 12px;
  align-items: start;
  font-size: 0.83rem;
}

.obs-diff-head {
  background: var(--obs-surface-alt);
  border-block-end: 1px solid var(--obs-border);
  font-size: 0.74rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--obs-text-muted);
}

.obs-diff-row {
  border-block-end: 1px solid var(--obs-border);
  background: var(--obs-surface);
}

.obs-diff-row:last-child {
  border-block-end: none;
}

.obs-diff-label {
  font-weight: 700;
  color: var(--obs-text);
}

.obs-diff-before {
  color: var(--obs-text-muted);
  overflow-wrap: anywhere;
}

.obs-diff-after {
  color: var(--obs-lavender);
  font-weight: 600;
  overflow-wrap: anywhere;
}

/* Responsive Breakpoints */
@media (max-width: 1024px) {
  .obs-overview-mid-grid,
  .obs-registry-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .obs-inspector-column {
    position: static;
  }

  .obs-ledger-head {
    display: none;
  }

  .obs-ledger-row {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px 12px;
  }

  .obs-ledger-citizen {
    grid-column: 1 / -1;
  }

  .obs-field-label-mobile {
    display: inline;
  }
}

@media (max-width: 860px) {
  .obs-body {
    grid-template-columns: minmax(0, 1fr);
  }

  .obs-sidebar {
    position: static;
    min-block-size: auto;
    border-inline-end: none;
    border-block-end: 1px solid var(--obs-border);
    padding: 10px 14px;
  }

  .obs-nav-list {
    flex-direction: row;
    flex-wrap: wrap;
  }

  .obs-nav-btn.v-btn {
    inline-size: auto !important;
    flex: 1 1 auto;
  }

  .obs-sidebar-footer {
    display: none;
  }

  .obs-main {
    padding: 14px 14px 28px;
  }

  .obs-charts-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (forced-colors: active) {
  .obs-surface-card,
  .obs-dir-item,
  .obs-badge,
  .obs-clock-pill {
    border: 1px solid CanvasText;
  }

  .obs-nav-btn-active.v-btn,
  .obs-dir-item-active {
    outline: 2px solid Highlight;
  }
}

.obs-pager {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-block-start: 10px;
  margin-block-top: 8px;
  border-block-start: 1px solid var(--obs-border);
}
"""


def resolve_component(component):
    if isinstance(component, tuple):
        return component[0]
    return component


def _world_phase(hour: int) -> tuple[str, str]:
    if hour >= 23 or hour < 6:
        return ("🌙", "Late Night")
    if hour < 12:
        return ("🌅", "Morning")
    if hour < 18:
        return ("☀️", "Afternoon")
    return ("🌆", "Evening")


def _elapsed_steps(model: PopulationModel) -> int:
    if hasattr(model, "world_clock"):
        return model.world_clock.tick_count
    if hasattr(model, "steps") and isinstance(model.steps, int):
        return model.steps
    return (model.day - 1) * 48 + model.hour * 2 + (1 if model.minute >= 30 else 0)


def _make_chart_post_process(is_dark: bool, title_ylabel: str, fill_single: bool = False):
    fg = "#e2e8f0" if is_dark else "#1e293b"
    muted = "#94a3b8" if is_dark else "#64748b"
    grid_color = "#2c3557" if is_dark else "#e2e8f0"
    fill_color = "#818cf8" if is_dark else "#6366f1"

    def post_process(ax):
        fig = ax.figure
        fig.set_size_inches(6.4, 3.0)
        fig.patch.set_alpha(0.0)
        ax.patch.set_alpha(0.0)

        ax.spines["top"].set_visible(False)
        ax.spines["right"].set_visible(False)
        ax.spines["left"].set_color(grid_color)
        ax.spines["bottom"].set_color(grid_color)

        ax.tick_params(colors=muted, labelsize=9)
        ax.xaxis.label.set_color(muted)
        ax.yaxis.label.set_color(muted)
        ax.set_xlabel("Simulation Step (30 min / step)", fontsize=9)
        ax.set_ylabel(title_ylabel, fontsize=9)
        ax.grid(True, axis="y", linestyle="--", linewidth=0.7, color=grid_color, alpha=0.8)

        has_points = any(len(line.get_xdata()) > 0 for line in ax.lines)
        for line in ax.lines:
            line.set_linewidth(2.2)
            if fill_single and len(ax.lines) == 1 and len(line.get_xdata()) > 0:
                ax.fill_between(
                    line.get_xdata(),
                    line.get_ydata(),
                    alpha=0.14,
                    color=fill_color,
                )

        leg = ax.get_legend()
        if leg is not None:
            frame = leg.get_frame()
            frame.set_facecolor("#171c32" if is_dark else "#ffffff")
            frame.set_edgecolor(grid_color)
            frame.set_alpha(0.9)
            for txt in leg.get_texts():
                txt.set_color(fg)
                txt.set_fontsize(8.5)

        if not has_points:
            ax.text(
                0.5,
                0.5,
                "Press Play or Step to record population time-series",
                transform=ax.transAxes,
                ha="center",
                va="center",
                fontsize=9.5,
                color=muted,
            )

    return post_process


@solara.component  # pyright: ignore[reportPrivateImportUsage]
def WorldOverview(model: PopulationModel, is_dark: bool):
    """World Overview page with statistics, world clock, activity distributions, eligibility breakdown, and population plots."""
    update_counter.get()

    all_agents = list(model.agents)
    living_agents = [a for a in all_agents if a.eligible_for_living_sim]
    excluded_count = len(all_agents) - len(living_agents)

    pop_count = len(living_agents)
    denom = max(1, pop_count)

    avg_energy = sum(a.energy for a in living_agents) / denom
    avg_hunger = sum(a.hunger for a in living_agents) / denom
    avg_social = sum(a.social_need for a in living_agents) / denom

    low_energy_count = sum(1 for a in living_agents if a.energy < 25)
    high_hunger_count = sum(1 for a in living_agents if a.hunger >= 70)
    high_social_count = sum(1 for a in living_agents if a.social_need >= 65)

    activities = Counter(a.activity for a in living_agents)
    class_counts = Counter(
        (a.character_classification, a.eligible_for_living_sim)
        for a in all_agents
    )
    realm_counts = Counter(str(a.realm) for a in living_agents)

    top_activity, top_count = (
        activities.most_common(1)[0] if activities else ("Resting", 0)
    )
    top_pct = (top_count / denom) * 100.0
    phase_icon, phase_name = _world_phase(model.hour)
    steps = _elapsed_steps(model)

    activity_colors = (
        {"Entertainment": "#a78bfa", "Socializing": "#60a5fa"}
        if is_dark
        else {"Entertainment": "#7c3aed", "Socializing": "#2563eb"}
    )
    energy_colors = (
        {"Average Energy": "#818cf8"}
        if is_dark
        else {"Average Energy": "#4f46e5"}
    )

    activity_plot = solara.use_memo(
        lambda: resolve_component(
            make_plot_component(
                activity_colors,
                post_process=_make_chart_post_process(is_dark, "Living Citizens"),
                save_format="svg",
            )
        ),
        [is_dark],
    )
    energy_plot = solara.use_memo(
        lambda: resolve_component(
            make_plot_component(
                energy_colors,
                post_process=_make_chart_post_process(
                    is_dark, "Average Energy", fill_single=True
                ),
                save_format="svg",
            )
        ),
        [is_dark],
    )

    ordered_acts = sorted(
        ALL_ACTIVITIES,
        key=lambda name: (-activities.get(name, 0), ALL_ACTIVITIES.index(name)),
    )
    for extra_act in activities:
        if extra_act not in ordered_acts:
            ordered_acts.append(extra_act)

    dist_rows_html = []
    for act in ordered_acts:
        cnt = activities.get(act, 0)
        if cnt == 0 and act in ("Companion duties", "Creative & studio work", "Civic & professional duties"):
            continue
        pct = (cnt / denom) * 100.0
        icon = ACTIVITY_ICONS.get(act, "•")
        dist_rows_html.append(
            f'<div class="obs-dist-row">'
            f'  <div class="obs-dist-meta">'
            f'    <span class="obs-dist-label">{icon} {html.escape(str(act))}</span>'
            f'    <span class="obs-dist-count"><strong>{cnt}</strong> ({pct:.0f}%)</span>'
            f"  </div>"
            f'  <div class="obs-meter-track" role="progressbar" '
            f'       aria-valuenow="{pct:.0f}" aria-valuemin="0" aria-valuemax="100" '
            f'       aria-label="{html.escape(str(act))} share">'
            f'    <div class="obs-meter-fill obs-meter-lavender" style="width: {pct:.1f}%;"></div>'
            f"  </div>"
            f"</div>"
        )

    elig_rows_html = []
    by_cls_summary: dict[str, list[int]] = {}
    for (cls_name, is_elig), cnt in class_counts.items():
        pair = by_cls_summary.setdefault(cls_name, [0, 0])
        if is_elig:
            pair[0] += cnt
        else:
            pair[1] += cnt

    for cls_name, (liv_c, exc_c) in sorted(
        by_cls_summary.items(), key=lambda kv: -(kv[1][0] + kv[1][1])
    ):
        status_note = (
            f"{liv_c} living"
            if exc_c == 0
            else (
                f"{exc_c} excluded"
                if liv_c == 0
                else f"{liv_c} living · {exc_c} excluded"
            )
        )
        elig_rows_html.append(
            f'<div class="obs-realm-row">'
            f"  <span><strong>{html.escape(cls_name)}</strong></span>"
            f'  <span class="obs-muted">{status_note}</span>'
            f"</div>"
        )

    with solara.Div(classes=["obs-page"]):
        # Header
        solara.HTML(
            tag="div",
            unsafe_innerHTML=(
                '<div class="obs-page-header">'
                "  <div>"
                '    <h1 class="obs-page-title">World Overview</h1>'
                '    <p class="obs-page-subtitle">'
                "      Real-time living population telemetry, circadian activity distribution, and eligibility breakdown."
                "    </p>"
                "  </div>"
                f'  <div class="obs-count-pill">'
                f"    <span>{phase_icon}</span>"
                f"    <span><strong>{phase_name}</strong> · Step {steps}</span>"
                f"  </div>"
                "</div>"
            ),
        )

        # KPI Cards
        solara.HTML(
            tag="div",
            unsafe_innerHTML=(
                '<div class="obs-kpi-grid">'
                '  <div class="obs-surface-card obs-kpi-card">'
                '    <div class="obs-kpi-label">World Clock</div>'
                f'    <div class="obs-kpi-value">{model.hour:02d}:{model.minute:02d}'
                f'      <span class="obs-kpi-unit">Day {model.day}</span></div>'
                f'    <div class="obs-kpi-foot">{phase_icon} {phase_name} cycle · 30m/step</div>'
                "  </div>"
                '  <div class="obs-surface-card obs-kpi-card obs-kpi-blue">'
                '    <div class="obs-kpi-label">Living Population</div>'
                f'    <div class="obs-kpi-value">{pop_count}'
                f'      <span class="obs-kpi-unit">/ {len(all_agents)}</span></div>'
                f'    <div class="obs-kpi-foot">{excluded_count} archival/case/player records excluded · {len(realm_counts)} realms</div>'
                "  </div>"
                '  <div class="obs-surface-card obs-kpi-card">'
                '    <div class="obs-kpi-label">Average Energy</div>'
                f'    <div class="obs-kpi-value">{avg_energy:.1f}'
                '      <span class="obs-kpi-unit">/ 100</span></div>'
                f'    <div class="obs-kpi-foot">Hunger {avg_hunger:.1f} · Social need {avg_social:.1f}</div>'
                "  </div>"
                '  <div class="obs-surface-card obs-kpi-card obs-kpi-blue">'
                '    <div class="obs-kpi-label">Dominant Activity</div>'
                f'    <div class="obs-kpi-value" style="font-size:1.22rem;">{html.escape(str(top_activity))}</div>'
                f'    <div class="obs-kpi-foot">{top_count} living citizens ({top_pct:.0f}%)</div>'
                "  </div>"
                "</div>"
            ),
        )

        # Activity Distribution & Eligibility Breakdown
        with solara.Div(classes=["obs-overview-mid-grid"]):
            with solara.Div(classes=["obs-surface-card"]):
                solara.HTML(
                    tag="div",
                    unsafe_innerHTML=(
                        '<div class="obs-section-head">'
                        '  <h2 class="obs-section-title">Living Activity Distribution</h2>'
                        f'  <span class="obs-badge obs-badge-lavender">Day {model.day} · {model.hour:02d}:{model.minute:02d}</span>'
                        "</div>"
                        f'<div class="obs-dist-list">{"".join(dist_rows_html)}</div>'
                    ),
                )

            with solara.Div(classes=["obs-surface-card"]):
                solara.HTML(
                    tag="div",
                    unsafe_innerHTML=(
                        '<div class="obs-section-head">'
                        '  <h2 class="obs-section-title">Threshold Pulse &amp; Eligibility</h2>'
                        '  <span class="obs-muted">Classification participation</span>'
                        "</div>"
                        '<div class="obs-needs-grid">'
                        '  <div class="obs-need-tile">'
                        f'    <div class="obs-need-num">{low_energy_count}</div>'
                        '    <div class="obs-need-lbl">Low Energy (&lt;25)</div>'
                        "  </div>"
                        '  <div class="obs-need-tile">'
                        f'    <div class="obs-need-num">{high_hunger_count}</div>'
                        '    <div class="obs-need-lbl">Hungry (≥70)</div>'
                        "  </div>"
                        '  <div class="obs-need-tile">'
                        f'    <div class="obs-need-num">{high_social_count}</div>'
                        '    <div class="obs-need-lbl">Seeking Social (≥65)</div>'
                        "  </div>"
                        "</div>"
                        f'<div class="obs-realm-list">{"".join(elig_rows_html)}</div>'
                    ),
                )

        # Population Time-Series Graphs (Side-by-Side Responsive Grid)
        with solara.Div(classes=["obs-charts-grid"]):
            with solara.Div(classes=["obs-surface-card"]):
                solara.HTML(
                    tag="div",
                    unsafe_innerHTML=(
                        '<div class="obs-section-head">'
                        '  <h2 class="obs-section-title">Population Activities</h2>'
                        '  <span class="obs-badge obs-badge-lavender">Entertainment &amp; Socializing</span>'
                        "</div>"
                    ),
                )
                with solara.Div(classes=["obs-chart-wrap"]):
                    activity_plot(model)

            with solara.Div(classes=["obs-surface-card"]):
                solara.HTML(
                    tag="div",
                    unsafe_innerHTML=(
                        '<div class="obs-section-head">'
                        '  <h2 class="obs-section-title">Population Energy</h2>'
                        '  <span class="obs-badge obs-badge-blue">Mean Living Citizen Energy</span>'
                        "</div>"
                    ),
                )
                with solara.Div(classes=["obs-chart-wrap"]):
                    energy_plot(model)


@solara.component
def EntertainmentAndFame(
    model: PopulationModel,
    on_inspect_citizen: Callable[[str], None],
):
    """Live Section XIX Entertainment Industry, 8-Axis Fame, Releases, Venues, Royalties & Sync Observatory."""
    update_counter.get()
    state = model._export_state()
    run_env = {
        "run_id": model.run_id,
        "name": model.run_name,
        "revision": model._revision,
        "calendar": model.calendar_config,
        "state": state,
    }
    snap = entertainment.industry_snapshot(run_env)
    metrics = snap["metrics"]
    orgs = snap["organizations"]
    artists = snap["artists"]
    fame_profiles = snap["fameProfiles"]
    tracks = snap["charts"]["songbirdTopTracks"]
    concerts = snap["concerts"]
    releases = snap["releases"]
    contracts = snap["contracts"]
    controversies = snap["controversies"]
    media_items = snap["mediaItems"]
    awards = snap["awards"]

    living = model.living_agents
    ent_employed = [
        c
        for c in living
        if any(
            kw in f"{c.primary_occupation} {getattr(c, 'affiliation', '')} {getattr(c, 'employment', '')}".casefold()
            for kw in (
                "artist",
                "music",
                "actor",
                "danc",
                "theatre",
                "model",
                "radio",
                "journal",
                "starstruck",
                "marlie",
                "limelight",
                "mirrora",
                "songbird",
                "marigold",
                "kaji",
            )
        )
    ]
    recent_tx = model.store.recent_transactions(model.run_id, 40) if getattr(model, "run_id", None) else []
    ent_tx = [
        tx
        for tx in recent_tx
        if any(
            k in str(tx.get("kind", "")).casefold() or k in str(tx.get("description", "")).casefold()
            for k in ("royalt", "concert", "audition", "sponsorship", "entertainment", "player_mirror", "ticket")
        )
    ]
    player_linked_artists = [a for a in artists if a.get("origin") == "player"]
    has_mirror_sync = any(tx.get("kind") == "player_mirror" for tx in recent_tx)

    # Mean across all 8 canonical fame axes
    axis_means: dict[str, float] = {}
    for axis in entertainment.FAME_AXES:
        vals = [float(a.get(axis, 0.0)) for a in artists]
        axis_means[axis] = round(sum(vals) / len(vals), 1) if vals else 0.0

    axis_bars_html = []
    for axis, avg_val in axis_means.items():
        pct = max(2.0, min(100.0, avg_val))
        axis_bars_html.append(
            '<div class="obs-dist-row">'
            f'  <div class="obs-dist-label"><span>{html.escape(axis)}</span></div>'
            '  <div class="obs-dist-track">'
            f'    <div class="obs-dist-fill" style="width:{pct:.1f}%;"></div>'
            "  </div>"
            f'  <div class="obs-dist-val">{avg_val:.1f} / 100</div>'
            "</div>"
        )

    # Venue utilization summary
    venue_map: dict[str, dict[str, float | int | str]] = {}
    for c in concerts:
        v_name = str(c.get("venue") or "Venue")
        entry = venue_map.setdefault(v_name, {"shows": 0, "sold": 0, "cap": 0, "gross": 0.0})
        entry["shows"] = int(entry["shows"]) + 1
        entry["sold"] = int(entry["sold"]) + int(c.get("ticketsSold", 0))
        entry["cap"] = int(entry["cap"]) + max(1, int(c.get("capacity", 180)))
        entry["gross"] = float(entry["gross"]) + float(c.get("grossRevenue", 0.0))

    venue_rows_html = []
    for v_name, st in venue_map.items():
        util = (int(st["sold"]) / max(1, int(st["cap"]))) * 100.0
        venue_rows_html.append(
            '<div class="obs-realm-row">'
            f"  <span><strong>{html.escape(v_name)}</strong> ({st['shows']} bookings)</span>"
            f'  <span class="obs-muted">{int(st["sold"]):,} / {int(st["cap"]):,} seats ({util:.0f}%) · {float(st["gross"]):,.0f} ₢</span>'
            "</div>"
        )
    if not venue_rows_html:
        venue_rows_html.append('<div class="obs-empty-state">Advance the simulation clock to populate live venue bookings and attendance.</div>')

    # Organization contract & roster counts
    org_contract_counts = Counter(c.get("orgId") for c in contracts if c.get("status") == "active")
    org_rows_html = []
    for org in orgs[:25]:
        oid = org["id"]
        c_count = org_contract_counts.get(oid, 0)
        org_rows_html.append(
            '<div class="obs-realm-row">'
            f"  <span><strong>{html.escape(org['name'])}</strong> <small class='obs-muted'>({html.escape(org['domain'])})</small></span>"
            f'  <span class="obs-muted">{html.escape(org["sector"])} · {c_count} active deal{"s" if c_count != 1 else ""}</span>'
            "</div>"
        )

    # Tracks & Radio table rows
    track_rows_html = []
    for idx, trk in enumerate(tracks[:8], start=1):
        sticker_badge = (
            f' · <span class="obs-badge obs-badge-lavender">{html.escape(str(trk.get("stickerEdition")))}</span>'
            if trk.get("stickerEdition")
            else ""
        )
        track_rows_html.append(
            '<div class="obs-realm-row">'
            f"  <span><strong>#{idx} {html.escape(str(trk.get('title')))}</strong> — {html.escape(str(trk.get('stageName')))}{sticker_badge}</span>"
            f'  <span class="obs-muted">{int(trk.get("streams", 0)):,} streams · {int(trk.get("radioSpins", 0))} Pop Sticker spins</span>'
            "</div>"
        )
    if not track_rows_html:
        track_rows_html.append('<div class="obs-empty-state">No tracks released yet in this run; step the world clock to trigger studio sessions.</div>')

    # Releases & Concerts feed
    schedule_rows_html = []
    for rel in releases[-5:]:
        schedule_rows_html.append(
            '<div class="obs-realm-row">'
            f"  <span>🎵 <strong>{html.escape(str(rel.get('platform', 'Songbird')))} Release</strong> · {html.escape(str(rel.get('status', 'scheduled')))}</span>"
            f'  <span class="obs-muted">Royalty split {float(rel.get("royaltyRate", 0.8)) * 100:.0f}%</span>'
            "</div>"
        )
    for con in concerts[-5:]:
        schedule_rows_html.append(
            '<div class="obs-realm-row">'
            f"  <span>🎟️ <strong>{html.escape(str(con.get('title') or con.get('venue')))}</strong> ({html.escape(str(con.get('status')))})</span>"
            f'  <span class="obs-muted">{int(con.get("ticketsSold", 0)):,} sold · {float(con.get("grossRevenue", 0.0)):,.0f} ₢</span>'
            "</div>"
        )
    if not schedule_rows_html:
        schedule_rows_html.append('<div class="obs-empty-state">No releases or performances scheduled yet in this run.</div>')

    # Controversies, Press & Radiance Awards
    press_rows_html = []
    for aw in awards[:2]:
        winners_str = ", ".join(w.get("stageName", "") for w in aw.get("winners", [])) or f"{len(aw.get('nominees', []))} nominees on ballot"
        press_rows_html.append(
            '<div class="obs-realm-row">'
            f"  <span>🏆 <strong>{html.escape(str(aw.get('awardCycleId')))}</strong> ({html.escape(str(aw.get('status')))})</span>"
            f'  <span class="obs-muted">{html.escape(winners_str)}</span>'
            "</div>"
        )
    for cnv in controversies[:4]:
        press_rows_html.append(
            '<div class="obs-realm-row">'
            f"  <span>⚠️ <strong>{html.escape(str(cnv.get('stageName')))}</strong>: {html.escape(str(cnv.get('topic')))}</span>"
            f'  <span class="obs-muted">{html.escape(str(cnv.get("status")))} (sev {cnv.get("severity")})</span>'
            "</div>"
        )
    for med in media_items[:5]:
        press_rows_html.append(
            '<div class="obs-realm-row">'
            f"  <span>📰 <strong>{html.escape(str(med.get('headline')))}</strong></span>"
            f'  <span class="obs-muted">{html.escape(str(med.get("kind", "press")))} · Day {int(med.get("dayIndex", 0)) + 1}</span>'
            "</div>"
        )
    if not press_rows_html:
        press_rows_html.append('<div class="obs-empty-state">Limelight press desk and Radiance Academy logs will appear as events unfold.</div>')

    tx_rows_html = []
    for tx in ent_tx[:8]:
        tx_rows_html.append(
            '<div class="obs-realm-row">'
            f"  <span><strong>{html.escape(str(tx.get('kind')))}</strong> — {html.escape(str(tx.get('description') or tx.get('character_id')))}</span>"
            f'  <span class="obs-muted">{float(tx.get("amount", 0.0)):+,.2f} ₢</span>'
            "</div>"
        )
    if not tx_rows_html:
        tx_rows_html.append('<div class="obs-empty-state">No entertainment royalty, ticket, or mirror ledger entries recorded yet in this run.</div>')

    sync_label = (
        f"Synchronized ({len(player_linked_artists)} player persona(s), credit mirror {'active' if has_mirror_sync else 'standby'})"
        if (player_linked_artists or has_mirror_sync)
        else f"Autonomous NPC Mode · Run {model.run_id[:8]} Ready for OS Link"
    )

    with solara.Div(classes=["obs-page"]):
        solara.HTML(
            tag="div",
            unsafe_innerHTML=(
                '<div class="obs-page-header">'
                "  <div>"
                '    <h1 class="obs-page-title">Entertainment &amp; Fame</h1>'
                '    <p class="obs-page-subtitle">'
                "      Live Section XIX industry telemetry: artists, 8-axis fame distribution, Songbird &amp; Pop Sticker charts, venue box office, royalties, and OS sync."
                "    </p>"
                "  </div>"
                '  <div class="obs-count-pill">'
                "    <span>🎭</span>"
                f"    <span><strong>{html.escape(sync_label)}</strong></span>"
                "  </div>"
                "</div>"
            ),
        )

        # KPI Cards
        solara.HTML(
            tag="div",
            unsafe_innerHTML=(
                '<div class="obs-kpi-grid">'
                '  <div class="obs-surface-card obs-kpi-card">'
                '    <div class="obs-kpi-label">Industry Workforce &amp; Artists</div>'
                f'    <div class="obs-kpi-value">{metrics["activeArtists"]}'
                f'      <span class="obs-kpi-unit">artists · {len(ent_employed)} staff</span></div>'
                f'    <div class="obs-kpi-foot">{metrics["organizationCount"]} Section XIX organizations · {metrics["activeContracts"]} active contracts</div>'
                "  </div>"
                '  <div class="obs-surface-card obs-kpi-card obs-kpi-blue">'
                '    <div class="obs-kpi-label">Streams &amp; Radio Airplay</div>'
                f'    <div class="obs-kpi-value">{metrics["totalStreams"]:,}'
                f'      <span class="obs-kpi-unit">streams</span></div>'
                f'    <div class="obs-kpi-foot">{metrics["totalTracks"]} catalog tracks · {metrics["totalRadioSpins"]:,} Pop Sticker spins</div>'
                "  </div>"
                '  <div class="obs-surface-card obs-kpi-card">'
                '    <div class="obs-kpi-label">Venues &amp; Ticket Sales</div>'
                f'    <div class="obs-kpi-value">{metrics["totalTicketsSold"]:,}'
                f'      <span class="obs-kpi-unit">tickets</span></div>'
                f'    <div class="obs-kpi-foot">{metrics["scheduledConcerts"]} scheduled · {metrics["completedConcerts"]} completed · {metrics["openAuditions"]} open calls</div>'
                "  </div>"
                '  <div class="obs-surface-card obs-kpi-card obs-kpi-blue">'
                '    <div class="obs-kpi-label">Box Office &amp; Royalties</div>'
                f'    <div class="obs-kpi-value">{metrics["totalBoxOfficeCredits"] + metrics["totalRoyaltiesCredits"]:,.0f}'
                '      <span class="obs-kpi-unit">₢</span></div>'
                f'    <div class="obs-kpi-foot">Box office {metrics["totalBoxOfficeCredits"]:,.0f} ₢ · Royalties {metrics["totalRoyaltiesCredits"]:,.0f} ₢</div>'
                "  </div>"
                "</div>"
            ),
        )

        # Row 1: 8-Axis Fame Distribution + Active Celebrity Roster (with Citizen Registry Inspector Jump)
        with solara.Div(classes=["obs-overview-mid-grid"]):
            with solara.Div(classes=["obs-surface-card"]):
                solara.HTML(
                    tag="div",
                    unsafe_innerHTML=(
                        '<div class="obs-section-head">'
                        '  <h2 class="obs-section-title">8-Axis Fame Distribution (Mean Across Active Roster)</h2>'
                        f'  <span class="obs-badge obs-badge-lavender">{len(artists)} Tracked Profiles</span>'
                        "</div>"
                        f'<div class="obs-dist-list">{"".join(axis_bars_html)}</div>'
                    ),
                )

            with solara.Div(classes=["obs-surface-card"]):
                solara.HTML(
                    tag="div",
                    unsafe_innerHTML=(
                        '<div class="obs-section-head">'
                        '  <h2 class="obs-section-title">Active Artists, Celebrities &amp; Community Reception</h2>'
                        '  <span class="obs-badge obs-badge-blue">Live Fame Roster</span>'
                        "</div>"
                    ),
                )
                if not fame_profiles:
                    solara.HTML(
                        tag="div",
                        unsafe_innerHTML='<div class="obs-empty-state">Step or Play the simulation to discover emerging artists from the citizen population.</div>',
                    )
                else:
                    for prof in fame_profiles[:8]:
                        cid = str(prof.get("characterId") or "")
                        rec_map = prof.get("communityReception", {})
                        with solara.Div(classes=["obs-realm-row"]):
                            solara.HTML(
                                tag="div",
                                unsafe_innerHTML=(
                                    f"<strong>{html.escape(str(prof.get('stageName')))}</strong> "
                                    f"<span class='obs-badge obs-badge-lavender'>{html.escape(str(prof.get('tier')))}</span>"
                                    f"<div class='obs-muted' style='font-size:0.76rem;'>"
                                    f"Rec {prof.get('recognition', 0):.1f} · Cred {prof.get('artisticCredibility', 0):.1f} · "
                                    f"Fav {prof.get('favorability', 0):.1f} · Critics {rec_map.get('criticsAndPeers', 0):.0f} · Fans {rec_map.get('dedicatedFans', 0):.0f}"
                                    "</div>"
                                ),
                            )
                            if cid and any(a.character_id == cid for a in model.agents):
                                solara.Button(
                                    label="Inspect Citizen",
                                    outlined=True,
                                    on_click=lambda target=cid: on_inspect_citizen(target),
                                    classes=["obs-btn-compact"],
                                )

        # Row 2: Songbird & Pop Sticker Activity + Venue Utilization & Schedule
        with solara.Div(classes=["obs-overview-mid-grid"]):
            with solara.Div(classes=["obs-surface-card"]):
                solara.HTML(
                    tag="div",
                    unsafe_innerHTML=(
                        '<div class="obs-section-head">'
                        '  <h2 class="obs-section-title">Songbird Streaming &amp; Pop Sticker Radio Charts</h2>'
                        '  <span class="obs-badge obs-badge-lavender">Catalog Telemetry</span>'
                        "</div>"
                        f'<div class="obs-realm-list">{"".join(track_rows_html)}</div>'
                    ),
                )

            with solara.Div(classes=["obs-surface-card"]):
                solara.HTML(
                    tag="div",
                    unsafe_innerHTML=(
                        '<div class="obs-section-head">'
                        '  <h2 class="obs-section-title">Venue Utilization, Releases &amp; Performances</h2>'
                        '  <span class="obs-badge obs-badge-blue">Box Office &amp; Schedule</span>'
                        "</div>"
                        f'<div class="obs-realm-list" style="margin-bottom:10px;">{"".join(venue_rows_html)}</div>'
                        f'<div class="obs-realm-list">{"".join(schedule_rows_html)}</div>'
                    ),
                )

        # Row 3: Reputation, Controversies & Awards + Financial Flows & Section XIX Organizations
        with solara.Div(classes=["obs-overview-mid-grid"]):
            with solara.Div(classes=["obs-surface-card"]):
                solara.HTML(
                    tag="div",
                    unsafe_innerHTML=(
                        '<div class="obs-section-head">'
                        '  <h2 class="obs-section-title">Limelight Press, Controversies &amp; Radiance Awards</h2>'
                        '  <span class="obs-badge obs-badge-lavender">Reputation &amp; Honors</span>'
                        "</div>"
                        f'<div class="obs-realm-list">{"".join(press_rows_html)}</div>'
                        '<div class="obs-section-head" style="margin-top:14px;">'
                        '  <h2 class="obs-section-title">Financial Flows, Royalties &amp; Sync Ledger</h2>'
                        "</div>"
                        f'<div class="obs-realm-list">{"".join(tx_rows_html)}</div>'
                    ),
                )

            with solara.Div(classes=["obs-surface-card"]):
                solara.HTML(
                    tag="div",
                    unsafe_innerHTML=(
                        '<div class="obs-section-head">'
                        f'  <h2 class="obs-section-title">Section XIX Entertainment Organizations ({len(orgs)})</h2>'
                        '  <span class="obs-badge obs-badge-blue">Canonical Registry</span>'
                        "</div>"
                        f'<div class="obs-realm-list" style="max-height:420px;overflow-y:auto;">{"".join(org_rows_html)}</div>'
                    ),
                )


@solara.component
def LivingWorldEngine(
    model: PopulationModel,
    selected_run_id: str | None,
    on_select_run: Callable[[str], None],
    on_load_run: Callable[[str], None],
    on_action: Callable | None = None,
):
    """Integrated calendar, routines, geography, work, economy, and social telemetry."""
    update_counter.get()
    date = model.current_world_date()
    living = model.living_agents
    employed = [
        citizen
        for citizen in living
        if citizen.primary_occupation
        and citizen.primary_occupation.casefold() not in ("unknown", "none")
    ]
    commuting = [citizen for citizen in living if citizen.activity == "Commuting"]
    total_savings = sum(citizen.savings for citizen in living)
    total_balances = sum(citizen.balance for citizen in living)
    living_count = max(1, len(living))
    average_hygiene = sum(citizen.hygiene_need for citizen in living) / living_count
    average_exercise = sum(citizen.exercise_need for citizen in living) / living_count
    average_leisure = sum(citizen.leisure_need for citizen in living) / living_count
    relationship_counts = Counter(
        link["kind"]
        for citizen in living
        for link in citizen.relationship_links
    )
    lifecycle_counts = Counter(citizen.life_stage for citizen in living)
    realm_counts = Counter(citizen.realm for citizen in living)
    event_names = [
        html.escape(event["name"])
        + (f" · {html.escape(event['realm'])}" if event.get("realm") else "")
        for event in date["events"]
    ]
    event_html = (
        " · ".join(event_names)
        if event_names
        else "No holiday or recurring event today"
    )

    calendar_drafts, set_calendar_drafts = solara.use_state({})
    calendar_text = calendar_drafts.get(
        model.run_id,
        json.dumps(model.calendar_config, ensure_ascii=False, indent=2),
    )

    apply_action = on_action or (lambda action: action())
    readonly = bool(model._extensions.get("realtime"))
    run_records = model.store.list_runs()
    run_ids = [record["RunId"] for record in run_records]
    active_selection = (
        selected_run_id if selected_run_id in run_ids else model.run_id
    )
    schedules = sorted(
        living,
        key=lambda citizen: (citizen.activity, citizen.name.casefold()),
    )[:12]
    schedule_rows = "".join(
        "<tr>"
        f"<td>{html.escape(citizen.name)}</td>"
        f"<td>{html.escape(citizen.schedule_mode)} · {html.escape(citizen.schedule_preset)}</td>"
        f"<td>{html.escape(citizen.activity)}</td>"
        f"<td>{html.escape(str(citizen.current_location.get('label') or 'Unassigned'))}"
        f"{', ' + html.escape(str(citizen.current_location.get('district'))) if citizen.current_location.get('district') else ''}</td>"
        f"<td>{html.escape(str(citizen.destination.get('label') or '—'))}</td>"
        f"<td>{html.escape(citizen.transport_mode or '—')}</td>"
        "</tr>"
        for citizen in schedules
    )
    institution_rows = "".join(
        "<div class='obs-realm-row'>"
        f"<span><strong>{html.escape(item['name'])}</strong></span>"
        f"<span class='obs-muted'>{html.escape(item['kind'].title())} · "
        f"{len(item['citizen_ids'])} citizens</span></div>"
        for item in model.institutions[:16]
    )
    if not institution_rows:
        institution_rows = (
            "<div class='obs-empty-state'>No institutions mapped.</div>"
        )
    recent_transactions = model.store.recent_transactions(model.run_id, 12)
    names_by_id = {citizen.character_id: citizen.name for citizen in model.agents}
    transaction_rows = "".join(
        "<tr>"
        f"<td>{html.escape(str(item['world_date']))}</td>"
        f"<td>{html.escape(names_by_id.get(item['character_id'], item['character_id']))}</td>"
        f"<td>{html.escape(str(item['kind']).title())}</td>"
        f"<td>{float(item['amount']):+.2f}</td>"
        f"<td>{html.escape(str(item['description']))}</td>"
        "</tr>"
        for item in recent_transactions
    )
    calendar_title = (
        f"Year {date['year']} · {html.escape(date['weekday'])}, "
        f"{html.escape(date['month'])} {date['day']} · {date['time']}"
    )
    realm_seasons = {
        str(item.get("name") or ""): str(item.get("season") or "")
        for item in model.world_reference["realms"]
    }
    realm_rows = "".join(
        f"<div class='obs-realm-row'><span>{html.escape(str(realm))}"
        f"{' · ' + html.escape(realm_seasons.get(str(realm), '')) if realm_seasons.get(str(realm)) else ''}</span>"
        f"<span class='obs-muted'>{count} citizens</span></div>"
        for realm, count in sorted(realm_counts.items())
    )
    lifecycle_text = " · ".join(
        f"{html.escape(stage)}: {count}"
        for stage, count in sorted(lifecycle_counts.items())
    )
    relationship_text = " · ".join(
        f"{html.escape(kind.title())}: {count}"
        for kind, count in sorted(relationship_counts.items())
    ) or "No linked relationships yet"

    with solara.Div(classes=["obs-page"]):
        solara.HTML(
            tag="div",
            unsafe_innerHTML=(
                '<div class="obs-page-header"><div>'
                '<h1 class="obs-page-title">Living World Engine</h1>'
                '<p class="obs-page-subtitle">One run-scoped clock coordinates citizen routines, '
                "travel, employment, institutions, relationships, and the economy.</p>"
                "</div>"
                f'<div class="obs-count-pill">{html.escape(str(date["season"]))} · '
                f"{html.escape(str(date.get('realm_climate') or 'Shared civil calendar'))}</div>"
                "</div>"
            ),
        )
        with solara.Div(classes=["obs-surface-card"]):
            solara.HTML(
                tag="div",
                unsafe_innerHTML=(
                    '<div class="obs-section-head"><div>'
                    '<h2 class="obs-section-title">World Calendar</h2>'
                    f'<span class="obs-muted">{calendar_title} · {html.escape(date["era_name"])}</span>'
                    "</div>"
                    f'<span class="obs-badge obs-badge-lavender">{event_html}</span>'
                    "</div>"
                ),
            )
        solara.HTML(
            tag="div",
            unsafe_innerHTML=(
                '<div class="obs-kpi-grid">'
                f'<div class="obs-surface-card obs-kpi-card"><div class="obs-kpi-label">Living Citizens</div><div class="obs-kpi-value">{len(living)}</div><div class="obs-kpi-foot">{len(model.agents) - len(living)} records excluded</div></div>'
                f'<div class="obs-surface-card obs-kpi-card obs-kpi-blue"><div class="obs-kpi-label">Employment</div><div class="obs-kpi-value">{len(employed)}</div><div class="obs-kpi-foot">Citizens with active occupations</div></div>'
                f'<div class="obs-surface-card obs-kpi-card"><div class="obs-kpi-label">Commuting</div><div class="obs-kpi-value">{len(commuting)}</div><div class="obs-kpi-foot">{html.escape(", ".join(sorted({c.transport_mode for c in commuting if c.transport_mode})) or "No active routes")}</div></div>'
                f'<div class="obs-surface-card obs-kpi-card obs-kpi-blue"><div class="obs-kpi-label">Economy</div><div class="obs-kpi-value">{total_balances:,.0f} cr</div><div class="obs-kpi-foot">Savings {total_savings:,.0f} cr · run ledger</div></div>'
                f'<div class="obs-surface-card obs-kpi-card"><div class="obs-kpi-label">Daily Needs</div><div class="obs-kpi-value">{(average_hygiene + average_exercise + average_leisure) / 3:.0f}</div><div class="obs-kpi-foot">Hygiene {average_hygiene:.0f} · Exercise {average_exercise:.0f} · Leisure {average_leisure:.0f}</div></div>'
                "</div>"
            ),
        )
        with solara.Div(classes=["obs-overview-mid-grid"]):
            with solara.Div(classes=["obs-surface-card"]):
                solara.HTML(
                    tag="div",
                    unsafe_innerHTML=(
                        '<div class="obs-section-head"><h2 class="obs-section-title">Schedules &amp; Destinations</h2>'
                        f'<span class="obs-muted">{html.escape(str(model.step_minutes))} in-game minutes / step</span></div>'
                        '<div class="obs-table-wrap"><table class="obs-table"><thead><tr>'
                        "<th>Citizen</th><th>Schedule</th><th>Activity</th><th>Current location</th><th>Destination</th><th>Transport</th>"
                        f"</tr></thead><tbody>{schedule_rows}</tbody></table></div>"
                    ),
                )
            with solara.Div(classes=["obs-surface-card"]):
                solara.HTML(
                    tag="div",
                    unsafe_innerHTML=(
                        '<div class="obs-section-head"><h2 class="obs-section-title">Institutions &amp; Population</h2>'
                        f'<span class="obs-muted">{len(model.institutions)} mapped institutions</span></div>'
                        f'<div class="obs-realm-list">{institution_rows}</div>'
                        f'<div class="obs-muted" style="margin-top:12px;">Life stages · {lifecycle_text}</div>'
                        f'<div class="obs-muted" style="margin-top:8px;">Relationships · {relationship_text}</div>'
                        f'<div class="obs-muted" style="margin-top:8px;">Realms · {realm_rows}</div>'
                    ),
                )
        with solara.Div(classes=["obs-surface-card"]):
            solara.HTML(
                tag="div",
                unsafe_innerHTML=(
                    '<div class="obs-section-head"><h2 class="obs-section-title">Experimental Run Persistence</h2>'
                    f'<span class="obs-badge obs-badge-blue">{html.escape(model.run_id[:8])} · '
                    "SQLite-backed, canonical records read-only</span></div>"
                ),
            )
            solara.Select(
                label="Saved run (experiments and history)",
                value=active_selection,
                values=run_ids,
                on_value=on_select_run,
            )
            with solara.Div(classes=["obs-sim-btn-group"]):
                solara.Button(
                    label="Save current run",
                    outlined=True,
                    on_click=lambda: apply_action(model.save),
                    disabled=readonly,
                    classes=["obs-ctrl-btn"],
                )
                solara.Button(
                    label="Load selected run",
                    color="primary",
                    on_click=lambda: on_load_run(active_selection),
                    disabled=not active_selection,
                    classes=["obs-ctrl-btn"],
                )
            solara.Select(
                label="In-game minutes per step",
                value=model.step_minutes,
                values=[15, 30, 60, 120],
                on_value=lambda value: apply_action(lambda: model.set_step_minutes(value)),
                disabled=readonly,
            )
            solara.InputTextArea(
                label="Calendar configuration (JSON draft; saved to this run when applied)",
                value=calendar_text,
                on_value=lambda val: set_calendar_drafts(
                    lambda prev: {**prev, model.run_id: val or ""}
                ),
                continuous_update=True,
                rows=10,
            )
            solara.Button(
                label="Apply calendar configuration",
                outlined=True,
                on_click=lambda: apply_action(lambda: model.configure_calendar(json.loads(calendar_text))),
                disabled=readonly,
                classes=["obs-ctrl-btn"],
            )
        with solara.Div(classes=["obs-surface-card"]):
            solara.HTML(
                tag="div",
                unsafe_innerHTML=(
                    '<div class="obs-section-head"><h2 class="obs-section-title">Recent Economic Transactions</h2>'
                    '<span class="obs-muted">Each entry belongs to the selected run.</span></div>'
                    '<div class="obs-table-wrap"><table class="obs-table"><thead><tr>'
                    "<th>World time</th><th>Citizen</th><th>Type</th><th>Amount</th><th>Memo</th>"
                    f"</tr></thead><tbody>{transaction_rows}</tbody></table></div>"
                ),
            )


@solara.component
def ToolbarClockStrip(model: PopulationModel, playing: bool, mode: str):
    """Isolated live clock component so toolbar buttons never re-render on simulation ticks."""
    update_counter.get()
    steps = _elapsed_steps(model)
    phase_icon, _ = _world_phase(model.hour)
    solara.HTML(
        tag="div",
        unsafe_innerHTML=(
            '<div class="obs-clock-strip">'
            '  <div class="obs-clock-pill">'
            f"    <span>{phase_icon} Day {model.day}</span>"
            "    <span>·</span>"
            f"    <span>{model.hour:02d}:{model.minute:02d}</span>"
            "    <span>·</span>"
            f"    <span>Step {steps}</span>"
            "  </div>"
            + (
                '<span class="obs-state-pill obs-state-running">● Live snapshot</span>'
                if mode == "live"
                else '<span class="obs-state-pill obs-state-paused">Historical snapshot</span>'
                if mode == "history"
                else '<span class="obs-state-pill obs-state-running">● Running</span>'
                if playing
                else '<span class="obs-state-pill obs-state-paused">⏸ Paused</span>'
            )
            + "</div>"
        ),
    )


@solara.component
def SidebarTelemetryFooter(model: PopulationModel, play_interval_ms: int):
    """Isolated sidebar status footer so navigation buttons stay static during fast playback."""
    update_counter.get()
    _, phase_name = _world_phase(model.hour)
    solara.HTML(
        tag="div",
        unsafe_innerHTML=(
            '<div class="obs-sidebar-footer">'
            f"  <div><strong>{ENGINE_NAME} {ENGINE_VERSION}</strong> · Seed {DEFAULT_SEED}</div>"
            f"  <div>Pace: {play_interval_ms} ms / step ({phase_name})</div>"
            "  <div>Canonical records read-only · run saves in miraverse.db</div>"
            "</div>"
        ),
    )


@solara.component
def Layout(children=[]):
    """Bypass Solara's default 400px-drawer AppLayout so the observatory fills 100% width with native scrolling."""
    return solara.Div(
        children=children,
        style={"width": "100%", "min-height": "100dvh"},
    )


@solara.component
def PopulationManagement(model: PopulationModel, allow_shared_writes: bool = False):
    """Solara Observatory view for Dynamic Population preview, validation, commit, demand fulfillment, and diagnostics."""
    update_counter.get()
    realm_choice, set_realm_choice = solara.use_state("All Realms (Balanced)")
    batch_count, set_batch_count = solara.use_state(5)
    residency_type, set_residency_type = solara.use_state("permanent")
    naming_style, set_naming_style = solara.use_state("mixed")
    sector_choice, set_sector_choice = solara.use_state("mixed")
    depth_choice, set_depth_choice = solara.use_state("Standard")
    seed_text, set_seed_text = solara.use_state("")
    preview_data, set_preview_data = solara.use_state(None)
    status_msg, set_status_msg = solara.use_state("")
    error_msg, set_error_msg = solara.use_state("")

    demand_sector, set_demand_sector = solara.use_state("retail_hospitality")
    demand_count, set_demand_count = solara.use_state(2)
    demand_result, set_demand_result = solara.use_state(None)

    summary = model.population_summary()
    realm_options = ["All Realms (Balanced)"] + [r["name"] for r in dynamic_population.REALM_METADATA]

    def _parse_seed() -> int | None:
        raw = str(seed_text or "").strip()
        return int(raw) if raw else None

    def handle_preview():
        set_error_msg("")
        set_status_msg("")
        try:
            req = dynamic_population.PopulationBatchRequest(
                count=int(batch_count),
                realm=None if realm_choice == "All Realms (Balanced)" else realm_choice,
                residencyType=residency_type,
                namingStyle=naming_style,
                sector=sector_choice,
                simulationDepth=depth_choice,
                seed=_parse_seed(),
            )
            res = model.preview_population_batch(req)
            set_preview_data(res)
            set_status_msg(
                f"Previewed and validated {res['previewCount']} citizens (Batch {res['batchId']}). Not yet committed to database."
            )
        except Exception as exc:
            set_error_msg(str(exc))

    def handle_preview_deficits():
        set_error_msg("")
        set_status_msg("")
        try:
            res = model.preview_deficit_fill(
                residency_type=residency_type,
                naming_style=naming_style,
                simulation_depth=depth_choice,
                seed=_parse_seed() or 42,
            )
            set_preview_data(res)
            set_status_msg(
                f"Previewed {res['previewCount']} {residency_type} citizens to fill dynamic deficits across all 8 realms (Batch {res['batchId']}). Not yet committed."
            )
        except Exception as exc:
            set_error_msg(str(exc))

    def handle_commit():
        if not allow_shared_writes:
            set_error_msg("Shared registry changes require explicit administration mode.")
            return
        if not preview_data or not preview_data.get("records"):
            return
        set_error_msg("")
        try:
            committed = model.commit_population_batch(
                preview_data["records"],
                batch_id=preview_data["batchId"],
                trigger_kind="manual",
                seed=_parse_seed(),
                persist_to_db=True,
            )
            set_preview_data(None)
            set_status_msg(
                f"Committed {committed['committedCount']} citizens (Batch {committed['batchId']}) to miraverse.db, MaidRegistry, and Mesa simulation."
            )
            force_update()
        except Exception as exc:
            set_error_msg(str(exc))

    def handle_demand():
        if not allow_shared_writes:
            set_error_msg("Shared registry changes require explicit administration mode.")
            return
        set_error_msg("")
        set_status_msg("")
        try:
            req = dynamic_population.DemandFulfillmentRequest(
                sector=demand_sector,
                neededCount=int(demand_count),
                realm=None if realm_choice == "All Realms (Balanced)" else realm_choice,
                residencyType=residency_type,
                namingStyle=naming_style,
                simulationDepth=depth_choice,
                commitToDb=True,
                seed=_parse_seed(),
            )
            res = model.fulfill_population_demand(req)
            set_demand_result(res)
            set_status_msg(
                f"Demand check ({res['sector']} / {res['realm']}): {res['existingEligibleCount']} existing eligible, "
                f"shortfall {res['shortfall']}, generated {res['generatedCount']}."
            )
            force_update()
        except Exception as exc:
            set_error_msg(str(exc))

    with solara.Column(gap="14px"):
        solara.Markdown("## Dynamic Population Management & Diagnostics")
        with solara.Row(gap="12px"):
            solara.Info(
                f"**Canonical Characters:** {summary['canonicalCount']} (protected) · "
                f"**Generated Permanent:** {summary['generatedPermanentCount']} · "
                f"**Visitors:** {summary['generatedVisitorCount']}"
            )
            solara.Info(
                f"**Total Simulated:** {summary['totalSimulatedCitizens']} ({summary['livingCitizensCount']} living) · "
                f"**Global Generated Cap:** {summary['globalGeneratedCap']}"
            )
            solara.Info(
                f"**Abstract Background Population (8 Realms):** {summary['totalAbstractBackgroundPopulation']:,}"
            )

        if error_msg:
            solara.Error(error_msg)
        if status_msg:
            solara.Success(status_msg)

        solara.Markdown("### Batch Generator (Preview → Validate → Commit)")
        with solara.Row(gap="10px"):
            solara.Select(label="Realm", value=realm_choice, values=realm_options, on_value=set_realm_choice)
            solara.InputInt(label="Count (1-50)", value=batch_count, on_value=set_batch_count)
            solara.Select(label="Residency", value=residency_type, values=list(dynamic_population.RESIDENCY_TYPES), on_value=set_residency_type)
            solara.Select(label="Naming Style", value=naming_style, values=list(dynamic_population.NAMING_STYLES), on_value=set_naming_style)
        with solara.Row(gap="10px"):
            solara.Select(label="Sector", value=sector_choice, values=["mixed", *dynamic_population.DEMAND_SECTORS], on_value=set_sector_choice)
            solara.Select(label="Simulation Depth", value=depth_choice, values=list(dynamic_population.SIMULATION_DEPTHS), on_value=set_depth_choice)
            solara.InputText(label="Optional Seed", value=seed_text, on_value=set_seed_text)
        with solara.Row(gap="10px"):
            solara.Button("Preview & Validate Batch", color="primary", on_click=handle_preview)
            solara.Button("Preview Deficit Fill (All 8 Realms)", color="primary", outlined=True, on_click=handle_preview_deficits)
            solara.Button(
                "Commit Batch to DB & Simulation",
                color="success",
                disabled=not allow_shared_writes or not (preview_data and preview_data.get("records")),
                on_click=handle_commit,
            )
            solara.Button(
                "Clear Preview",
                outlined=True,
                disabled=preview_data is None,
                on_click=lambda: set_preview_data(None),
            )

        if preview_data and preview_data.get("records"):
            if preview_data.get("warnings"):
                solara.Warning(" · ".join(preview_data["warnings"]))
            prev_rows = [
                f"| {r['name']} | `{r['maid']}` | {r['namingStyle']} | {r['age']} ({r['gender']}) | {r['currentRealm']} ({r['residencyType']}) | {r['occupation']} · {r['employer']} | {r['initialBalance']:.0f} cr | {r['simulationDepth']} |"
                for r in preview_data["records"][:25]
            ]
            solara.Markdown(
                f"#### Preview Batch `{preview_data['batchId']}` ({preview_data['previewCount']} validated citizens)\n"
                "| Name | Preview MAID | Naming | Age/Gender | Realm | Occupation & Employer | Balance | Depth |\n"
                "|---|---|---|---|---|---|---|---|\n" + "\n".join(prev_rows)
            )

        solara.Markdown("### Demand-Based Generation (Evaluates Existing Eligible Citizens First)")
        with solara.Row(gap="10px"):
            solara.Select(label="Demand Sector", value=demand_sector, values=list(dynamic_population.DEMAND_SECTORS), on_value=set_demand_sector)
            solara.InputInt(label="Needed Citizens", value=demand_count, on_value=set_demand_count)
            solara.Button("Evaluate & Fulfill Demand", color="primary", outlined=True, on_click=handle_demand, disabled=not allow_shared_writes)
        if demand_result:
            solara.Markdown(
                f"- **Last Demand Check:** Sector `{demand_result['sector']}` in `{demand_result['realm']}` — "
                f"Needed `{demand_result['neededCount']}`, Existing Eligible `{demand_result['existingEligibleCount']}`, "
                f"Shortfall `{demand_result['shortfall']}`, Newly Generated `{demand_result['generatedCount']}`."
            )

        realm_rows = [
            f"| {r['realmName']} (`{r['regionCode']}`) | {r['canonical']} | {r['generatedPermanent']} / {r['targetPermanent']} | "
            f"{r['generatedVisitors']} / {r['targetVisitors']} | {r['abstractBackgroundPopulation']:,} | {r['maxGenerationPerDay']}/day | "
            f"{'In' if r['allowInMigration'] else '-'}/{'Out' if r['allowOutMigration'] else '-'} |"
            for r in summary["realmBreakdown"]
        ]
        solara.Markdown(
            "### Realm Residency, Targets & Abstract Background Statistics\n"
            "| Realm | Canonical | Permanent (Cur/Target) | Visitors (Cur/Target) | Abstract Bg Pop | Daily Limit | Migration |\n"
            "|---|---|---|---|---|---|---|\n" + "\n".join(realm_rows)
        )

        depth_summary = " · ".join(f"{k}: `{v}`" for k, v in summary["simulationDepths"].items())
        occ_rows = [f"| {o['occupation']} | {o['count']} |" for o in summary["topOccupations"][:10]]
        solara.Markdown(
            f"### Simulation Depth & Top Occupations\n- **Simulation Depths:** {depth_summary}\n\n"
            "| Occupation | Citizens |\n|---|---|\n" + "\n".join(occ_rows)
        )

        if summary["generationHistory"]:
            hist_rows = [
                f"| `{h['batchId']}` | {h['triggerKind']} | {h['realm']} | {h['existingEligibleCount']} | {h['generatedCount']}/{h['requestedCount']} | {h['residencyType']} | {h['createdAt']} |"
                for h in summary["generationHistory"][:12]
            ]
            solara.Markdown(
                "### Generation History\n"
                "| Batch ID | Trigger | Realm | Existing Eligible | Generated/Req | Residency | Created At |\n"
                "|---|---|---|---|---|---|---|\n" + "\n".join(hist_rows)
            )


@solara.component
def SystemsDiagnostics(model: PopulationModel):
    """Unified Solara diagnostics for intelligence, networks, institutions, validation, and performance."""
    update_counter.get()
    stats = npc_intelligence.population_statistics(model)
    net = model.social_network.summary() if hasattr(model, "social_network") else {"nodes": 0, "edges": 0, "density": 0.0, "circleCount": 0, "asymmetricPairs": 0, "topInfluencers": []}
    perf = getattr(model, "_perf_stats", {"lastStepMs": 0.0, "avgStepMs": 0.0, "stepsTimed": 0})
    workflows = model._extensions.get("institutional_workflows", [])
    schedules = model._extensions.get("institutional_schedules", [])
    val_errors = model._extensions.get("validation_errors", [])
    diffs = model._extensions.get("state_diffs", [])
    txs = model.store.recent_transactions(model.run_id, 15) if model.run_id else []
    audit = analyze_population_integrity(model.agents)
    living = list(model.living_agents)

    with solara.Column(gap="14px"):
        solara.Markdown("## Systems Diagnostics & Intelligence Observatory")
        with solara.Row(gap="12px"):
            solara.Info(
                f"**Performance:** last {perf.get('lastStepMs', 0):.2f} ms · avg {perf.get('avgStepMs', 0):.2f} ms ({perf.get('stepsTimed', 0)} steps)"
            )
            solara.Info(
                f"**NetworkX Graph:** {net.get('nodes', 0)} nodes · {net.get('edges', 0)} directed edges · "
                f"{net.get('circleCount', 0)} circles · {net.get('asymmetricPairs', 0)} asymmetric pairs"
            )
            solara.Info(
                f"**Institutions & Integrity:** {len(workflows)} workflows · {len(schedules)} OR-Tools schedules · "
                f"{len(val_errors)} validation errors · {audit.get('actionable_citizens', 0)} DB integrity flags"
            )

        pers = stats.get("personalityMeans", {})
        solara.Markdown(
            "### Personality Means (NumPy) & Population State\n"
            f"- **Living Citizens:** {stats['livingCount']} | **Energy Mean:** {stats['energy']['mean']} | "
            f"**Hunger Mean:** {stats['hunger']['mean']} | **Balance Median:** {stats['balance']['median']} cr\n"
            + "- **Personality Vector:** "
            + " · ".join(f"{k}: `{v}`" for k, v in pers.items())
        )

        # Sample NPC Decisions, Goals, Memory & Subjective Knowledge
        sample_rows = []
        for c in living[:12]:
            goals = ", ".join(g.get("kind", "") for g in getattr(c, "active_goals", [])) or "none"
            mem_cnt = len(getattr(c, "selective_memory", []))
            know_cnt = len(getattr(c, "subjective_knowledge", {}))
            sample_rows.append(
                f"| {c.name} | {c.activity} | {getattr(c, 'last_decision_reason', '') or '-'} | {goals} | {mem_cnt} mem / {know_cnt} facts | {c.balance:.1f} |"
            )
        if sample_rows:
            solara.Markdown(
                "### NPC Decisions, Active Goals, Memory & Knowledge\n"
                "| Citizen | Activity | py-trees Reason | Active Goals | Memory / Knowledge | Balance |\n"
                "|---|---|---|---|---|---|\n" + "\n".join(sample_rows)
            )

        if workflows:
            wf_rows = [f"| {w.get('domain')} | {w.get('title')} | `{w.get('state')}` | {w.get('institution') or '-'} |" for w in workflows[-10:]]
            solara.Markdown(
                "### Institutional Lifecycles (Transitions)\n"
                "| Domain | Title | State | Institution |\n|---|---|---|---|\n" + "\n".join(wf_rows)
            )

        if txs:
            tx_rows = [f"| {t.get('world_date', t.get('WorldDate', ''))} | {t.get('character_id', t.get('CharacterId', ''))} | {t.get('kind', t.get('Kind', ''))} | {t.get('amount', t.get('Amount', 0))} |" for t in txs[:10]]
            solara.Markdown(
                "### Recent Financial Transactions\n"
                "| Date | Citizen | Kind | Amount |\n|---|---|---|---|\n" + "\n".join(tx_rows)
            )

        if val_errors:
            err_lines = "\n".join(f"- `{e.get('context')}`: {e.get('message')} ({e.get('at')})" for e in val_errors[-8:])
            solara.Warning(f"**Recent Pydantic Validation Errors ({len(val_errors)}):**\n{err_lines}")

        if diffs:
            latest = diffs[-1]
            solara.Markdown(
                f"### Latest DeepDiff Checkpoint (Ticks {latest.get('fromTick')} → {latest.get('toTick')})\n"
                f"- Values changed: `{latest.get('valuesChangedCount', 0)}` | Added: `{latest.get('itemsAddedCount', 0)}` | Removed: `{latest.get('itemsRemovedCount', 0)}`"
            )



@solara.component
def CitizenIntelligence(model, on_inspect):
    update_counter.get()
    citizens = sorted(model.living_agents, key=lambda c: c.name.casefold())
    labels = {f"{c.name} [{c.character_id}]": c for c in citizens}
    choice, set_choice = solara.use_state("")
    if not labels:
        solara.Info("No eligible citizens in this run.")
        return
    selected = choice if choice in labels else next(iter(labels))
    c = labels[selected]
    solara.Markdown("# Citizen Intelligence")
    solara.Select(label="Inspect a citizen", values=list(labels), value=selected, on_value=set_choice)
    solara.Button("Open full citizen profile", on_click=lambda: on_inspect(c.character_id))
    with solara.Row():
        solara.Markdown(f"**Activity:** {c.activity}  |  **Realm:** {c.realm}  |  **Depth:** {c.simulation_depth}")
    solara.Markdown(f"**Decision rationale:** {c.last_decision_reason or 'No decision recorded yet.'}")
    with solara.Div(classes=["obs-surface-card"]):
        solara.Markdown("### Current needs")
        for label, value in [("Energy", c.energy), ("Hunger", c.hunger), ("Social need", c.social_need), ("Hygiene need", c.hygiene_need), ("Exercise need", c.exercise_need), ("Leisure need", c.leisure_need)]:
            v = max(0, min(100, float(value)))
            solara.HTML(tag="div", unsafe_innerHTML=f'<div style="display:flex;justify-content:space-between"><span>{label}</span><span>{v:.1f}/100</span></div><div style="height:8px;background:var(--obs-surface-alt);border-radius:4px;margin:5px 0 12px"><div style="height:100%;width:{v}%;background:var(--obs-lavender-light);border-radius:4px"></div></div>')
    with solara.Div(classes=["obs-surface-card"]):
        solara.Markdown("### Goals and recent selective memory")
        solara.Markdown("**Goals**")
        for goal in c.active_goals[:12]:
            solara.HTML(tag="div", unsafe_innerHTML=html.escape(str(goal)))
        if not c.active_goals: solara.Markdown("No active goals recorded.")
        solara.Markdown("**Memory**")
        for memory in c.selective_memory[-12:][::-1]:
            solara.HTML(tag="div", unsafe_innerHTML=html.escape(str(memory)))
        if not c.selective_memory: solara.Markdown("No memories recorded yet.")
    graph = model.social_network.graph
    summary = model.social_network.summary()
    solara.Markdown(f"### Social network | {summary['nodes']} nodes · {summary['edges']} directed links")
    if c.character_id not in graph:
        solara.Info("No network data for this citizen.")
        return
    edges = list(graph.out_edges(c.character_id, data=True)) + list(graph.in_edges(c.character_id, data=True))
    peers = sorted(set(graph.successors(c.character_id)) | set(graph.predecessors(c.character_id)))
    shown = peers[:12]
    if shown:
        svg = ['<svg viewBox="0 0 680 420" role="img" aria-label="Selected citizen and direct social connections" style="width:100%;max-height:420px">']
        for i, cid in enumerate(shown):
            angle = 2*math.pi*i/len(shown)-math.pi/2
            x, y = 340+245*math.cos(angle), 210+145*math.sin(angle)
            svg.append(f'<line x1="340" y1="210" x2="{x:.1f}" y2="{y:.1f}" stroke="currentColor" opacity=".30"/>')
            svg.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="7" fill="#7398d4"/>')
            name=html.escape(str(graph.nodes[cid].get("name",cid))[:27])
            svg.append(f'<text x="{x:.1f}" y="{y+20:.1f}" text-anchor="middle" font-size="11" fill="currentColor">{name}</text>')
        svg.append(f'<circle cx="340" cy="210" r="14" fill="#9475cd"/><text x="340" y="235" font-size="13" text-anchor="middle" fill="currentColor">{html.escape(c.name)}</text></svg>')
        solara.HTML(tag="div", unsafe_innerHTML="".join(svg))
        solara.Markdown(f"Showing {len(shown)} of {len(peers)} direct connections; detailed links below preserve direction.")
    else:
        solara.Info("No direct relationships recorded yet.")
    rows=[]
    for u,v,d in edges[:60]:
        vals=[graph.nodes[u].get("name",u),graph.nodes[v].get("name",v),d.get("kind",""),d.get("trust",""),d.get("affection",""),d.get("respect","")]
        rows.append(vals)
    telemetry_table(["From","To","Relationship","Trust","Affection","Respect"],rows)


def telemetry_table(headers, rows):
    head="".join(f"<th>{html.escape(str(x))}</th>" for x in headers)
    body="".join("<tr>"+"".join(f"<td>{html.escape(str(x))}</td>" for x in row)+"</tr>" for row in rows)
    if not rows:
        body=f'<tr><td colspan="{len(headers)}">No records yet.</td></tr>'
    solara.HTML(tag="div",unsafe_innerHTML=f'<div class="obs-table-wrap"><table class="obs-table"><thead><tr>{head}</tr></thead><tbody>{body}</tbody></table></div>')


@solara.component
def ActivityTimeline(model):
    update_counter.get()
    solara.Markdown("# Activity Timeline")
    solara.Markdown("Recorded run events and ledger activity. No fictional events are generated by this view.")
    names={c.character_id:c.name for c in model.agents}
    solara.Markdown("### World events (latest 100)")
    events=world_services.list_events(model).get("events",[])
    telemetry_table(["World date","Kind","Event","Description"], [[e.get("worldDate", ""),e.get("kind",""),e.get("title",""),e.get("description","")] for e in reversed(events)])
    solara.Markdown("### Economic activity (latest 60)")
    tx=model.store.recent_transactions(model.run_id,60) if model.run_id else []
    telemetry_table(["World date","Citizen","Kind","Amount","Description"], [[t.get("world_date",""),names.get(t.get("character_id"),t.get("character_id")),t.get("kind",""),t.get("amount",0),t.get("description","")] for t in tx])
    solara.Markdown("### Current realm activity")
    counts=Counter((c.realm,c.activity) for c in model.living_agents)
    telemetry_table(["Realm","Activity","Citizens"], [[realm,activity,count] for (realm,activity),count in sorted(counts.items())])


@solara.component
def EnvironmentOverview(model):
    update_counter.get()
    solara.Markdown("# Environment and wildlife")
    solara.Markdown("Shared ecological registry, not an independent experimental wildlife simulation.")
    realms=["All realms"]+sorted({str(c.realm) for c in model.living_agents})
    realm, set_realm=solara.use_state("All realms")
    transport, set_transport=solara.use_state(False)
    solara.Select(label="Realm",values=realms,value=realm if realm in realms else "All realms",on_value=set_realm)
    solara.Checkbox(label="Transport-capable fauna only",value=transport,on_value=set_transport)
    try:
        summary=species_genetics.list_wildlife_summary(model.database,realm=None if realm=="All realms" else realm,transport_only=transport)
    except Exception as error:
        solara.Warning(f"Wildlife registry unavailable: {error}")
        return
    solara.Markdown(f"**Population records:** {summary['count']} | **Ordinary:** {summary['ordinaryCount']} | **Magical:** {summary['magicalCount']}")
    telemetry_table(["Species","Realm","Habitat","Estimated count","Conservation","Migration"],[[p.get("name"),p.get("realm"),p.get("habitat_zone"),p.get("estimated_population"),p.get("conservation_status"),p.get("migration_status")] for p in summary["populations"]])


@solara.component
def Page():
    """Wait for the authoritative live run instead of silently creating an experiment."""
    solara.Title("Miraverse Population Observatory")
    initial, set_initial = solara.use_state(None)
    message, set_message = solara.use_state("Waiting for the Living World service to initialize its saved run.")

    def attach(cancel: threading.Event):
        if initial is not None:
            return
        while not cancel.is_set():
            try:
                pointer = live_pointer(RUN_DATABASE)
                if pointer:
                    loaded = PopulationModel(database=RUN_DATABASE, run_id=pointer[0])
                    if loaded._extensions.get("realtime"):
                        set_initial(loaded)
                        return
            except Exception as error:
                set_message(f"Waiting for the live snapshot: {error}")
            if cancel.wait(2):
                return

    solara.use_thread(attach, dependencies=[initial is None], intrusive_cancel=False)
    if initial is None:
        solara.Markdown("# Miraverse World Observatory")
        solara.Info(message)
        solara.Markdown("Start MiraverseOSx using the existing all-services launcher. No experimental run is created while waiting.")
    else:
        ObservatoryPage(initial)


@solara.component
def ObservatoryPage(initial_model: PopulationModel):
    """Existing Observatory shell with explicit live and experiment modes."""
    solara.Title("Miraverse Population Observatory")
    solara.Style(OBSERVATORY_CSS)

    theme_pref = solara.use_trait_observe(solara.lab.theme, "dark")
    dark_effective = solara.lab.use_dark_effective()
    is_dark = bool(dark_effective) if theme_pref is None else bool(theme_pref)

    model, set_model = solara.use_state(initial_model)
    mode, set_mode = solara.use_state("live")
    mode_ref = solara.use_ref(mode)
    mode_ref.current = mode
    admin_enabled, set_admin_enabled = solara.use_state(False)
    live_notice, set_live_notice = solara.use_state("")

    nav_state, set_nav_state = solara.use_state(("World Overview", None))
    current_page, selected_citizen_id = nav_state
    sidebar_open, set_sidebar_open = solara.use_state(True)
    selected_run_id, set_selected_run_id = solara.use_state(model.run_id)

    playing, set_playing = solara.use_state(False)
    play_interval_ms, set_play_interval_ms = solara.use_state(300)
    reset_generation, set_reset_generation = solara.use_state(0)
    override_revision, set_override_revision = solara.use_state(0)
    persistence_notice, set_persistence_notice = solara.use_state("")

    step_lock = solara.use_memo(threading.Lock, [])
    model_ref = solara.use_ref(model)
    playing_ref = solara.use_ref(playing)
    interval_ref = solara.use_ref(play_interval_ms)

    model_ref.current = model
    playing_ref.current = playing
    interval_ref.current = play_interval_ms

    def run_model_action(action):
        if mode_ref.current != "experiment" or model_ref.current._extensions.get("realtime"):
            set_persistence_notice("Live and historical snapshots cannot be changed from the Observatory.")
            return
        try:
            action()
            set_persistence_notice("")
        except RunConflictError:
            playing_ref.current = False
            set_playing(False)
            current = model_ref.current
            loaded = PopulationModel(seed=DEFAULT_SEED, database=current.store.database, run_id=current.run_id)
            model_ref.current = loaded
            set_model(loaded)
            set_selected_run_id(loaded.run_id)
            set_persistence_notice("Another client updated this run. Its latest saved state has been loaded; the conflicting local action was not saved. Retry your action to continue.")
        except ValueError as error:
            set_persistence_notice(str(error))
        force_update()

    def simulation_worker(cancel: threading.Event):
        if not playing_ref.current:
            return
        while not cancel.is_set() and playing_ref.current:
            wait_seconds = max(0.02, interval_ref.current / 1000.0)
            if cancel.wait(timeout=wait_seconds):
                break
            if cancel.is_set() or not playing_ref.current or mode_ref.current != "experiment":
                break
            with step_lock:
                if cancel.is_set() or not playing_ref.current or mode_ref.current != "experiment":
                    break
                active_model = model_ref.current
                run_model_action(active_model.step)
                if not getattr(active_model, "running", True):
                    playing_ref.current = False
                    set_playing(False)
            force_update()

    # Managed single background loop per session; auto-cancels on pause, reset, or unmount
    solara.use_thread(
        simulation_worker,
        dependencies=[playing, reset_generation],
        intrusive_cancel=False,
    )

    def handle_toggle_play():
        if mode_ref.current != "experiment" or admin_enabled or model_ref.current._extensions.get('realtime'):
            return
        next_state = not playing_ref.current
        playing_ref.current = next_state
        set_playing(next_state)
        run_model_action(lambda: model_ref.current.set_playing(next_state))

    def handle_step():
        if mode_ref.current != "experiment" or admin_enabled or model_ref.current._extensions.get('realtime'):
            return
        if playing_ref.current:
            return
        with step_lock:
            run_model_action(model_ref.current.step)
        force_update()

    def live_worker(cancel: threading.Event):
        while not cancel.wait(5):
            if mode_ref.current != "live":
                continue
            with step_lock:
                if cancel.is_set() or mode_ref.current != "live":
                    continue
                try:
                    pointer = live_pointer(RUN_DATABASE)
                    if not pointer:
                        set_live_notice("Waiting for the current live run; displaying the last snapshot.")
                        continue
                    active = model_ref.current
                    if pointer != (active.run_id, active._revision):
                        loaded = PopulationModel(database=RUN_DATABASE, run_id=pointer[0])
                        if not loaded._extensions.get("realtime"):
                            raise ValueError("Live pointer does not identify a real-time run.")
                        model_ref.current = loaded
                        set_model(loaded)
                        set_selected_run_id(loaded.run_id)
                        force_update()
                    set_live_notice("")
                except Exception as error:
                    set_live_notice(f"Snapshot refresh will retry: {error}")
    solara.use_thread(live_worker, dependencies=[reset_generation], intrusive_cancel=False)

    def stop_experiment():
        playing_ref.current = False
        set_playing(False)
        if mode_ref.current == "experiment" and not model_ref.current._extensions.get("realtime"):
            run_model_action(lambda: model_ref.current.set_playing(False))

    def switch_model(loaded, target_mode):
        mode_ref.current = target_mode
        set_mode(target_mode)
        set_admin_enabled(False)
        set_live_notice("")
        model_ref.current = loaded
        set_model(loaded)
        set_selected_run_id(loaded.run_id)
        set_reset_generation(lambda g: g + 1)
        force_update()

    def handle_reset():
        with step_lock:
            stop_experiment()
            try:
                fresh_model = PopulationModel(seed=DEFAULT_SEED, database=RUN_DATABASE)
                switch_model(fresh_model, "experiment")
            except Exception as error:
                set_persistence_notice(str(error))

    def handle_live():
        with step_lock:
            try:
                pointer = live_pointer(RUN_DATABASE)
                if not pointer:
                    set_persistence_notice("The Living World service has not initialized a live run.")
                    return
                loaded = PopulationModel(database=RUN_DATABASE, run_id=pointer[0])
                if not loaded._extensions.get("realtime"):
                    raise ValueError("Live pointer does not identify a real-time run.")
                stop_experiment()
                switch_model(loaded, "live")
            except Exception as error:
                set_persistence_notice(str(error))

    def handle_load_run(run_id: str):
        if not run_id:
            return
        with step_lock:
            try:
                pointer = live_pointer(RUN_DATABASE)
                loaded = PopulationModel(seed=DEFAULT_SEED, database=RUN_DATABASE, run_id=run_id)
                stop_experiment()
                target = ("live" if pointer and pointer[0] == run_id else "history") if loaded._extensions.get("realtime") else "experiment"
                switch_model(loaded, target)
            except Exception as error:
                set_persistence_notice(str(error))

    def set_current_page(target_page: str):
        set_admin_enabled(False)
        set_nav_state(lambda prev: (target_page, prev[1]))

    def set_selected_citizen_id(cid: str | None):
        set_nav_state(lambda prev: (prev[0], cid))

    def handle_inspect_from_integrity(character_id: str):
        set_nav_state(("Citizen Registry", character_id))

    def handle_edit_citizen(character_id: str):
        set_admin_enabled(False)
        set_nav_state(("Population Editor", character_id))

    audit_summary = solara.use_memo(
        lambda: analyze_population_integrity(model.agents),
        [model, override_revision],
    )
    staged_count = solara.use_memo(
        lambda: len(load_all_overrides()),
        [override_revision],
    )
    living_count = len(model.living_agents)

    shell_classes = ["obs-shell"]
    if theme_pref is True:
        shell_classes.append("theme-dark")
    elif theme_pref is False:
        shell_classes.append("theme-light")

    with solara.Div(classes=shell_classes):
        # Horizontal Top Simulation Toolbar
        with solara.Div(classes=["obs-toolbar"]):
            with solara.Div(classes=["obs-toolbar-brand"]):
                solara.Button(
                    icon_name="mdi-menu",
                    icon=True,
                    on_click=lambda: set_sidebar_open(not sidebar_open),
                    classes=["obs-icon-toggle"],
                )
                solara.HTML(
                    tag="div",
                    style="display: flex; align-items: center; gap: 10px;",
                    unsafe_innerHTML=(
                        '<div class="obs-brand-mark" aria-hidden="true">M</div>'
                        '<span class="obs-brand-title">Miraverse Observatory</span>'
                    ),
                )

            ToolbarClockStrip(model, playing, mode)
            with solara.Div(classes=["obs-sim-btn-group"]):
                solara.Button("Live World", color="primary", outlined=mode != "live", on_click=handle_live)
                solara.Button("New Experiment", outlined=True, on_click=handle_reset)

            with solara.Div(classes=["obs-toolbar-controls"]):
                with solara.Div(classes=["obs-sim-btn-group"]):
                    solara.Button(
                        label="❚❚ Pause" if playing else "▶ Play",
                        color="primary",
                        on_click=handle_toggle_play,
                        disabled=mode != "experiment" or admin_enabled or not getattr(model, "running", True),
                        classes=["obs-ctrl-btn"],
                    )
                    solara.Button(
                        label="⏭ Step",
                        outlined=True,
                        on_click=handle_step,
                        disabled=mode != "experiment" or admin_enabled or playing or not getattr(model, "running", True),
                        classes=["obs-ctrl-btn"],
                    )

                with solara.Div(classes=["obs-speed-group"]):
                    solara.HTML(
                        tag="span",
                        unsafe_innerHTML='<span class="obs-speed-label">Speed</span>',
                    )
                    for label, ms in SPEED_PRESETS:
                        is_speed = play_interval_ms == ms
                        btn_classes = ["obs-speed-btn"]
                        if is_speed:
                            btn_classes.append("obs-speed-btn-active")
                        solara.Button(
                            label=label,
                            text=not is_speed,
                            on_click=lambda interval=ms: set_play_interval_ms(interval),
                            disabled=mode != "experiment" or admin_enabled,
                            classes=btn_classes,
                        )

                solara.lab.ThemeToggle(enable_auto=True)

        # Body: Compact Sidebar + Full-Width Main View
        body_classes = ["obs-body"]
        if not sidebar_open:
            body_classes.append("sidebar-collapsed")

        with solara.Div(classes=body_classes):
            if sidebar_open:
                with solara.Div(classes=["obs-sidebar"]):
                    with solara.Div():
                        solara.HTML(
                            tag="div",
                            unsafe_innerHTML='<div class="obs-nav-section-label">Observatory Views</div>',
                        )
                        with solara.Div(classes=["obs-nav-list"]):
                            nav_badges = {
                                "World Overview": f"{living_count}/{len(model.agents)}",
                                "Living World Engine": f"{len(model.institutions)}",
                                "Entertainment & Fame": f"{len(model._extensions.get('artists', []))}/{len(entertainment.load_entertainment_organizations())}",
                                "Population Management": f"{sum(1 for a in model.agents if getattr(a, 'record_status', '') in ('generated', 'procedural'))}",
                                "Systems Diagnostics": f"{len(model._extensions.get('validation_errors', []))} err",
                                "Citizen Registry": f"{len(model.agents)}",
                                "Data Integrity": f"{audit_summary['actionable_citizens']}",
                                "Population Editor": f"{staged_count}",
                            }
                            nav_badges.update({"Citizen Intelligence": str(living_count), "Activity Timeline": str(len(model._extensions.get("events", []))), "Environment": ""})
                            groups = {
                                "World Overview": "World monitoring", "Activity Timeline": "World monitoring", "Environment": "World monitoring",
                                "Citizen Registry": "Citizen intelligence", "Citizen Intelligence": "Citizen intelligence",
                                "Living World Engine": "Society and economy", "Entertainment & Fame": "Society and economy",
                                "Population Management": "Administration and diagnostics", "Population Editor": "Administration and diagnostics", "Data Integrity": "Administration and diagnostics", "Systems Diagnostics": "Administration and diagnostics",
                            }
                            ordered = sorted(NAV_PAGES, key=lambda item: list(dict.fromkeys(groups.values())).index(groups[item[0]]))
                            last_group = None
                            for page_title, icon in ordered:
                                if groups[page_title] != last_group:
                                    last_group = groups[page_title]
                                    solara.HTML(tag="div", unsafe_innerHTML=f'<div class="obs-nav-section-label">{html.escape(last_group)}</div>')
                                active = current_page == page_title
                                nav_cls = ["obs-nav-btn"]
                                if active:
                                    nav_cls.append("obs-nav-btn-active")
                                solara.Button(
                                    label=f"{icon}  {page_title}" + (f" ({nav_badges[page_title]})" if nav_badges[page_title] else ""),
                                    text=True,
                                    on_click=lambda target=page_title: set_current_page(
                                        target
                                    ),
                                    classes=nav_cls,
                                )

                    SidebarTelemetryFooter(model, play_interval_ms)

            with solara.Div(classes=["obs-main"]):
                if mode == "live":
                    solara.Info(f"LIVE WORLD | Revision {model._revision} | API advances the clock; this view follows saved snapshots every 5 seconds.")
                elif mode == "history":
                    solara.Info("HISTORICAL LIVE RUN | Read-only snapshot. Select Live World to follow the current run.")
                else:
                    solara.Info(f"EXPERIMENT | {model.run_name} | Manual clock and run-scoped state. Shared registry writes are disabled unless explicitly enabled below.")
                if live_notice:
                    solara.Warning(live_notice)
                if persistence_notice:
                    solara.Warning(persistence_notice)
                if current_page in ("Population Management", "Population Editor") and mode == "experiment" and not playing:
                    solara.Checkbox(label="Enable shared registry administration (changes affect all runs)", value=admin_enabled, on_value=set_admin_enabled)
                    if admin_enabled:
                        solara.Warning("Administration is not isolated: commits change the authoritative database or shared staging file. Playback is disabled while enabled.")
                with solara.Div().key(f"route-{mode}-{current_page}-{model.run_id}"):
                    if current_page == "World Overview":
                        WorldOverview(model, is_dark=is_dark)
                    elif current_page == "Living World Engine":
                        LivingWorldEngine(
                            model,
                            selected_run_id,
                            on_select_run=set_selected_run_id,
                            on_load_run=handle_load_run,
                            on_action=run_model_action,
                        )
                    elif current_page == "Entertainment & Fame":
                        EntertainmentAndFame(
                            model,
                            on_inspect_citizen=handle_inspect_from_integrity,
                        )
                    elif current_page == "Citizen Intelligence":
                        CitizenIntelligence(model, handle_inspect_from_integrity)
                    elif current_page == "Activity Timeline":
                        ActivityTimeline(model)
                    elif current_page == "Environment":
                        EnvironmentOverview(model)
                    elif current_page == "Population Management":
                        PopulationManagement(model, allow_shared_writes=mode == "experiment" and admin_enabled and not playing)
                    elif current_page == "Systems Diagnostics":
                        SystemsDiagnostics(model)
                    elif current_page == "Citizen Registry":
                        CitizenRegistry(
                            model,
                            selected_id=selected_citizen_id,
                            on_select_id=set_selected_citizen_id,
                            on_edit_citizen=handle_edit_citizen,
                        )
                    elif current_page == "Data Integrity":
                        DataIntegrity(
                            model,
                            on_inspect_citizen=handle_inspect_from_integrity,
                            on_edit_citizen=handle_edit_citizen,
                            revision=override_revision,
                        )
                    elif current_page == "Population Editor" and not (mode == "experiment" and admin_enabled and not playing):
                        solara.Info("The editor stages and commits shared canonical data. Open a paused experiment and explicitly enable shared registry administration to use it.")
                    elif current_page == "Population Editor":
                        PopulationEditor(
                            model,
                            selected_id=selected_citizen_id,
                            on_select_id=set_selected_citizen_id,
                            on_inspect_citizen=handle_inspect_from_integrity,
                            on_overrides_changed=lambda: set_override_revision(
                                lambda r: r + 1
                            ),
                            revision=override_revision,
                        )


page = Page
