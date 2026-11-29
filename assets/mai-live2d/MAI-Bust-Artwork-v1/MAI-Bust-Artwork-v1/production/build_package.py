"""Assemble generated MAI illustration plates into registered PNGs and a real PSD.

Run: python production/build_package.py
Requires Pillow, numpy, psd-tools. Source artwork is never overwritten.
Polygon/cell extraction is assembly, not hidden-area illustration generation.
"""
from pathlib import Path
import json, math, hashlib, base64, io
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageChops, ImageFont
from psd_tools import PSDImage
from psd_tools.api.layers import PixelLayer, Group

ROOT = Path(__file__).resolve().parents[1]
NATIVE = (1024, 1536)
CANVAS = (1200, 1728)
OFFSET = (88, 96)
PARTS = ROOT / 'parts'
PREVIEW = ROOT / 'production' / 'preview-assets'
PARTS.mkdir(exist_ok=True)
PREVIEW.mkdir(exist_ok=True)

def load(name):
    return Image.open(ROOT / 'source' / name).convert('RGBA')

master = load('MAI-bust-master-v1.png')
skin = load('MAI-skin-plate.png')
facebase = load('MAI-facebase-plate.png')
hair = load('MAI-hair-plate.png')
outfit = load('MAI-outfit-plate.png')
eyes = load('MAI-eyes-plate.png')
mouth = load('MAI-mouth-plate.png')
acc = load('MAI-accessories-plate.png')
blink_master = load('MAI-blink-master.png')
nostar_master = load('MAI-forehead-no-star.png')
star_only = load('MAI-forehead-star-isolated.png')
assert all(im.size == NATIVE for im in [master, skin, facebase, hair, outfit])

def polygon(points, feather=.65):
    m = Image.new('L', NATIVE)
    ImageDraw.Draw(m).polygon(points, fill=255)
    return m.filter(ImageFilter.GaussianBlur(feather)) if feather else m

def box(rect, feather=.65):
    a,b,c,d = rect
    return polygon([(a,b),(c,b),(c,d),(a,d)], feather)

def ellipse(rect, feather=.4):
    m = Image.new('L', NATIVE)
    ImageDraw.Draw(m).ellipse(rect, fill=255)
    return m.filter(ImageFilter.GaussianBlur(feather))

def cut(im, mask):
    out = im.copy()
    out.putalpha(ImageChops.multiply(im.getchannel('A'), mask))
    return out

def cell(im, col, row, cols, rows, split=None):
    w,h = im.size
    rect = (round(col*w/cols),round(row*h/rows),round((col+1)*w/cols),round((row+1)*h/rows))
    if im is acc:
        # The generated accessory sheet has uneven row spacing; these cuts
        # preserve the necklace branches and the chest crystal's top point.
        cuts=[0,round(h*0.27),round(h*0.62),h]
        rect=(round(col*w/cols),cuts[row],round((col+1)*w/cols),cuts[row+1])
        if row==0 and col==0:
            rect=(0,0,round(w*.57),cuts[1])
    obj = im.crop(rect)
    if split is not None:
        mid=obj.width//2
        obj=obj.crop((0,0,mid,obj.height) if split==0 else (mid,0,obj.width,obj.height))
    # Ignore only extremely faint alpha speckle when finding the object bounds.
    bb=obj.getchannel('A').point(lambda a:255 if a>24 else 0).getbbox()
    if not bb:
        raise ValueError('Empty atlas cell')
    return obj.crop(bb)

def place(obj, rect):
    a,b,c,d=rect
    out=Image.new('RGBA',NATIVE)
    out.alpha_composite(obj.resize((c-a,d-b),Image.Resampling.LANCZOS),(a,b))
    return out

