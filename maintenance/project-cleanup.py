#!/usr/bin/env python3
"""MiraverseOSx automatic archival. Default: apply; --preview: report only.
Run with game services stopped. No permanent file deletion or Git operations.
"""
from pathlib import Path
from datetime import datetime
import argparse, hashlib, json, os, re, stat, sys
from urllib.parse import unquote

TARGETS = [{'path': 'Living World Source.zip',
  'reason': 'Historical source snapshot',
  'files': [('Living World Source.zip', 226381)]},
 {'path': 'Living World Test Results.txt',
  'reason': 'Historical test output',
  'files': [('Living World Test Results.txt', 47772)]},
 {'path': 'Citizen Reports',
  'reason': 'Duplicate citizen reports',
  'files': [('Citizen Reports/Career reference.csv', 2414),
            ('Citizen Reports/Citizen review.csv', 9693),
            ('Citizen Reports/Employer review.csv', 374),
            ('Citizen Reports/Generated profile discrepancies.csv', 135),
            ('Citizen Reports/MAID connections.csv', 17852),
            ('Citizen Reports/Occupations.csv', 4203),
            ('Citizen Reports/Place reference.csv', 19701),
            ('Citizen Reports/Species reference.csv', 30805),
            ('Citizen Reports/Table inventory.csv', 1814)]},
 {'path': 'output/casepacks/the-vale-house-incident/vale-house',
  'reason': 'Duplicate casepack tree',
  'files': [('output/casepacks/the-vale-house-incident/vale-house/01-STORY-AND-CAST.md', 5180),
            ('output/casepacks/the-vale-house-incident/vale-house/02-RELEASE-AND-INVESTIGATION.md', 4108),
            ('output/casepacks/the-vale-house-incident/vale-house/03-GRAL-CASE-FILE-FIELDS.md', 2950),
            ('output/casepacks/the-vale-house-incident/vale-house/AUTHOR-ONLY-SOLUTION.md', 6661),
            ('output/casepacks/the-vale-house-incident/vale-house/AUTHOR-ONLY-TIMELINE.csv', 2055),
            ('output/casepacks/the-vale-house-incident/vale-house/GENERATOR-GUIDE.csv', 1910),
            ('output/casepacks/the-vale-house-incident/vale-house/START-HERE.md', 4138),
            ('output/casepacks/the-vale-house-incident/vale-house/author-only-documents/R01-recovery-report.txt',
             1924),
            ('output/casepacks/the-vale-house-incident/vale-house/author-only-documents/R02-julian-post-recovery.txt',
             2007),
            ('output/casepacks/the-vale-house-incident/vale-house/documents/00-opening-case-file.txt', 2235),
            ('output/casepacks/the-vale-house-incident/vale-house/documents/E01-dena-banks-statement.txt',
             1944),
            ('output/casepacks/the-vale-house-incident/vale-house/documents/E03-scene-and-property-record.txt',
             2588),
            ('output/casepacks/the-vale-house-incident/vale-house/documents/E04-communications.txt', 1660),
            ('output/casepacks/the-vale-house-incident/vale-house/documents/E05-santiago-whitmore.txt', 2079),
            ('output/casepacks/the-vale-house-incident/vale-house/documents/E06-lily-moss-liaison.txt', 1748),
            ('output/casepacks/the-vale-house-incident/vale-house/documents/E07-julian-employment.txt', 1230),
            ('output/casepacks/the-vale-house-incident/vale-house/documents/E08-northline-records.txt', 2201),
            ('output/casepacks/the-vale-house-incident/vale-house/documents/E09-premises-register.txt', 1203),
            ('output/casepacks/the-vale-house-incident/vale-house/documents/E10-mara-vey-interview.txt',
             1846),
            ('output/casepacks/the-vale-house-incident/vale-house/documents/E11-lily-reporting-material.txt',
             2133),
            ('output/casepacks/the-vale-house-incident/vale-house/evidence/E02-marriage-certificate.pdf',
             3832167)]},
 {'path': 'output/previews',
  'reason': 'Historical screenshots and UI previews',
  'files': [('output/previews/aureline-wallpaper-settings.png', 761468),
            ('output/previews/auremail-single-frame.png', 170720),
            ('output/previews/banking-narrow.png', 35258),
            ('output/previews/banking-overview.png', 450380),
            ('output/previews/banking-window.png', 149161),
            ('output/previews/compact-shell.png', 1186227),
            ('output/previews/creative-studio-admin-console.png', 641556),
            ('output/previews/creative-studio-composer.png', 723107),
            ('output/previews/dga-radio-workspace.png', 40227),
            ('output/previews/dispatch-redesign-dark.png', 416819),
            ('output/previews/dispatch-redesign-light.png', 415121),
            ('output/previews/dispatch-search.png', 426555),
            ('output/previews/dynamic-media-desk.png', 640803),
            ('output/previews/dynamic-meridian-report.png', 609482),
            ('output/previews/glassline-meridian-story.png', 790348),
            ('output/previews/glassline-public-bulletin.png', 520182),
            ('output/previews/glassline-social-reaction.png', 498486),
            ('output/previews/meridion-dispatch.png', 79683),
            ('output/previews/myhome-narrow.png', 300269),
            ('output/previews/myhome-suite.png', 725689),
            ('output/previews/process-monitor-dga.png', 59651),
            ('output/previews/process-monitor-narrow.png', 50966),
            ('output/previews/process-monitor-wide.png', 81036),
            ('output/previews/process-monitor-worknet.png', 88373),
            ('output/previews/pulse-news.png', 35459),
            ('output/previews/pulse-palette.png', 96925),
            ('output/previews/pulse-portal.png', 199957),
            ('output/previews/pulse-redesign-dark.png', 279776),
            ('output/previews/pulse-redesign-light.png', 279234),
            ('output/previews/pulse-redesign-narrow.png', 200421),
            ('output/previews/service-editor-dark.png', 26032),
            ('output/previews/service-editor.png', 26734),
            ('output/previews/suite-4b-phaser.png', 1012161),
            ('output/previews/tools-evidence-board.png', 57264),
            ('output/previews/versenet-companion.png', 316676),
            ('output/previews/versenet-cyberium-narrow.png', 56791),
            ('output/previews/versenet-cyberium.png', 104853),
            ('output/previews/versenet-dawn-narrow.png', 54565),
            ('output/previews/versenet-dawn.png', 98421),
            ('output/previews/versenet-gardenreview.png', 324346),
            ('output/previews/versenet-home.png', 76686),
            ('output/previews/versenet-readingroom.png', 81367),
            ('output/previews/versenet-regent-narrow.png', 58678),
            ('output/previews/versenet-regent.png', 99723),
            ('output/previews/versenet-saved-groups.png', 116170),
            ('output/previews/versenet-single-frame.png', 86988),
            ('output/previews/widget-customizer.png', 543509)]},
 {'path': 'output/aureline-concepts',
  'reason': 'Archived concept artwork and prompts',
  'files': [('output/aureline-concepts/2026-11-24/01-city-beneath-the-heavens.png', 2696548),
            ('output/aureline-concepts/2026-11-24/02-across-angel-bay.png', 2155131),
            ('output/aureline-concepts/2026-11-24/03-glassline-twilight.png', 2911977),
            ('output/aureline-concepts/2026-11-24/image-metadata.json', 879),
            ('output/aureline-concepts/2026-11-24/prompts-and-review.json', 11354)]},
 {'path': 'prototypes',
  'reason': 'Standalone design prototypes',
  'files': [('prototypes/browser.html', 24641), ('prototypes/miraverse.bsdesign', 2171)]},
 {'path': 'multi-role-terminal-orchestrator',
  'reason': 'Standalone development project',
  'files': [('multi-role-terminal-orchestrator/.env.example', 454),
            ('multi-role-terminal-orchestrator/.gitignore', 81),
            ('multi-role-terminal-orchestrator/README.md', 562),
            ('multi-role-terminal-orchestrator/bun.lock', 74270),
            ('multi-role-terminal-orchestrator/index.html', 963),
            ('multi-role-terminal-orchestrator/metadata.json', 308),
            ('multi-role-terminal-orchestrator/package.json', 1119),
            ('multi-role-terminal-orchestrator/server.ts', 20653),
            ('multi-role-terminal-orchestrator/src/App.tsx', 1234),
            ('multi-role-terminal-orchestrator/src/components/common/ActionFeedbackModal.tsx', 4282),
            ('multi-role-terminal-orchestrator/src/components/common/WindowFrame.tsx', 6885),
            ('multi-role-terminal-orchestrator/src/components/layout/Desktop.tsx', 13144),
            ('multi-role-terminal-orchestrator/src/components/layout/NotificationDrawer.tsx', 5024),
            ('multi-role-terminal-orchestrator/src/components/layout/Taskbar.tsx', 4842),
            ('multi-role-terminal-orchestrator/src/components/layout/TopBar.tsx', 7001),
            ('multi-role-terminal-orchestrator/src/components/modules/DispatchModule.tsx', 15704),
            ('multi-role-terminal-orchestrator/src/components/modules/InvestigationModule.tsx', 16648),
            ('multi-role-terminal-orchestrator/src/components/modules/MedicalModule.tsx', 17519),
            ('multi-role-terminal-orchestrator/src/components/modules/NotepadWindow.tsx', 2233),
            ('multi-role-terminal-orchestrator/src/components/modules/OrchestratorWindow.tsx', 11312),
            ('multi-role-terminal-orchestrator/src/components/modules/StatsWindow.tsx', 8922),
            ('multi-role-terminal-orchestrator/src/index.css', 1206),
            ('multi-role-terminal-orchestrator/src/main.tsx', 241),
            ('multi-role-terminal-orchestrator/src/store/useSystemStore.ts', 16017),
            ('multi-role-terminal-orchestrator/src/types/orchestrator.ts', 2239),
            ('multi-role-terminal-orchestrator/src/utils/audio.ts', 12866),
            ('multi-role-terminal-orchestrator/tsconfig.json', 534),
            ('multi-role-terminal-orchestrator/vite.config.ts', 730)]},
 {'path': 'MiraverseOSx.cc.json',
  'reason': 'Historical JSON export candidate',
  'files': [('MiraverseOSx.cc.json/MiraverseOSx.cc.json', 9234309)]},
 {'path': 'assets/mai-live2d/MAI-Bust-Artwork-v1',
  'reason': 'Older MAI artwork package; preserve differing model in archive',
  'files': [('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/MAI-bust-assembled-preview.png',
             2575807),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/MAI-bust-corrected.cmo3', 10051229),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/MAI-bust-layer-contact-sheet.jpg',
             312386),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/README.md', 4696),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Accessory-Chest-Crystal.png',
             60471),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Accessory-Earring-L.png',
             35599),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Accessory-Earring-R.png',
             25414),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Accessory-Hair-Ornament-L.png',
             58878),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Accessory-Hair-Ornament-R.png',
             62750),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Accessory-Halo.png', 180903),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Accessory-Neckpiece.png',
             113519),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Body-Neck.png', 91525),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Body-Shoulder-L.png', 74050),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Body-Shoulder-R.png', 75670),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Body-Torso.png', 454826),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Brow-L.png', 13047),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Brow-R.png', 12814),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Eye-L-Closed-Alternate.png',
             31906),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Eye-L-Highlight.png', 8381),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Eye-L-Iris.png', 11661),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Eye-L-Lower-Lid.png', 14710),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Eye-L-Pupil.png', 8617),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Eye-L-Upper-Lid.png', 16050),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Eye-L-White.png', 14946),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Eye-R-Closed-Alternate.png',
             30499),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Eye-R-Highlight.png', 8368),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Eye-R-Iris.png', 11670),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Eye-R-Lower-Lid.png', 14589),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Eye-R-Pupil.png', 8631),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Eye-R-Upper-Lid.png', 15379),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Eye-R-White.png', 14757),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/FX-Light-Ribbon-L.png', 156963),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/FX-Light-Ribbon-R.png', 155441),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Hair-Back-Black.png', 1266744),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Hair-Back-White.png', 1223297),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Hair-Front-Black.png', 180269),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Hair-Front-White.png', 157251),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Hair-Side-Black.png', 560324),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Hair-Side-White.png', 556117),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Head-Ear-L.png', 22637),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Head-Ear-R.png', 25766),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Head-Face-Base.png', 174652),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Head-Forehead-Star.png', 16512),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Head-Nose.png', 24844),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Head-Skin-Surface.png', 219767),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Mouth-Cavity.png', 13736),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Mouth-Lip-Lower.png', 14175),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Mouth-Lip-Upper.png', 13928),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Mouth-Teeth-Upper.png', 10325),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Mouth-Tongue.png', 10356),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Outfit-Bodice.png', 663248),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Outfit-Sleeve-L.png', 295555),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/Outfit-Sleeve-R.png', 307810),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/parts/REFERENCE-Master-Guide-DELETE-BEFORE-IMPORT.png',
             2564122),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/MAI-motion-study.html',
             445645),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/build_package.py', 24215),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/build_preview.py', 11438),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/build_rig_spec.py', 3368),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/cubism-import-observation.json',
             676),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/cubism-parameter-plan.json',
             7298),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/generation-prompts.json',
             11988),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/layers.json', 24782),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/physics-authoring-plan.json',
             1670),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Accessory-Chest-Crystal.png',
             47677),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Accessory-Earring-L.png',
             23220),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Accessory-Earring-R.png',
             14379),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Accessory-Hair-Ornament-L.png',
             43854),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Accessory-Hair-Ornament-R.png',
             46178),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Accessory-Halo.png',
             167351),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Accessory-Neckpiece.png',
             96943),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Body-Neck.png',
             67905),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Body-Shoulder-L.png',
             53717),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Body-Shoulder-R.png',
             54943),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Body-Torso.png',
             427324),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Brow-L.png',
             4153),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Brow-R.png',
             3893),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Eye-L-Closed-Alternate.png',
             19557),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Eye-L-Highlight.png',
             271),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Eye-L-Iris.png',
             2935),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Eye-L-Lower-Lid.png',
             5029),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Eye-L-Pupil.png',
             482),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Eye-L-Upper-Lid.png',
             6177),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Eye-L-White.png',
             5653),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Eye-R-Closed-Alternate.png',
             18394),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Eye-R-Highlight.png',
             266),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Eye-R-Iris.png',
             2950),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Eye-R-Lower-Lid.png',
             4965),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Eye-R-Pupil.png',
             486),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Eye-R-Upper-Lid.png',
             5568),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Eye-R-White.png',
             5485),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/FX-Light-Ribbon-L.png',
             132492),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/FX-Light-Ribbon-R.png',
             131266),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Hair-Back-Black.png',
             1180943),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Hair-Back-White.png',
             1136314),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Hair-Front-Black.png',
             163051),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Hair-Front-White.png',
             136878),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Hair-Side-Black.png',
             520369),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Hair-Side-White.png',
             517031),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Head-Ear-L.png',
             11332),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Head-Ear-R.png',
             13973),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Head-Face-Base.png',
             146318),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Head-Forehead-Star.png',
             6904),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Head-Nose.png',
             13501),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Head-Skin-Surface.png',
             190971),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Mouth-Cavity.png',
             4526),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Mouth-Lip-Lower.png',
             5053),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Mouth-Lip-Upper.png',
             4739),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Mouth-Teeth-Upper.png',
             1876),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Mouth-Tongue.png',
             1839),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Outfit-Bodice.png',
             619750),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Outfit-Sleeve-L.png',
             263237),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/Outfit-Sleeve-R.png',
             272242),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/preview-assets/REFERENCE-Master-Guide-DELETE-BEFORE-IMPORT.png',
             2535452),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/psd-reopened-preview.png',
             2566424),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/rig-plan.md', 8194),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/validation.json', 1677),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/production/verify_package.py', 3082),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/reference/MAI-approved-design-board.png',
             3674870),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/source/MAI-accessories-plate.png',
             1972849),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/source/MAI-blink-master.png',
             2640240),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/source/MAI-bust-master-v1.png',
             2833335),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/source/MAI-eyes-plate.png', 1007908),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/source/MAI-facebase-plate.png',
             2238466),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/source/MAI-forehead-no-star.png',
             2646495),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/source/MAI-forehead-star-isolated.png',
             846277),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/source/MAI-hair-plate.png', 2685995),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/source/MAI-mouth-plate.png', 373016),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/source/MAI-outfit-plate.png',
             1822775),
            ('assets/mai-live2d/MAI-Bust-Artwork-v1/MAI-Bust-Artwork-v1/source/MAI-skin-plate.png',
             2041023)]},
 {'path': 'maintenance/living-world-repair.py',
  'reason': 'Completed repair installer',
  'files': [('maintenance/living-world-repair.py', 70241)]},
 {'path': 'maintenance/observatory-expansion.py',
  'reason': 'Completed expansion installer',
  'files': [('maintenance/observatory-expansion.py', 298201)]},
 {'path': 'maintenance/Citizen approved updates.csv',
  'reason': 'Completed citizen review input',
  'files': [('maintenance/Citizen approved updates.csv', 3)]},
 {'path': 'maintenance/Citizen%20proposed%20updates.csv',
  'reason': 'Completed citizen review input',
  'files': [('maintenance/Citizen%20proposed%20updates.csv', 25881)]}]

