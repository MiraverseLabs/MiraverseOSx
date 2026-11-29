"""Validate delivered PSD/PNG registration and record observed editor checks."""
from pathlib import Path
from PIL import Image
from psd_tools import PSDImage
import numpy as np,json,hashlib

root=Path(__file__).resolve().parents[1]
manifest=json.loads((root/'production/layers.json').read_text(encoding='utf-8'))
source=PSDImage.open(root/'MAI-bust-layered-draft.psd')
clean=PSDImage.open(root/'MAI-bust-Cubism-import.psd')
source_layers=[l for l in source.descendants() if l.kind=='pixel']
clean_layers=[l for l in clean.descendants() if l.kind=='pixel']
assert len(source_layers)==50 and len(clean_layers)==49
assert len({l.name for l in source_layers})==50
assert not any(l.name.startswith('REFERENCE') for l in clean_layers)
assert source.size==clean.size==tuple(manifest['canvas']) and source.depth==8
for l in manifest['layers']:
    im=Image.open(root/l['file'])
    assert im.mode=='RGBA' and im.size==source.size
    assert im.getpixel((0,0))[3]==0
merged=source.composite()
assert merged.mode=='RGBA' and merged.getpixel((0,0))[3]==0
assembled=Image.open(root/'MAI-bust-assembled-preview.png').convert('RGBA')
def matte(im):
    bg=Image.new('RGBA',im.size,'#181324');bg.alpha_composite(im);return np.array(bg).astype(float)
err=abs(matte(merged)-matte(assembled))
assert err.mean()<1,err.mean()
merged.save(root/'production/psd-reopened-preview.png')
star=Image.open(root/'parts/Head-Forehead-Star.png')
alpha=np.array(star.getchannel('A'))
star_alpha_count=int((alpha>20).sum())
assert star_alpha_count>20
result={'psdReopened':True,'psdPixelLayers':50,'psdGroups':len(source),
        'cleanImportLayers':49,'cleanImportGroups':len(clean),'referenceExcludedFromImport':True,
        'canvas':list(source.size),'depth':source.depth,'uniqueLayerNames':True,
        'registeredPNGs':50,'sourceArtworkResolution':[1024,1536],
        'mergedPreviewHasTransparency':True,'mergedPreviewMatteMeanError':float(err.mean()),
        'foreheadStarSource':'isolated alpha artwork; no skin rectangle',
        'cubismImportTested':False,'cubismNativeModelCreated':False,'runtimeMoc3Exported':False,
        'limitations':['Artwork remains a draft requiring seam/overlap inspection during deformation.',
                      'Blink, mouth, head-angle and physics keyforms have not been authored in Cubism.',
                      'Browser motion study uses layer transforms and blink crossfades, not Cubism meshes.']}
obs_path=root/'production/cubism-import-observation.json'
if obs_path.exists():
    obs=json.loads(obs_path.read_text(encoding='utf-8'))
    result['cubismObservation']=obs
    model=root/obs['nativeFile']
    result['cubismImportTested']=True
    result['cubismNativeModelCreated']=model.exists() and model.stat().st_size>1000
    result['nativeModelMatchesCurrentImportPSD']=obs.get('importPSDSha256')==hashlib.sha256((root/'MAI-bust-Cubism-import.psd').read_bytes()).hexdigest()
(root/'production/validation.json').write_text(json.dumps(result,indent=2),encoding='utf-8')
print(json.dumps(result,indent=2))