layers=[]
def add(name, group, im, *, visible=True, pivot=None, motion='static', origin='', note=''):
    assert im.size==NATIVE,(name,im.size)
    padded=Image.new('RGBA',CANVAS)
    padded.alpha_composite(im,OFFSET)
    bb=padded.getchannel('A').point(lambda a:255 if a>3 else 0).getbbox()
    if not bb: raise ValueError('Empty layer '+name)
    filename=name+'.png'
    padded.save(PARTS/filename)
    # Trimmed preview images reduce memory while retaining registration metadata.
    padded.crop(bb).save(PREVIEW/filename)
    layer={'id':name,'group':group,'file':'parts/'+filename,'previewFile':'preview-assets/'+filename,
           'bounds':list(bb),'visible':visible,'drawOrder':len(layers),
           'pivot':[pivot[0]+OFFSET[0],pivot[1]+OFFSET[1]] if pivot else [600,850],
           'motion':motion,'origin':origin,'note':note,'image':padded}
    layers.append(layer)
    return layer

# PSD stack is recorded from bottom to top. Large reconstructed plates are
# partitioned by destination anatomy, with deliberate hidden overlap.
add('Hair-Back-Black','01-BackHair',cut(hair,box((0,0,524,1536))),pivot=(490,170),motion='hair-back-black',origin='hair reconstruction')
add('Hair-Back-White','01-BackHair',cut(hair,box((518,0,1024,1536))),pivot=(550,170),motion='hair-back-white',origin='hair reconstruction')

torso_mask=polygon([(120,780),(290,727),(399,658),(422,565),(610,565),(628,660),(742,727),(900,780),(902,1030),(121,1030)])
add('Body-Torso','02-Body',cut(outfit,torso_mask),pivot=(520,1000),motion='body',origin='outfit reconstruction',note='Upper torso includes an overlap of the bodice beneath the moving garment.')
add('Body-Neck','02-Body',cut(skin,polygon([(423,530),(610,530),(620,640),(656,700),(600,750),(438,750),(392,700),(420,640)])),pivot=(520,690),motion='head-neck',origin='skin reconstruction')
for side,rect in [('R',(105,737,310,969)),('L',(716,737,916,969))]:
    add('Body-Shoulder-'+side,'02-Body',cut(outfit,ellipse(rect)),pivot=((rect[0]+rect[2])/2,800),motion='body',origin='outfit reconstruction',note='Overlap under sleeves; upper-arm ornament belongs to sleeve layer.')

for side,pts,piv in [
    ('R',[(0,940),(250,916),(291,1008),(290,1195),(356,1445),(290,1536),(0,1536)],(185,965)),
    ('L',[(774,916),(1024,940),(1024,1536),(734,1536),(668,1445),(734,1195),(733,1008)],(840,965))]:
    add('Outfit-Sleeve-'+side,'03-Outfit',cut(outfit,polygon(pts)),pivot=piv,motion='sleeve-'+side,origin='outfit reconstruction')
bodice_mask=polygon([(259,969),(279,914),(320,871),(397,874),(470,914),(520,942),(566,915),(642,873),(714,882),(758,935),(777,1040),(734,1288),(738,1450),(670,1526),(363,1526),(291,1450),(290,1290),(249,1040)])
add('Outfit-Bodice','03-Outfit',cut(outfit,bodice_mask),pivot=(520,1110),motion='body',origin='outfit reconstruction',note='Complete filigree bodice beneath detached central crystal.')

for side,rect in [('R',(335,349,400,475)),('L',(640,349,692,475))]:
    add('Head-Ear-'+side,'04-Head',cut(facebase,ellipse(rect)),pivot=((rect[0]+rect[2])/2,400),motion='head',origin='face-base reconstruction')
face_mask=polygon([(354,310),(363,226),(404,170),(468,141),(535,140),(601,165),(648,214),(670,300),(654,384),(643,454),(617,508),(575,552),(536,575),(490,575),(451,553),(410,514),(387,459),(372,386)])
add('Head-Face-Base','04-Head',cut(facebase,face_mask),pivot=(520,560),motion='head',origin='featureless face reconstruction',note='Includes painted scalp, forehead and skin beneath eye/mouth/nose elements.')
add('Head-Nose','04-Head',cut(master,ellipse((480,397,560,470),2.5)),pivot=(522,430),motion='head',origin='master extraction')
star_bb=star_only.getchannel('A').point(lambda a:255 if a>12 else 0).getbbox()
assert star_bb,'Empty isolated forehead star'
add('Head-Forehead-Star','04-Head',place(star_only.crop(star_bb),(485,251,555,332)),pivot=(520,294),motion='star',origin='isolated transparent star artwork',note='Glow only, no skin patch. Skin beneath is reconstructed from the no-star portrait.')