SKIP = {'.git','.venv','venv','node_modules','__pycache__','bin','obj','backups','.hypothesis','.cache','.vite','dist','wwwroot'}
TEXT = {'.py','.ps1','.bat','.cmd','.js','.mjs','.cjs','.ts','.tsx','.jsx','.json','.jsonl','.md','.txt','.csv','.xml','.html','.htm','.css','.scss','.yaml','.yml','.toml','.ini','.cs','.csproj','.sln','.sql','.svg','.config','.sh','.props','.targets','.lock','.popsql','.bsdesign'}

def link(p):
    return p.is_symlink() or getattr(p,'is_junction',lambda:False)() or bool(getattr(p.lstat(),'st_file_attributes',0) & 0x400) if p.exists() or p.is_symlink() else False

def safe(root, rel):
    r=Path(rel)
    if r.is_absolute() or r.drive or not r.parts or '..' in r.parts: raise ValueError('Unsafe path: '+str(rel))
    p=root
    for part in r.parts:
        p=p/part
        if link(p): raise ValueError('Link/reparse point: '+str(p))
    if not p.resolve().is_relative_to(root.resolve()): raise ValueError('Outside root')
    return p

def fail(e): raise e

def contents(root, rel):
    p=safe(root,rel)
    if not p.exists(): return {}
    if p.is_file(): candidates=[p]
    elif p.is_dir():
        candidates=[]
        for base,dirs,files in os.walk(p,followlinks=False,onerror=fail):
            for n in dirs+files:
                if link(Path(base)/n): raise ValueError('Linked entry: '+str(Path(base)/n))
            candidates.extend(Path(base)/n for n in files)
    else: raise ValueError('Unexpected filesystem entry')
    result={}
    for f in candidates:
        if not stat.S_ISREG(f.stat().st_mode): raise ValueError('Non-regular file: '+str(f))
        if re.search(r'\.(db|sqlite|sqlite3)(?:[-.].*)?$',f.name,re.I): raise ValueError('Database protected: '+str(f))
        result[f.relative_to(root).as_posix()]=f.stat().st_size
    return result

