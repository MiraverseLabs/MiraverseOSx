# Atlas feasibility check for MAI bust (`production/check_atlas_fit.py`)

## Goal
Add one read-only script that decides, in minutes, whether all 49 import ArtMeshes fit
the single FREE 2048×2048 texture page, and if not, the largest uniform downscale that
does fit plus which parts to crop. This de-risks the rig before any meshes are drawn.
No source art, PSD, or Cubism files are modified.

## Context (verified)
- `production/layers.json` already records every part's trimmed alpha bounding box in
  canvas coordinates (`bounds` = `[x0,y0,x1,y1]`, threshold alpha>3). No PNG decode needed.
- Import set = 49 layers; the `00-Reference` guide is excluded from the Cubism import
  (`build_package.py:306`) and must be excluded here too.
- Hidden-in-neutral parts (`Eye-*-Closed-Alternate`, `Mouth-Cavity`, `Mouth-Teeth-Upper`,
  `Mouth-Tongue`) still become ArtMeshes and still consume atlas space — include them.
- FREE limit: one texture ≤ 2048 px (`rig-plan.md:48`). Canvas is 1200×1728; native art
  1024×1536. Parts are already cropped to their alpha bbox, so the trimmed areas — not the
  full canvas — decide fit.
- Hand estimate of summed trimmed area ≈ 4.95M px² vs 2048² = 4.19M px², i.e. already
  over budget before padding. Expect a "does not fit at native" verdict; the script must
  compute the exact number and the required scale rather than assume it.

## Deliverable
`production/check_atlas_fit.py`, runnable as `python production/check_atlas_fit.py`
(Pillow + numpy already used by sibling scripts; no new deps). Pure stdlib + Pillow.

## Algorithm
1. Load `production/layers.json`; drop `group == "00-Reference"`. Assert 49 parts remain.
2. For each part compute `w = x1-x0`, `h = y1-y0` from `bounds`.
3. Packer: skyline (or shelf) bottom-left packer, sorted by height descending.
   - Configurable `PAD` (default 4 px per side → +8 to each dimension) and `PAGE=2048`.
   - `pack(parts, page)` returns `(fits: bool, placements, used_area, page_area)`.
4. `scale` search: binary-search the largest `s ∈ (0,1]` (step ~0.01) such that
   `pack(scaled_parts, PAGE)` fits. Report `s`, the scaled page utilization, and the
   per-part scaled sizes at that `s`.
5. Verdict block:
   - `fitsAtNative`, `nativeUtilization`, `requiredScale`,
   - `overflowParts`: parts whose scaled area alone exceeds what remains (the crop list),
   - `recommendation`: "native fits" | "downscale to s" | "downscale + crop <names>".
6. Write `production/atlas-fit-report.json` with the full verdict + per-part table.
7. Optional: render `production/atlas-fit-preview.png` — a 2048² page with each part's
   bbox drawn as a labeled rectangle at the recommended scale, so a human can eyeball
   packing. Skip gracefully if Pillow font load fails.

## Output contract (`atlas-fit-report.json`)
```
{ "page":2048, "pad":4, "partCount":49,
  "fitsAtNative":false, "nativeUtilization":<0..1>,
  "requiredScale":<0..1>, "scaledUtilization":<0..1>,
  "recommendation":"...", "overflowParts":[ids...],
  "parts":[{id,w,h,scaledW,scaledH,x,y}...] }
```

## Validation
- Run the script; confirm `partCount==49` and `fitsAtNative==false` (matches hand calc).
- Confirm `requiredScale` is in a sane band (~0.78–0.85) and that re-packing at that
  scale reports `fits==true` with utilization < 1.0.
- Confirm `00-Reference` and its bounds never appear in the report.
- Confirm the script writes valid JSON and exits 0; re-running is idempotent.

## Out of scope
- Building the actual atlas PNG or `.cmo3`/`.moc3` export.
- Any change to `build_package.py`, PSD, or `parts/`.
- The v0–v3 rig slices and MAI `maiSpeechService.ts` mouth wiring (separate work orders).

## Risks / notes
- Skyline packing is an estimate; Cubism's own packer differs. Treat `requiredScale` as a
  safe target with margin, not a guarantee — keep utilization ≤ ~0.85 at the chosen scale.
- If native ever fits, still report utilization so there is headroom for added meshes.