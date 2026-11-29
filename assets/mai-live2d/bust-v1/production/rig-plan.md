# MAI bust: Cubism production guide

The source design is the MAI board recovered from the attachment in the chat **Visual Studio Resource Review** (conversation `6b0b6163-f108-83e9-9a23-ff0045c4d6f2`). The new art is a frontal bust adaptation, not a replacement character design. Black hair is on the viewer's left; white hair is on the viewer's right. L/R in the rig means the character's own left/right, so Eye-L is on the viewer's right.

## Files and completion boundary

The PSD contains illustration parts. It does not contain Cubism meshes, deformers, physics, or animation keyframes. The browser motion study is a layer animation preview; it is not a `.moc3` runtime and cannot establish that a Cubism rig works. Check `validation.json` for what was actually verified. Do not rename JSON specifications as `.cmo3` or `.moc3`.

Keep the original generation outputs in `source/`. Each PNG in `parts/` has the same canvas and registration as the PSD. `layers.json` records draw order, visibility, pivots, provenance and reconstruction limitations. The topmost original-master guide is hidden by default and must be deleted before importing the PSD into Cubism.

## First import and neutral inspection

1. Open the layered PSD in an image editor. Toggle the master guide on and off. Check face proportions, hair split, chest ornament, hairline, eyes and sleeve edges. Review reconstruction boundaries at 200%.
2. Inspect each part in isolation on white, black and checkerboard backgrounds. Remove stray pixels, skin fringes around lashes and lips, and background glow. Fix visible seams before making a production rig.
3. Import a copy into Cubism as a new model. Keep this PSD as the editable source. Save the actual editor model as `MAI-bust.cmo3`.
4. Compare Cubism's neutral view with the PSD preview. Use Normal blend for the initial import. Create a texture atlas only after the mesh and layer audit; this package does not assume that an atlas has already been built.

## Deformer hierarchy

Create this hierarchy from the root outward. Keep angle X/Y on a warp deformer and angle Z on its rotation parent to limit parameter combinations per object.

```text
Root
  Body-Z (rotation; ParamBodyAngleZ)
    Body-XY (warp; ParamBodyAngleX, ParamBreath)
      Body / Outfit / Sleeves
      Head-Z (rotation; ParamAngleZ)
        Head-XY (warp; ParamAngleX, ParamAngleY)
          Face / Ears / Nose / ForeheadStar
          Eye-L / Eye-R
            Gaze (warp; ParamEyeBallX, ParamEyeBallY)
              Iris / Pupil / Highlight
            Blink (warp; respective EyeOpen)
              EyeWhite / UpperLid / LowerLid
          Brow-L / Brow-R
          Mouth-Open (warp; ParamMouthOpenY)
            Mouth-Form (warp; ParamMouthForm)
              Lips / Cavity / Teeth / Tongue
          HairRoot
            BlackFront / WhiteFront
            BlackSide / WhiteSide
            BlackBack / WhiteBack
          Earrings / HairOrnaments
        Halo-Float (separate follower of Head-Z; custom float parameter)
      ChestCrystal / LightRibbons
```

The tree is a plan, not a claim that these deformers exist. Budget at most 45 deformers and 28 parameters in the initial pass. Group count and ArtMesh count also matter. The official FREE limits currently include 100 ArtMeshes, 30 parameters, 50 deformers, 30 parts folders, and one texture file up to 2048 px. Recheck the linked comparison when using a different Cubism version. Large source canvases and many transparent full-canvas PNGs do not themselves guarantee texture-atlas fit.

## Modeling order