# Both eyes are built as independent drawable components. The complete irises
# are deliberately not pre-clipped in the source PSD; set Cubism clipping.
eye_specs=[('R',0,(407,359,494,398),(452,377)),('L',1,(550,359,639,398),(588,377))]
for side,col,rect,center in eye_specs:
    a,b,c,d=rect
    add('Eye-'+side+'-White','05-Eyes',place(cell(eyes,col,0,2,3),(a,b+4,c,d-4)),pivot=center,motion='eye-'+side,origin='eye component atlas')
    add('Eye-'+side+'-Iris','05-Eyes',place(cell(eyes,col,1,2,3),(center[0]-16,center[1]-16,center[0]+16,center[1]+16)),pivot=center,motion='iris-'+side,origin='eye component atlas',note='Complete iris disk; must be clipped to the eye aperture in Cubism.')
    add('Eye-'+side+'-Pupil','05-Eyes',cut(master,ellipse((center[0]-4,center[1]-5,center[0]+4,center[1]+3),.3)),pivot=center,motion='iris-'+side,origin='master extraction')
    add('Eye-'+side+'-Highlight','05-Eyes',cut(master,ellipse((center[0]-3,center[1]-8,center[0]+2,center[1]-3),.3)),pivot=center,motion='iris-'+side,origin='master extraction')
    if side=='R':
        up=[(398,362),(413,352),(437,351),(459,354),(479,361),(491,374),(491,379),(480,371),(461,366),(441,365),(425,370),(411,371)]
        low=[(405,381),(424,390),(449,393),(473,388),(491,379),(492,388),(472,396),(445,399),(420,394),(406,387)]
        brow=[(406,333),(430,327),(455,328),(478,333),(497,347),(477,343),(456,339),(433,340),(410,345)]
    else:
        up=[(549,374),(561,362),(584,355),(608,352),(631,354),(650,365),(638,373),(622,370),(602,366),(583,365),(563,372),(550,379)]
        low=[(550,379),(571,389),(593,393),(619,390),(640,381),(640,389),(617,397),(592,399),(569,396),(550,387)]
        brow=[(545,346),(563,333),(587,327),(615,327),(636,332),(637,344),(614,339),(589,338),(565,343)]
    add('Eye-'+side+'-Upper-Lid','05-Eyes',cut(master,polygon(up,.7)),pivot=center,motion='eye-'+side,origin='master extraction')
    add('Eye-'+side+'-Lower-Lid','05-Eyes',cut(master,polygon(low,.7)),pivot=center,motion='eye-'+side,origin='master extraction')
    add('Eye-'+side+'-Closed-Alternate','05-Eyes',place(cell(eyes,col,2,2,3),(a-3,b+9,c+3,b+30)),visible=False,pivot=center,motion='closed-'+side,origin='eye component atlas',note='Blink-shape alternate/reference; hidden in neutral.')
    add('Brow-'+side,'06-Brows',cut(master,polygon(brow,.8)),pivot=((a+c)/2,339),motion='brow-'+side,origin='master extraction')

