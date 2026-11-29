"""Build a local layer-motion study, with optional real audio-driven mouth.
This deliberately does not pretend to be a Cubism SDK or exported rig.
"""
from pathlib import Path
import json,base64

root=Path(__file__).resolve().parents[1]
manifest=json.loads((root/'production/layers.json').read_text(encoding='utf-8'))
audio=root.parents[1]/'mai-voice/prerecorded/welcome-back-operational.wav'
audiodata='data:audio/wav;base64,'+base64.b64encode(audio.read_bytes()).decode() if audio.exists() else ''
html=r'''<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>MAI · Bust motion study</title>
<style>
*{box-sizing:border-box} body{margin:0;background:#100e18;color:#eee8f7;font:15px/1.5 system-ui,sans-serif}
main{display:grid;grid-template-columns:minmax(300px,1fr) 330px;min-height:100vh;max-width:1500px;margin:auto}
.stage{position:relative;display:grid;place-items:center;background:radial-gradient(ellipse at 50% 36%,#30223f,#15111e 62%);overflow:hidden;min-height:650px}
canvas{display:block;width:min(100%,720px);height:auto;max-height:100vh;object-fit:contain}
.caption{position:absolute;left:28px;top:22px;font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:#c7b5e4}
.foot{position:absolute;bottom:18px;left:24px;color:#b3a6c8;font-size:12px;max-width:75%}
aside{background:#181320;padding:28px 24px;border-left:1px solid #3a2b4d;max-height:100vh;overflow:auto}
h1{font:36px/1.1 Georgia,serif;letter-spacing:.02em;margin:0 0 9px}p{color:#c1b3cf;margin:0 0 22px}h2{font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:#be9cde;margin:26px 0 12px}
button{font:inherit;background:#322342;color:#f4edff;border:1px solid #715389;padding:10px 12px;border-radius:7px;cursor:pointer;min-height:44px}
button:hover{background:#49335f}button:focus-visible,input:focus-visible{outline:2px solid #d9bcff;outline-offset:3px}button[aria-pressed=true]{background:#665080;border-color:#ccaded}
.buttons{display:grid;grid-template-columns:1fr 1fr;gap:8px}.wide{grid-column:1/-1}
label{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:12px 0;color:#d4c9df}
input[type=range]{width:130px;accent-color:#c49ce9}input[type=checkbox]{accent-color:#c49ce9;width:18px;height:18px}
output{display:block;font-size:12px;color:#c6b4db;margin-top:12px;min-height:36px}.meter{height:4px;background:#3c2d4b;border-radius:10px;overflow:hidden}.meter i{display:block;background:#d0aeff;height:100%;width:0}
details{border-top:1px solid #3a2b4d;padding:14px 0}summary{cursor:pointer}details p{font-size:12px;margin-top:10px}
.groups label{font-size:13px;margin:6px 0}.error{color:#ffb9c2}a{color:#d9bfff}
@media(max-width:760px){main{grid-template-columns:1fr}.stage{min-height:0}canvas{max-height:80vh}aside{max-height:none;border-left:0;border-top:1px solid #3a2b4d}.foot{font-size:10px;bottom:8px}.caption{left:16px;top:12px}}
@media(prefers-reduced-motion:reduce){.stage{scroll-behavior:auto}}
</style>
<main><section class="stage" aria-label="MAI separated-layer animation preview">
<div class="caption">MAI / Bust study 01</div><canvas id="portrait" width="1200" height="1728" aria-label="Animated bust of MAI"></canvas>
<div class="foot">Layer motion study · Cubism deformation and export pending</div></section>
<aside><h1>MAI</h1><p>A bust prepared for movement.<br>Illustration layers, reconstructed overlaps, and a first motion study.</p>
<div class="buttons"><button id="idle" aria-pressed="true">Idle motion</button><button id="blink">Blink</button><button id="speak" class="wide">Play existing MAI voice line</button><button id="reset" class="wide">Return to neutral</button></div>
<output id="status" role="status">Loading artwork…</output><div class="meter" aria-label="Speech mouth opening"><i id="level"></i></div>
<h2>Inspect the artwork</h2><label>Layer separation<input id="spread" type="range" min="0" max="1" value="0" step=".01"></label>
<label>Original master guide<input id="reference" type="checkbox"></label><label>Inspect closed eyes<input id="closedEyes" type="checkbox"></label><label>Light background<input id="light" type="checkbox"></label>
<details><summary>Visible groups</summary><div id="groups" class="groups"></div></details>
<details><summary>What this preview verifies</summary><p>Independent image layers load and move; the mouth follows the included voice clip's measured volume. This is a flat layer study. It does not verify Cubism meshes, deformation, clipping, physics, or a .moc3 export.</p></details>
<details><summary>Continue in Cubism FREE</summary><p>Use the layered draft PSD in the parent folder. Read <a href="rig-plan.md">the rig guide</a> and <a href="validation.json">validation status</a>. Check and refine skin/eye seams and hair/ornament cutouts before rigging. Delete the hidden master guide before importing the PSD.</p></details>
</aside></main>
<script>
const DATA=__MANIFEST__;
const audio = new Audio(__AUDIO__);
const canvas=document.getElementById('portrait'),ctx=canvas.getContext('2d');
const $=id=>document.getElementById(id);let idle=!matchMedia('(prefers-reduced-motion: reduce)').matches,blinkAt=-99,manualBlink=false;
let analyser,audioContext,audioSource,buffer,volume=0,loaded=0,errors=[];
const images=new Map(),hiddenGroups=new Set();let allReady=false;
const original=DATA.layers.find(l=>l.group==='00-Reference');
const visible=DATA.layers.filter(l=>l.group!=='00-Reference');
function status(t,error=false){$('status').textContent=t;$('status').classList.toggle('error',error)}
function stopAudio(){audio.pause();audio.currentTime=0;volume=0;$('speak').textContent='Play existing MAI voice line'}
function neutral(){idle=false;$('idle').setAttribute('aria-pressed','false');stopAudio();$('spread').value=0;$('reference').checked=false;$('closedEyes').checked=false;blinkAt=-99;status('Neutral pose. No speech or idle motion.')}
$('idle').setAttribute('aria-pressed',String(idle));
$('idle').onclick=()=>{idle=!idle;$('idle').setAttribute('aria-pressed',String(idle));status(idle?'Idle layer motion enabled.':'Idle motion paused.')};
$('blink').onclick=()=>{blinkAt=performance.now()/1000;manualBlink=true};
$('reset').onclick=neutral;
$('speak').onclick=async()=>{
 if(!audio.paused){stopAudio();status('Voice stopped. Mouth returned to neutral.');return}
 try{
  if(!audioContext){audioContext=new AudioContext();audioSource=audioContext.createMediaElementSource(audio);analyser=audioContext.createAnalyser();analyser.fftSize=1024;buffer=new Uint8Array(analyser.fftSize);audioSource.connect(analyser);analyser.connect(audioContext.destination)}
  await audioContext.resume();await audio.play();$('speak').textContent='Stop voice line';status('Mouth opening follows the voice clip’s measured audio level.');
 }catch(e){stopAudio();status('Audio could not start: '+e.message,true)}
};
audio.onended=()=>{volume=0;$('speak').textContent='Play existing MAI voice line';status('Voice ended. Mouth returned to neutral.')};
audio.onerror=()=>{volume=0;status('Voice clip could not load.',true)};
for(const group of [...new Set(visible.map(l=>l.group))]){
 const label=document.createElement('label'),span=document.createElement('span'),input=document.createElement('input');span.textContent=group.replace(/^\d+-/,'');input.type='checkbox';input.checked=true;input.onchange=()=>input.checked?hiddenGroups.delete(group):hiddenGroups.add(group);label.append(span,input);$('groups').append(label)
}
Promise.all(DATA.layers.map(l=>new Promise(resolve=>{let im=new Image();im.onload=()=>{images.set(l.id,im);loaded++;resolve()};im.onerror=()=>{errors.push(l.id);resolve()};im.src=l.previewFile}))).then(()=>{allReady=true;status(errors.length?`Missing ${errors.length} image(s): ${errors.join(', ')}`:`${loaded} layers loaded. Ready to inspect.`,errors.length>0)});
const eyeCenter={R:[540,473],L:[676,473]};
function drawLayer(l,t,blink,spread){
 const im=images.get(l.id);if(!im||hiddenGroups.has(l.group))return;
 let m=l.motion,show=l.visible,closed=m.startsWith('closed-');
 if(closed)show=blink>.01;
 if(m.startsWith('mouth-')&&['mouth-cavity','mouth-teeth','mouth-tongue'].includes(m))show=volume>.035;
 if(!show)return;
 ctx.save();let p=l.pivot;
 const movingHead=/^(head|eye-|iris-|closed-|brow-|mouth-|hair-|earring-|star)/.test(m);
 const breathe=idle?Math.sin(t*1.25)*2:0,headRoll=idle?Math.sin(t*.52)*.004:0;
 if(movingHead){ctx.translate(608,666+breathe);ctx.rotate(headRoll);ctx.translate(-608,-666)}
 else if(m==='body'||m==='crystal'||m.startsWith('sleeve')||m.startsWith('ribbon'))ctx.translate(0,breathe);
 if(spread){let sign=p[0]<600?-1:1;let amount=m.startsWith('hair')?120:m.startsWith('eye')||m.startsWith('iris')?45:70;ctx.translate(sign*amount*spread,(l.drawOrder%3-1)*30*spread)}
 if(idle&&m.startsWith('hair')){ctx.translate(p[0],p[1]);ctx.rotate(Math.sin(t*.85+l.drawOrder*.3)*.003);ctx.translate(-p[0],-p[1])}
 if(idle&&m.startsWith('earring')){ctx.translate(p[0],p[1]);ctx.rotate(Math.sin(t*1.2+l.drawOrder)*.014);ctx.translate(-p[0],-p[1])}
 if(m==='halo'){ctx.translate(0,idle?Math.sin(t*.8)*5:0);ctx.globalAlpha=idle?.92+.08*Math.sin(t*.8):1}
 if(m==='crystal'&&idle)ctx.globalAlpha=.95+.05*Math.sin(t*1.3);
 if(closed)ctx.globalAlpha=blink;
 if(m.startsWith('eye-')||m.startsWith('iris-')){
   const side=m.slice(-1),e=eyeCenter[side];
   if(m.startsWith('iris-')){
      ctx.beginPath();ctx.ellipse(e[0],e[1],43,18,0,0,Math.PI*2);ctx.clip();
      if(idle)ctx.translate(Math.sin(t*.35)*2,Math.sin(t*.28)*.8);
   }
 }
 if(m==='mouth-upper')ctx.translate(0,-volume*5);
 if(m==='mouth-lower')ctx.translate(0,volume*12);
 if(m==='mouth-cavity'){ctx.translate(611,599);ctx.scale(1,Math.max(.08,volume));ctx.translate(-611,-599)}
 if(m==='mouth-teeth')ctx.translate(0,-volume*2);
 if(m==='mouth-tongue')ctx.translate(0,volume*5);
 const b=l.bounds;ctx.drawImage(im,b[0],b[1],b[2]-b[0],b[3]-b[1]);ctx.restore();
}
function frame(ms){const t=ms/1000;
 if(analyser&&!audio.paused){analyser.getByteTimeDomainData(buffer);let sum=0;for(let b of buffer){let f=(b-128)/128;sum+=f*f}const target=Math.min(1,Math.max(0,(Math.sqrt(sum/buffer.length)-.012)*7));volume+=(target-volume)*(target>volume?.45:.22)}else volume*=.7;
 if(volume<.001)volume=0;$('level').style.width=(volume*100)+'%';
 if(idle&&!manualBlink&&t-blinkAt>4.6)blinkAt=t;
 let dt=t-blinkAt,blink=$('closedEyes').checked?1:(dt>=0&&dt<.2?Math.sin(dt/.2*Math.PI):0);if(dt>.25)manualBlink=false;
 ctx.clearRect(0,0,1200,1728);if($('light').checked){ctx.fillStyle='#e7dfee';ctx.fillRect(0,0,1200,1728)}
 if($('reference').checked&&images.has(original.id)){let b=original.bounds;ctx.drawImage(images.get(original.id),b[0],b[1],b[2]-b[0],b[3]-b[1])}
 else for(const l of visible)drawLayer(l,t,blink,Number($('spread').value));
 requestAnimationFrame(frame)
}
window.MAIStudy={getState:()=>({ready:allReady,loaded,errors,idle,speaking:!audio.paused,volume,layerCount:DATA.layers.length}),neutral};
requestAnimationFrame(frame);
</script></html>'''
html=html.replace('__MANIFEST__',json.dumps(manifest,separators=(',',':'))).replace('__AUDIO__',json.dumps(audiodata))
(root/'production/MAI-motion-study.html').write_text(html,encoding='utf-8')
print('Built local motion study with',len(manifest['layers']),'layers; audio included:',bool(audiodata))