def digest(p):
    with p.open('rb') as f: return hashlib.file_digest(f,'sha256').hexdigest()

def norm(s):
    s=unquote(s).replace('\\','/').casefold()
    return re.sub('/+','/',s)

def belongs(rel, target): return rel==target or rel.startswith(target+'/')

def references(root, targets):
    hits={t['path']:[] for t in targets}; errors=[]
    # Scan active source and configs. Historical docs are also scanned so links remain intact.
    for base,dirs,files in os.walk(root,followlinks=False,onerror=lambda e:errors.append(str(e))):
        b=Path(base)
        dirs[:]=[n for n in dirs if n.casefold() not in SKIP and not link(b/n)]
        for name in files:
            f=b/name; rel=f.relative_to(root).as_posix()
            if link(f) or f.suffix.casefold() not in TEXT or f.resolve()==Path(__file__).resolve(): continue
            # Cleanup scripts embed literal historical paths by design.
            if rel.startswith('maintenance/project-cleanup') or rel.startswith('maintenance/project-cleanup-all'): continue
            try:
                raw=f.read_bytes(); s=norm(raw.decode('utf-16' if raw.startswith((b'\xff\xfe',b'\xfe\xff')) else 'utf-8-sig',errors='replace'))
            except OSError as e:
                errors.append(rel+': '+str(e)); continue
            for t in targets:
                p=t['path']
                if belongs(rel,p): continue
                tokens=[norm(p)]
                # Top-level names and unique filenames may be relative to an arbitrary working directory.
                if '/' not in p or not any(x[0]==p for x in t['files']):
                    if p.startswith('assets/mai-live2d/'): tokens.append(norm('MAI-Bust-Artwork-v1'))
                    elif '/' not in p: tokens.append(norm(Path(p).name))
                if any(x[0]==p for x in t['files']): tokens.append(norm(Path(p).name))
                if any(tok in s for tok in tokens): hits[p].append(rel)
    return hits,errors