# Mouth cavity is stored hidden in neutral. The original lips preserve MAI's
# neutral shape; the atlas remains available for repainting extreme forms.
add('Mouth-Cavity','07-Mouth',place(cell(mouth,2,0,3,2),(477,491,568,529)),visible=False,pivot=(523,503),motion='mouth-cavity',origin='mouth component atlas')
add('Mouth-Teeth-Upper','07-Mouth',place(cell(mouth,0,1,3,2),(489,500,557,510)),visible=False,pivot=(523,503),motion='mouth-teeth',origin='mouth component atlas')
add('Mouth-Tongue','07-Mouth',place(cell(mouth,1,1,3,2),(499,510,548,526)),visible=False,pivot=(523,503),motion='mouth-tongue',origin='mouth component atlas')
upper=[(476,502),(485,492),(504,484),(518,480),(524,484),(534,480),(549,487),(560,495),(570,504),(550,505),(530,503),(512,504),(494,505)]
lower=[(476,502),(496,505),(517,504),(537,504),(556,504),(570,503),(558,515),(544,525),(523,530),(502,525),(486,515)]
add('Mouth-Lip-Upper','07-Mouth',cut(master,polygon(upper,.6)),pivot=(523,503),motion='mouth-upper',origin='master extraction')
add('Mouth-Lip-Lower','07-Mouth',cut(master,polygon(lower,.6)),pivot=(523,503),motion='mouth-lower',origin='master extraction')

# Front locks are extracted from the fully reconstructed hair rather than
# cutting empty silhouettes out of the finished portrait.
black_bangs=[(0,100),(521,100),(530,232),(456,237),(443,280),(426,327),(409,375),(386,412),(350,440),(280,469),(188,533),(86,626),(0,674)]
white_bangs=[(522,100),(1024,100),(1024,674),(938,626),(836,533),(744,469),(674,440),(644,413),(624,372),(609,324),(599,279),(598,241),(535,231)]
add('Hair-Front-Black','08-FrontHair',cut(hair,polygon(black_bangs)),pivot=(480,183),motion='hair-front-black',origin='hair reconstruction')
add('Hair-Front-White','08-FrontHair',cut(hair,polygon(white_bangs)),pivot=(553,183),motion='hair-front-white',origin='hair reconstruction')
black_side=[(0,652),(190,519),(310,453),(387,420),(406,461),(416,528),(423,606),(436,687),(423,748),(376,810),(333,868),(295,947),(273,1034),(277,1131),(314,1240),(335,1384),(314,1441),(230,1330),(129,1210),(44,1080),(0,1000)]
white_side=[(1024,652),(834,519),(714,453),(637,420),(618,461),(608,528),(601,606),(588,687),(601,748),(648,810),(691,868),(729,947),(751,1034),(747,1131),(710,1240),(689,1384),(710,1441),(794,1330),(895,1210),(980,1080),(1024,1000)]
for color,pts,piv in [('Black',black_side,(382,440)),('White',white_side,(642,440))]:
    add('Hair-Side-'+color,'08-FrontHair',cut(hair,polygon(pts)),pivot=piv,motion='hair-side-'+color.lower(),origin='hair reconstruction',note='Root overlaps front lock; review with large head-angle deformation.')

# Separate accessory atlas objects, resized once into the native registration.
halo=cell(acc,0,0,2,3)
add('Accessory-Halo','09-Accessories',place(halo,(182,0,844,252)),pivot=(520,160),motion='halo',origin='accessory component atlas',note='Complete ring. Hair draw-order occlusion needs refinement in Cubism.')
for side,split,rect,piv in [('R',0,(333,450,398,615),(369,455)),('L',1,(627,450,700,615),(658,455))]:
    add('Accessory-Earring-'+side,'09-Accessories',place(cell(acc,1,0,2,3,split),rect),pivot=piv,motion='earring-'+side,origin='accessory component atlas')
add('Accessory-Neckpiece','09-Accessories',place(cell(acc,0,1,2,3),(400,588,641,881)),pivot=(521,720),motion='body',origin='accessory component atlas')
add('Accessory-Chest-Crystal','09-Accessories',place(cell(acc,1,1,2,3),(448,930,597,1208)),pivot=(523,1070),motion='crystal',origin='accessory component atlas')
for side,split,rect,piv in [('R',0,(303,176,401,338),(357,235)),('L',1,(647,177,739,339),(689,235))]:
    add('Accessory-Hair-Ornament-'+side,'09-Accessories',place(cell(acc,0,2,2,3,split),rect),pivot=piv,motion='hair-ornament-'+side,origin='accessory component atlas')
