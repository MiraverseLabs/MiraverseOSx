# MAI — bust animation artwork, v1

This package adapts MAI's approved design board into a centered front-facing bust. The board was recovered from the attachment in **Visual Studio Resource Review**. Illustration and reconstruction used the built-in image generation tool; Python scripts crop, register and assemble the layers with the user's explicit authorization. Full prompts are in `production/generation-prompts.json`.

## Open these files

- **MAI-bust-corrected.cmo3** — genuine Cubism 5.3 FREE artwork import, saved in Cubism on 2026-11-29 after the forehead/star correction. This is an **unrigged starter**, with 49 imported artwork parts and default editor parameters. Those parameters do not yet deform the artwork.
- **MAI-bust-layered-draft.psd** — editable 8-bit RGB artwork with 50 uniquely named pixel layers in 11 groups. The 1200 × 1728 canvas includes movement padding around native 1024 × 1536 artwork; it is not a high-resolution repaint.
- **MAI-bust-Cubism-import.psd** — an import copy containing 49 parts in 10 groups, with the reference portrait removed.
- **production/MAI-motion-study.html** — double-click to open a local motion study. It includes idle movement, blink preview, an existing MAI voice clip driving mouth opening, layer separation and group visibility controls. No install or account is required. Browser audio starts only when Play is clicked.
- **MAI-bust-layer-contact-sheet.jpg** — a labeled overview of the actual separated layers.
- **production/rig-plan.md** — modeling order, hierarchy, eye/mouth setup, physics direction, voice integration and acceptance checks.
- **production/cubism-parameter-plan.json** — a proposed 28-parameter plan. It is not an executable Cubism import or runtime file.

## What exists

The artwork includes a full reconstructed scalp/face beneath the features, neck and torso overlaps, hair behind the head/body, a complete bodice behind the chest ornament, separate eye components, upper/lower lips and mouth interior parts, black/white hair sections, halo, earrings, hair ornaments, chest/neck ornaments and ribbons. Full-canvas registered PNGs are in `parts/`; their layer order and source information are in `production/layers.json`. L/R means the character's own left/right. Black hair is on the viewer's left.

## What remains

This is a production **draft**, not a finished animation-ready Cubism rig. Some master extractions retain local skin or hair fringes, and reconstructed regions still need seam cleanup. The forehead/hairline, eye surrounds, mouth contours and ornament cutouts need close inspection during deformation. Separate upper-arm chains/filigree remain attached to the sleeve/body painting. Head angles are limited by a single frontal source view.

The native starter has been imported and saved, but mesh refinement, blink/mouth keyforms, head angles, body breathing, physics, expressions, a texture atlas and tested `.moc3` runtime exports have **not** been completed. The browser study uses simple layer transforms and blink crossfades; it does not prove that those Cubism controls exist. Do not substitute the browser study for the final model.

For a clean import, use `MAI-bust-Cubism-import.psd`. Keep the source PSD and PNGs. The corrected native model uses that import copy, including the final closed-eye artwork and a transparent star over continuous forehead skin. It contains no reference portrait. The earlier `MAI-bust-starter.cmo3` in the working folder is an older version and is excluded from the delivery ZIP. The proposed parameter budget fits within the published FREE counts, but final atlas fit and model limits must be checked after the rig is authored.

## Verification

The written PSD was reopened with psd-tools; layer names, visibility, dimensions and depth were checked. The artwork was also opened in Cubism Editor 5.3.05 FREE and saved as an actual `.cmo3` model. The local preview loaded all 50 layer resources, and its voice playback and neutral-reset controls were exercised. See `production/validation.json` for the precise boundary of validation.

## Rebuild

From this folder, with Pillow, numpy and psd-tools installed:

```powershell
python production/build_package.py
python production/build_preview.py
python production/build_rig_spec.py
python production/verify_package.py
```

Rebuilding replaces generated draft PNGs and the PSD in this folder. It does not modify the original generation outputs or any native `.cmo3` file. After artwork changes, reimport in Cubism and repeat the visual checks. Keep native modeling work in the `.cmo3` file and save a versioned copy before reimporting.