def checks(root,t):
    p=t['path']; expected=dict(t['files']); actual=contents(root,p)
    if not actual: return None,'Absent or empty'
    if actual!=expected: return None,'New, missing or resized files; preserved'
    if p.startswith('Living World ') and not all((root/'simulation'/n).is_file() for n in ('dashboard.py','population.py','living_world_api.py')): return None,'Active simulation source not found'
    hashes={r:digest(safe(root,r)) for r in actual}
    if p=='Citizen Reports':
        for r,h in hashes.items():
            keep=root/'reports'/'Citizen restoration 2026-11-30 14-34-21-169258'/Path(r).name
            if not keep.is_file() or digest(keep)!=h: return None,'Retained report missing or different'
    if p=='output/casepacks/the-vale-house-incident/vale-house':
        for r,h in hashes.items():
            keep=safe(root,'output/casepacks/vale-house/'+r[len(p)+1:])
            if not keep.is_file() or digest(keep)!=h: return None,'Retained casepack missing or different'
    if p=='assets/mai-live2d/MAI-Bust-Artwork-v1':
        for r,h in hashes.items():
            tail=r[len(p)+1:]; tail=tail.removeprefix('MAI-Bust-Artwork-v1/')
            keep=safe(root,'assets/mai-live2d/bust-v1/'+tail)
            if not keep.is_file() or (not tail.endswith('.cmo3') and digest(keep)!=h): return None,'Replacement artwork not verified'
    return hashes,''