for side,split,rect,piv in [('R',0,(22,989,229,1485),(173,1000)),('L',1,(795,989,1002,1485),(851,1000))]:
    add('FX-Light-Ribbon-'+side,'10-FX',place(cell(acc,1,2,2,3,split),rect),pivot=piv,motion='ribbon-'+side,origin='accessory component atlas')

# Preserve the visible facial painting. The complete featureless plate remains
# underneath it, supplying the skin uncovered by movement. At neutral, adjacent
# extracted parts tile the master rather than exposing mismatched skin patches.
feature_holes=Image.new('L',NATIVE)
for feature in ['Head-Nose','Brow-R','Brow-L','Mouth-Lip-Upper','Mouth-Lip-Lower']:
    entry=next(l for l in layers if l['id']==feature)
    # Use the same geometry as each extracted component; the alpha retains
    # source coverage without introducing an opaque rectangle.
    native_alpha=entry['image'].getchannel('A').crop((88,96,1112,1632))
    feature_holes=ImageChops.lighter(feature_holes,native_alpha)
for r in [(397,349,498,404),(547,349,651,404)]:
    feature_holes=ImageChops.lighter(feature_holes,box(r,.55))
surface_outline=polygon([(348,200),(680,200),(681,381),(649,426),(643,465),(617,511),(577,551),(539,574),(490,574),(450,551),(411,514),(391,466),(370,430),(350,380)],1.2)
surface_mask=ImageChops.subtract(surface_outline,feature_holes)
surface_source=Image.composite(nostar_master,master,ellipse((435,215,615,365),14))
surface=add('Head-Skin-Surface','04-Head',cut(surface_source,surface_mask),pivot=(520,560),motion='head',origin='master extraction with separate feature apertures and seamless no-star forehead',note='Continuous forehead skin under the transparent star, with no rectangular star aperture.')
layers.remove(surface)
layers.insert(next(i for i,l in enumerate(layers) if l['id']=='Head-Nose'),surface)

def revise(name, im, note=None):
    entry=next(l for l in layers if l['id']==name)
    padded=Image.new('RGBA',CANVAS)
    padded.alpha_composite(im,OFFSET)
    bb=padded.getchannel('A').point(lambda a:255 if a>3 else 0).getbbox()
    assert bb,name
    entry['image']=padded; entry['bounds']=list(bb)
    if note: entry['note']=note
    padded.save(PARTS/(name+'.png'))
    padded.crop(bb).save(PREVIEW/(name+'.png'))

for side,col,rect,center in eye_specs:
    if side=='R':
        aperture=polygon([(411,375),(425,365),(446,364),(467,368),(488,379),(470,388),(450,391),(430,387),(418,382)],.4)
        whole=(397,349,498,404)
    else:
        aperture=polygon([(552,379),(569,367),(590,363),(612,365),(637,376),(626,384),(607,390),(586,391),(568,387)],.4)
        whole=(547,349,651,404)
    iris_disc=ellipse((center[0]-16,center[1]-16,center[0]+16,center[1]+16),.3)
    pupil_disc=ellipse((center[0]-4,center[1]-5,center[0]+4,center[1]+3),.3)
    basewhite=place(cell(eyes,col,0,2,3),(rect[0],rect[1]+4,rect[2],rect[3]-4))
    basewhite.alpha_composite(cut(master,ImageChops.subtract(aperture,iris_disc)))
    revise('Eye-'+side+'-White',basewhite)
    fulliris=place(cell(eyes,col,1,2,3),(center[0]-16,center[1]-16,center[0]+16,center[1]+16))
    fulliris.alpha_composite(cut(master,ImageChops.subtract(ImageChops.multiply(aperture,iris_disc),pupil_disc)))
    revise('Eye-'+side+'-Iris',fulliris,'Complete generated iris under the original visible iris painting; clip to eye white in Cubism.')
    surround=ImageChops.subtract(box(whole,.55),aperture)
    revise('Eye-'+side+'-Upper-Lid',cut(master,ImageChops.multiply(surround,box((whole[0],whole[1],whole[2],center[1]),.4))))
    revise('Eye-'+side+'-Lower-Lid',cut(master,ImageChops.multiply(surround,box((whole[0],center[1],whole[2],whole[3]),.4))))
    revise('Eye-'+side+'-Closed-Alternate',cut(blink_master,ellipse((whole[0]-5,whole[1]-2,whole[2]+5,whole[3]+5),4)),'Registered closed-eye painting with a feathered skin overlap; neutral-hidden blink reference.')

