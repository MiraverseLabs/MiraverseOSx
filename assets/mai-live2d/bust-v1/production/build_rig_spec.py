"""Write human-reviewable Cubism rig specifications, not runtime exports."""
from pathlib import Path
import json
root=Path(__file__).resolve().parent
params=[]
def add(id,minimum,default,maximum,keys,purpose,custom=False):
    params.append(dict(id=id,min=minimum,default=default,max=maximum,initialKeys=keys,purpose=purpose,custom=custom))
for axis in 'XYZ': add('ParamAngle'+axis,-30,0,30,[-10,0,10] if axis!='Y' else [-7,0,7],'Head '+axis+'; start with modest deformation.')
for axis in 'XZ': add('ParamBodyAngle'+axis,-10,0,10,[-3,0,3],'Restrained upper-body '+axis+'.')
for side in 'LR': add('ParamEye'+side+'Open',0,1,1,[0,.5,1],'Independent '+side+' eyelid opening; character side convention.')
for axis in 'XY': add('ParamEyeBall'+axis,-1,0,1,[-1,0,1],'Clipped iris/pupil/highlight gaze '+axis+'.')
for side in 'LR':
    add('ParamBrow'+side+'Y',-1,0,1,[-1,0,1],'Brow height '+side+'.')
    add('ParamBrow'+side+'Angle',-1,0,1,[-1,0,1],'Brow inclination '+side+'.')
add('ParamMouthOpenY',0,0,1,[0,.5,1],'Continuous mouth aperture driven by played speech volume.')
add('ParamMouthForm',-1,0,1,[-1,0,1],'Concern / neutral / soft smile, checked at every mouth opening.')
add('ParamBreath',0,0,1,[0,.5,1],'Subtle chest and shoulder breathing.')
for region in ['Front','Side','Back']:
    for color in ['Black','White']:
        add('ParamMAIHair'+region+color,-1,0,1,[-1,0,1],region+' '+color.lower()+' hair physics output.',True)
add('ParamMAIEarrings',-1,0,1,[-1,0,1],'Small anchored earring sway.',True)
add('ParamMAIHaloFloat',-1,0,1,[-1,0,1],'Slow vertical halo float; no rotation through face.',True)
add('ParamMAICrystalGlow',0,.5,1,[0,.5,1],'Restrained local crystal luminance/opacity.',True)
for side in 'LR': add('ParamMAIRibbon'+side,-1,0,1,[-1,0,1],'Fabric ribbon sway '+side+'.',True)
add('ParamMAIStarGlow',0,.5,1,[0,.5,1],'Subtle forehead-star glow.',True)
assert len(params)==28 and len({p['id'] for p in params})==28
data={'type':'rig authoring specification; not a Cubism runtime export','parameterCount':len(params),
      'parameters':params,'standardParameterSource':'https://docs.live2d.com/en/cubism-editor-manual/standard-parameter-list/'}
(root/'cubism-parameter-plan.json').write_text(json.dumps(data,indent=2),encoding='utf-8')
physics={'type':'authoring plan; not physics3.json','notes':['Tune in the actual Cubism physics preview; these are starting art-direction values, not exported settings.','Keep fixed roots and inspect max excursion against painted overlap.'],
         'groups':[{'name':region+' hair','input':['ParamAngleX','ParamBodyAngleX'],'outputs':['ParamMAIHair'+region+'Black','ParamMAIHair'+region+'White'],'suggestedTipPixels':{'Front':4,'Side':8,'Back':10}[region]} for region in ['Front','Side','Back']]+[
             {'name':'Earrings','input':['ParamAngleZ'],'outputs':['ParamMAIEarrings'],'suggestedTipPixels':3},
             {'name':'Ribbons','input':['ParamBodyAngleX','ParamBreath'],'outputs':['ParamMAIRibbonL','ParamMAIRibbonR'],'suggestedTipPixels':8}],
         'proceduralLoops':{'ParamMAIHaloFloat':{'periodSeconds':7.5,'verticalAmplitudePixels':4},'ParamBreath':{'periodSeconds':5.5,'chestRisePixels':2}}}
(root/'physics-authoring-plan.json').write_text(json.dumps(physics,indent=2),encoding='utf-8')
print('Wrote 28-parameter authoring plan and physics guide.')