def record(path,event):
    with path.open('a',encoding='utf-8') as f:
        f.write(json.dumps(event,ensure_ascii=False)+'\n'); f.flush(); os.fsync(f.fileno())

def restore(root,manifest):
    manifest=manifest.resolve(); entries=[json.loads(line) for line in manifest.read_text(encoding='utf-8').splitlines() if line.strip()]
    if not entries or entries[0].get('root')!=str(root): raise ValueError('Manifest root mismatch')
    for e in reversed([e for e in entries if e.get('event')=='prepared']):
        p=e['path']; dest=safe(root,p); src=safe(manifest.parent/'files',p)
        if not src.exists(): continue
        if dest.exists(): print('RESTORE SKIP (destination exists):',p); continue
        for r,h in e['hashes'].items():
            if digest(safe(manifest.parent/'files',r))!=h: raise ValueError('Archive changed: '+r)
        dest.parent.mkdir(parents=True,exist_ok=True); src.rename(dest); print('Restored:',p)

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--root',type=Path,default=Path(__file__).resolve().parents[1]); ap.add_argument('--preview',action='store_true'); ap.add_argument('--restore',type=Path)
    args=ap.parse_args(); root=args.root.resolve()
    if not all((root/n).is_file() for n in ('package.json','MiraverseOSx.csproj','run.bat')) or not (root/'simulation').is_dir(): ap.error('Not the MiraverseOSx project root')
    if args.restore: restore(root,args.restore); return
    archive=root.parent/'Miraverse Archive'
    if link(archive) or archive.resolve().is_relative_to(root): ap.error('Unsafe archive directory')
    hits,errors=references(root,TARGETS)
    stamp=datetime.now().strftime('%Y-%m-%d %H-%M-%S-%f'); batch=archive/'Archived files'/('Full cleanup '+stamp)
    if not args.preview:
        if link(archive/'Archived files'): ap.error('Unsafe archive folder')
        batch.mkdir(parents=True,exist_ok=False); manifest=batch/'Manifest.jsonl'; record(manifest,{'event':'batch','root':str(root)})
    moved=0; size=0; skipped=[]
    for t in TARGETS:
        p=t['path']
        try:
            hashes,why=checks(root,t)
            if not hashes: print('SKIP:',p,'|',why); continue
            if hits[p] or errors:
                print('KEEP:',p,'| references:',', '.join(hits[p][:5]) or 'scan errors'); skipped.append(p); continue
            n=sum(dict(t['files']).values())
            if args.preview: print('WOULD ARCHIVE:',p,'|',len(hashes),'files'); moved+=len(hashes); size+=n; continue
            src=safe(root,p); dst=safe(batch/'files',p); dst.parent.mkdir(parents=True,exist_ok=True)
            if dst.exists(): raise ValueError('Archive destination already exists')
            if any(digest(safe(root,r))!=h for r,h in hashes.items()) or contents(root,p)!=dict(t['files']): raise ValueError('Source changed during scan')
            # Same-drive rename preserves the entire directory atomically, including empty subdirectories.
            # No copy-delete fallback. Journal is durable before rename for crash recovery.
            record(manifest,{'event':'prepared','path':p,'hashes':hashes,'bytes':n})
            src.rename(dst)
            record(manifest,{'event':'archived','path':p})
            print('ARCHIVED:',p,'|',len(hashes),'files'); moved+=len(hashes); size+=n
        except (OSError,ValueError) as e:
            print('KEEP/ERROR:',p,'|',e); skipped.append(p)
    # Remove only now-empty known wrapper folders, never recursive deletion.
    if not args.preview:
        for p in ('output/casepacks/the-vale-house-incident',):
            try: safe(root,p).rmdir()
            except (OSError,ValueError): pass
    print(f'\n{"Eligible" if args.preview else "Archived"}: {moved} files, {size/1_000_000:.2f} MB')
    if errors: print('Reference scan errors:',errors[:10])
    if not args.preview: print('Restore manifest:',manifest); print(f'python maintenance/project-cleanup-all.py --restore "{manifest}"')
    print('No database, active source, launcher, or Git history changes.')

if __name__=='__main__': main()