# Retain the master hair's visible waves. Reconstructed hair fills the roots
# under the ornament cutouts and continues behind the body.
ornaments={'Black':box((301,170,412,340),1),'White':box((642,170,746,344),1)}
for color,maskpts in [('Black',black_bangs),('White',white_bangs),('Black',black_side),('White',white_side)]:
    section='Front' if maskpts is black_bangs or maskpts is white_bangs else 'Side'
    m=polygon(maskpts)
    original_mask=ImageChops.multiply(m,hair.getchannel('A'))
    original_mask=ImageChops.subtract(original_mask,ornaments[color])
    # Remove the original earrings from the moving hair extraction. The full
    # reconstructed hair texture remains under the detached accessory layer.
    original_mask=ImageChops.subtract(original_mask,box((326,444,407,622) if color=='Black' else (620,444,710,622),1.2))
    # Keep reconstruction only beneath the removed ornament/earring area.
    # A second full hair cap at this front edge caused a pale rectangular
    # seam where the cut crossed the forehead hairline.
    hidden_mask=ImageChops.lighter(ornaments[color],box((326,444,407,622) if color=='Black' else (620,444,710,622),1.2))
    improved=cut(hair,ImageChops.multiply(m,hidden_mask))
    improved.alpha_composite(cut(master,original_mask))
    revise('Hair-'+section+'-'+color,improved,'Original visible hair over reconstructed hidden hair. Ornament regions have painted hair beneath.')
for side,color,rect in [('R','Black',(301,170,412,340)),('L','White',(642,170,746,344))]:
    revise('Accessory-Hair-Ornament-'+side,cut(master,ornaments[color]),'Original ornament with a local hair overlap; reconstructed root beneath.')

# Draw the complete halo behind the hair rather than through the forehead.
haloentry=next(l for l in layers if l['id']=='Accessory-Halo')
layers.remove(haloentry)
layers.insert(0,haloentry)
haloentry['group']='01-BackHair'
for i,l in enumerate(layers): l['drawOrder']=i

# A full portrait is reference-only, never a visible fake replacement rig.
add('REFERENCE-Master-Guide-DELETE-BEFORE-IMPORT','00-Reference',master,visible=False,origin='master illustration',note='Reference only. Delete before Cubism import; not an animation layer.')

manifest={'name':'MAI bust v1','status':'assembled artwork draft; Cubism import and rig unverified',
          'canvas':list(CANVAS),'nativeArtworkSize':list(NATIVE),'offset':list(OFFSET),
          'sideConvention':'Character left is viewer right; black hair viewer left.',
          'layers':[{k:v for k,v in l.items() if k!='image'} for l in layers]}
(ROOT/'production'/'layers.json').write_text(json.dumps(manifest,indent=2),encoding='utf-8')

composite=Image.new('RGBA',CANVAS)
for l in layers:
    if l['visible']: composite.alpha_composite(l['image'])
composite.save(ROOT/'MAI-bust-assembled-preview.png')

psd=PSDImage.new('RGBA',CANVAS,depth=8)
psd.background_color=None
psd._merged_alpha=True
groups={}
for l in layers:
    if l['group'] not in groups: groups[l['group']]=Group.new(psd,l['group'])
    p=PixelLayer.frompil(l['image'],groups[l['group']],name=l['id'])
    p.visible=l['visible']