1. **Neutral and draw order:** reconstruct overlap behind hair, earrings, lips and chest ornament. Treat the hair roots as anchored. Ensure the chest crystal has intact bodice beneath it.
2. **Blink:** manually mesh the lids/lashes. Set `ParamEyeLOpen` / `ParamEyeROpen` at 0, 0.5, 1. At 0, bring upper/lower contours together without leaving sclera or iris visible. Closed-eye alternates can guide the shape; do not leave an open-eye texture beneath a closed lid.
3. **Gaze:** clip each iris/pupil/highlight group to its eye white, and keep it inside the aperture at all four corners. Test X/Y combinations before adding head movement.
4. **Mouth:** model the lip contour around the cavity, teeth and tongue. At Open=0, the lip edges meet and interior opacity is zero. At Open=1, expose a small cavity and a little upper teeth/tongue. Add Form=-1/0/1 across closed, mid and open keys. This is a continuous mouth rig; separate A/I/U/E/O stickers are unnecessary for the first volume-driven version.
5. **Head angles:** start with X=-10/0/10 and Y=-7/0/7, expressed within the standard parameter range. Increase apparent turn only after hidden areas and cheek/hair contours survive the combined corner poses. Do not treat this front view as a painted full profile.
6. **Breathing:** a subtle chest/shoulder rise and torso expansion. The necklace and bodice move with the upper chest. The head should not visibly stretch with the torso.
7. **Secondary motion:** separate hair chains by color and depth. Fix root vertices; weight the wave toward the tips. Earrings pivot from their attachment points. Halo follows slowly with restrained vertical float. Crystal glow is opacity/brightness, not sudden scale pulses.
8. **Expressions:** start with neutral, listening, soft smile, thinking and concerned. Use existing eye/brow/mouth parameters where possible. Save genuine `.exp3.json` files only after the rig exposes those parameter IDs.

## Animation and voice

Create a 6–8 second looping idle: breathing, slow halo float, small opposing hair sway. Add irregular blinks with brief close/open transitions and a short listening glance. Keep a neutral reset that closes the mouth when speech ends or errors.

For MiraverseOSx, the eventual Web SDK integration should measure the audio being played through an analyser in the existing voice service, smooth its RMS level, subtract a silence floor, and clamp to [0,1] for `ParamMouthOpenY`. Start with volume-only mouth movement and a neutral `ParamMouthForm`. Audio analysis must use the actual playback stream, including prerecorded lines. Avoid opening the mouth while audio is merely being generated. Preserve existing voice/provider behavior; no live app integration is included in this art package.

Runtime update order should allow speech to override idle mouth keys: load/reset base parameters, apply motion and expressions, apply procedural blink only when not explicitly controlled by motion, apply gaze and voice, update physics/pose, then update and draw the model. Confirm exact APIs against the SDK version used later.

## Required final acceptance in Cubism

- Neutral matches the intended bust and has no duplicated eyes, lips or ornaments.
- Both eyes blink independently with no exposed white strip; iris movement stays clipped.
- Mouth closed/smile/open combinations have no floating teeth or holes.
- Head angle corner combinations expose painted scalp, ears and neck rather than transparency.
- Hair, earrings, sleeves, halo and crystal remain attached during maximum physics excursion.
- Neutral, listening and speaking return to a clean resting pose.
- Texture atlas contains all visible meshes with sufficient padding and no missing textures.
- Export `.moc3`, `.model3.json`, texture PNG(s), `.physics3.json`, expressions and motions from Cubism; open those exact exports in a compatible viewer.
- Verify the exported model at the actual assistant-panel display size before integrating it.

## Official references checked 2026-11-29

- PSD preparation: https://docs.live2d.com/en/cubism-editor-manual/precautions-for-psd-data/
- Material separation: https://docs.live2d.com/en/cubism-editor-manual/divide-the-material/
- Import: https://docs.live2d.com/en/cubism-editor-manual/psd-import/
- Standard parameters: https://docs.live2d.com/en/cubism-editor-manual/standard-parameter-list/
- FREE/PRO limits: https://www.live2d.com/en/cubism/comparison/

All custom amplitude, timing and motion ranges in this guide are proposed MAI art direction, not Live2D requirements.