psd.save(ROOT/'MAI-bust-layered-draft.psd')
def mark_merged_alpha(path):
    # PSD specification: a negative layer count marks the first extra merged
    # channel as transparency. Without this flag some readers discard the
    # already-written merged alpha even though per-layer alpha is intact.
    document=PSDImage.open(path)
    info=document._record.layer_and_mask_information.layer_info
    if info.layer_count<0:
        return
    info.layer_count=-abs(info.layer_count)
    document.background_color=None
    document.mark_updated()
    document.save(path)
mark_merged_alpha(ROOT/'MAI-bust-layered-draft.psd')

# Import copy omits the reference portrait so it cannot consume an ArtMesh or
# texture-atlas space. Artwork and part names otherwise match the source PSD.
import_psd=PSDImage.new('RGBA',CANVAS,depth=8)
import_psd.background_color=None
import_psd._merged_alpha=True
import_groups={}
for l in layers:
    if l['group']=='00-Reference': continue
    if l['group'] not in import_groups: import_groups[l['group']]=Group.new(import_psd,l['group'])
    p=PixelLayer.frompil(l['image'],import_groups[l['group']],name=l['id'])
    p.visible=l['visible']
import_psd.save(ROOT/'MAI-bust-Cubism-import.psd')
mark_merged_alpha(ROOT/'MAI-bust-Cubism-import.psd')

# Contact sheet: compare dark/light backgrounds and labels for every component.
font=ImageFont.truetype('C:/Windows/Fonts/segoeui.ttf',14)
cols=6; tile=(200,270); rows=math.ceil(len(layers)/cols)
sheet=Image.new('RGB',(cols*tile[0],rows*tile[1]),'#171322')
draw=ImageDraw.Draw(sheet)
for n,l in enumerate(layers):
    x=(n%cols)*tile[0]; y=(n//cols)*tile[1]
    im=l['image'].crop(tuple(l['bounds']))
    im.thumbnail((180,220),Image.Resampling.LANCZOS)
    sheet.paste(im,(x+(200-im.width)//2,y+10+(220-im.height)//2),im)
    label=l['id'].replace('Accessory-','Acc-').replace('REFERENCE-Master-Guide-DELETE-BEFORE-IMPORT','MASTER GUIDE (hidden)')
    # Two-line label at most; full names are in the manifest.
    draw.text((x+8,y+235),label[:26],fill='#e9def9',font=font)
    if len(label)>26: draw.text((x+8,y+252),label[26:52],fill='#b8a9cd',font=font)
sheet.save(ROOT/'MAI-bust-layer-contact-sheet.jpg',quality=92)

# Reopen the actual written PSD and check topology/registration rather than
# asserting that a .psd extension or flat preview proves layers exist.
reopened=PSDImage.open(ROOT/'MAI-bust-layered-draft.psd')
pixels=[l for l in reopened.descendants() if l.kind=='pixel']
assert len(pixels)==len(layers)
assert len({l.name for l in pixels})==len(pixels)
assert reopened.size==CANVAS and reopened.depth==8
by_name={p.name:p for p in pixels}
for l in layers:
    p=by_name[l['id']]
    assert p.visible==l['visible']
    assert Image.open(PARTS/(l['id']+'.png')).size==CANVAS
psd_preview=reopened.composite()
psd_preview.save(ROOT/'production'/'psd-reopened-preview.png')
validation={'psdReopened':True,'psdPixelLayers':len(pixels),'psdGroups':len(groups),
            'canvas':list(CANVAS),'depth':reopened.depth,'uniqueLayerNames':True,
            'registeredPNGs':len(layers),'hiddenReferenceGuide':True,
            'sourceArtworkResolution':list(NATIVE),'cubismImportTested':False,
            'cubismNativeModelCreated':False,'runtimeMoc3Exported':False,
            'limitations':['Generated atlas components and reconstruction plates require visual seam refinement.',
                          'Iris clipping and continuous eyelid/mouth deformation must be authored in Cubism.',
                          'Halo front/back occlusion and extreme head angles remain unverified.',
                          'Layer motion preview is a 2D study, not a Cubism model.']}
(ROOT/'production'/'validation.json').write_text(json.dumps(validation,indent=2),encoding='utf-8')
print(json.dumps(validation,indent=2))
