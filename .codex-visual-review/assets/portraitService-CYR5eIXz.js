const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/vendor-runtime-B716weoc.js","assets/charts-runtime-l0_txfiz.js","assets/vendor-runtime-ChupXfib.css"])))=>i.map(i=>d[i]);
import{_ as w}from"./index-6sMBw_72.js";function b(e,d="id"){const c=e.species||"Humanoid",s=e.eyes||"Luminous eyes",l=e.hair||"Silver-black hair",o=e.build||"Medium",t=e.mark&&e.mark!=="None recorded"?e.mark:"",a=e.home||"Orynvell",i=e.ancestry||"";let n="";const r=c.toLowerCase();return r.includes("mer")||r.includes("siren")||r.includes("naiad")||r.includes("undine")?n="delicate aquatic gills on neck, subtle iridescent pearlescent ear fins, soft sea-glass highlights":r.includes("frost")||r.includes("glacial")||r.includes("snow")?n="pale crystalline cryo skin with subtle glacial frost patterns, cool undertones, resilient northern bone structure":r.includes("lumin")||r.includes("solar")?n="radiant solar-shimmer skin, pupil-less luminous glowing eyes, warm golden undertones, starlight reflections":r.includes("angel")||r.includes("aether")||r.includes("lightborn")||i.toLowerCase().includes("lightborn")?n="celestial symmetry, faint pearlescent aetheric skin luster, refined aristocratic features, noble celestial presence":r.includes("shadow")||r.includes("nether")?n="umbral porcelain skin, deep void-violet eye intensity, subtle smoke shadow contours, enigmatic expression":(r.includes("ember")||r.includes("phoenix")||r.includes("salamandri"))&&(n="bronze sun-warmed skin, faint glowing ember eye warmth, fiery hair highlights, robust resilient features"),d==="id"?{prompt:[`Official identification portrait headshot of a celestial ${c}`,`character named ${e.name||"Citizen"} from ${a}, Meridion`,`facial features: ${s} eyes, ${l}, ${o} build`,n,t?`distinctive trait: ${t}`:"","framing: neutral front-facing passport headshot, centered, shoulders square to camera, neutral calm expression, sharp clear focus on face","lighting: clean high-key studio identification lighting, soft even illumination, no harsh shadows","background: clean solid neutral slate lavender identification backdrop with subtle holographic security watermark","clothing: formal high-collar civic official tunic in dark navy and lavender with silver trim","style: stylized fantasy realism, highly detailed digital painting, crisp clean linework, refined facial anatomy, 8k resolution, cinematic character art"].filter(Boolean).join(", "),negativePrompt:"distorted face, deformed eyes, extra limbs, asymmetrical face, side view, extreme angle, dramatic shadows, cartoonish, messy background, text, borders, watermark, blurs, low resolution"}:{prompt:[`Cinematic expressive character portrait of a celestial ${c}`,`character named ${e.name||"Citizen"} from ${a}, Meridion`,`appearance: ${s} eyes with inner glow, flowing ${l}, ${o} physique`,n,t?`marked with ${t}`:"",`affinity: aligned with ${e.affinity||"Aether"} resonance, subtle atmospheric wisps of magic`,"framing: medium close-up, three-quarter angle, dynamic engaging eye contact, expressive confident demeanor","lighting: dramatic celestial rim lighting, ethereal glow, volumetric starlight beams, cinematic color grading",`environment: atmospheric backdrop of ${a} architecture with distant nebula skies`,"style: masterpiece fantasy character concept art, high-fidelity digital illustration, unreal engine 5 render look, luminous details, 8k"].filter(Boolean).join(", "),negativePrompt:"blurry, amateur, bad anatomy, deformed eyes, extra fingers, low contrast, washed out, plastic skin, flat lighting, cropped face"}}async function x(e="http://127.0.0.1:8188",d="http://127.0.0.1:7860"){var c,s;try{const l=new AbortController,o=setTimeout(()=>l.abort(),1200),t=await fetch(`${e}/system_stats`,{signal:l.signal});if(clearTimeout(o),t.ok){const a=await t.json().catch(()=>({})),i=(s=(c=a==null?void 0:a.devices)==null?void 0:c[0])!=null&&s.vram_total?`${Math.round(a.devices[0].vram_total/1e9)}GB VRAM`:"GPU Ready";return{type:"comfyui",online:!0,endpoint:e,details:`ComfyUI Server Active (${i})`}}}catch{}try{const l=new AbortController,o=setTimeout(()=>l.abort(),1200),t=await fetch(`${d}/sdapi/v1/sd-models`,{signal:l.signal});if(clearTimeout(o),t.ok)return{type:"webui",online:!0,endpoint:d,details:"Stable Diffusion WebUI / Forge Ready"}}catch{}return{type:"none",online:!1,endpoint:"",details:"No local GPU backend detected. Procedural generator active."}}function C(e,d=42){let c=d+Math.abs(e.name.split("").reduce((m,k)=>m*31+k.charCodeAt(0)|0,0));const s=(e.species||"").toLowerCase(),l=(e.hair||"").toLowerCase(),o=(e.eyes||"").toLowerCase(),t=(e.home||"").toLowerCase();let a="#F4EDE4",i="#E5D6C7",n="rgba(152, 131, 200, 0.25)";s.includes("frost")||t.includes("fross")?(a="#EBF4FA",i="#D4E6F1",n="rgba(174, 214, 241, 0.35)"):s.includes("lumin")||t.includes("lumia")?(a="#FFF9E6",i="#F9E79F",n="rgba(244, 208, 63, 0.35)"):s.includes("mer")||s.includes("siren")||t.includes("marlowe")?(a="#E8F8F5",i="#D1F2EB",n="rgba(115, 198, 182, 0.35)"):s.includes("shadow")||s.includes("nether")||t.includes("nephele")?(a="#E8E5EE",i="#D2CDDE",n="rgba(125, 102, 168, 0.35)"):s.includes("ember")||t.includes("kaji")?(a="#FBEEE6",i="#EDBB99",n="rgba(230, 126, 34, 0.35)"):(s.includes("angel")||s.includes("lightborn")||t.includes("orynvell"))&&(a="#FDFEFE",i="#EAECEE",n="rgba(215, 189, 226, 0.4)");let r="#2C2849",f="#483D8B";l.includes("silver")||l.includes("white")||l.includes("stardust")?(r="#E5E7EB",f="#FFFFFF"):l.includes("blonde")||l.includes("gold")?(r="#F5D77F",f="#FCF3CF"):l.includes("copper")||l.includes("red")?(r="#BA4A00",f="#E59866"):l.includes("blue")||l.includes("icy")?(r="#5DADE2",f="#A9CCE3"):l.includes("black")&&(r="#17202A",f="#2C3E50");let u="#5B2C6F";o.includes("amber")||o.includes("gold")?u="#D4AC0D":o.includes("blue")||o.includes("violet")?u="#5499C7":o.includes("green")?u="#27AE60":o.includes("gray")||o.includes("silver")?u="#7F8C8D":(o.includes("dark brown")||o.includes("brown"))&&(u="#6E2C00");const h=`bg-grad-${c}`,p=`aura-grad-${c}`,g=`skin-grad-${c}`,y=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 480" width="100%" height="100%">
  <defs>
    <linearGradient id="${h}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#1E1938" />
      <stop offset="50%" stop-color="#2D2652" />
      <stop offset="100%" stop-color="#3C3268" />
    </linearGradient>
    <radialGradient id="${p}" cx="50%" cy="45%" r="60%">
      <stop offset="0%" stop-color="${n}" />
      <stop offset="100%" stop-color="rgba(0,0,0,0)" />
    </radialGradient>
    <linearGradient id="${g}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${a}" />
      <stop offset="100%" stop-color="${i}" />
    </linearGradient>
    <filter id="glow-${c}" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="6" result="blur" />
      <feComposite in="SourceGraphic" in2="blur" operator="over" />
    </filter>
  </defs>

  <!-- Background Canvas -->
  <rect width="400" height="480" fill="url(#${h})" />
  <rect width="400" height="480" fill="url(#${p})" />

  <!-- Subtle Celestial Grid / Security Hologram -->
  <circle cx="200" cy="210" r="160" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="1" stroke-dasharray="4,6" />
  <circle cx="200" cy="210" r="120" fill="none" stroke="rgba(255,255,255,0.05)" stroke-width="0.8" />
  <path d="M40 210 L360 210 M200 50 L200 370" stroke="rgba(255,255,255,0.05)" stroke-width="0.8" />

  <!-- Shoulders & Torso: Formal Civic / Tactical High-Collar Uniform -->
  <path d="M80 480 Q130 350 200 350 Q270 350 320 480 Z" fill="#18152B" />
  <path d="M120 480 Q160 365 200 365 Q240 365 280 480 Z" fill="#241E3D" />
  <!-- Lapel / Trim -->
  <path d="M175 350 L200 395 L225 350" fill="none" stroke="#C5AB78" stroke-width="2.5" />
  <circle cx="200" cy="405" r="4" fill="#C5AB78" />

  <!-- Neck -->
  <rect x="178" y="270" width="44" height="90" rx="6" fill="${i}" />
  <path d="M178 320 Q200 345 222 320" fill="none" stroke="rgba(0,0,0,0.08)" stroke-width="2" />

  <!-- Aquatic / Gills Feature -->
  ${s.includes("mer")||s.includes("siren")?`
    <path d="M172 290 Q176 295 174 305 M170 300 Q174 305 172 315" stroke="#73C6B6" stroke-width="2" stroke-linecap="round" opacity="0.6"/>
    <path d="M228 290 Q224 295 226 305 M230 300 Q226 305 228 315" stroke="#73C6B6" stroke-width="2" stroke-linecap="round" opacity="0.6"/>
  `:""}

  <!-- Head Base / Jawline -->
  <path d="M140 180 Q140 290 200 305 Q260 290 260 180 Q260 110 200 110 Q140 110 140 180 Z" fill="url(#${g})" />

  <!-- Ears & Piercings / Fins -->
  ${s.includes("mer")||s.includes("siren")?`
    <!-- Fin-like ears -->
    <path d="M138 180 Q115 160 120 205 Q135 200 140 195 Z" fill="${i}" opacity="0.9" />
    <path d="M262 180 Q285 160 280 205 Q265 200 260 195 Z" fill="${i}" opacity="0.9" />
  `:`
    <!-- Standard / Celestial tapered ears -->
    <ellipse cx="136" cy="195" rx="8" ry="18" fill="${i}" />
    <ellipse cx="264" cy="195" rx="8" ry="18" fill="${i}" />
  `}

  <!-- Hair Back / Volume -->
  <path d="M130 150 Q120 230 110 320 Q150 290 150 240 M270 150 Q280 230 290 320 Q250 290 250 240" fill="${r}" opacity="0.5" />

  <!-- Facial Shading (Cheekbones & Nose Bridge) -->
  <path d="M196 175 L196 235 L208 238 L192 238" fill="none" stroke="rgba(100,80,120,0.22)" stroke-width="2.5" stroke-linecap="round" />
  <ellipse cx="168" cy="210" rx="14" ry="7" fill="rgba(200,140,160,0.12)" />
  <ellipse cx="232" cy="210" rx="14" ry="7" fill="rgba(200,140,160,0.12)" />

  <!-- Eyes -->
  <!-- Left Eye -->
  <ellipse cx="172" cy="188" rx="14" ry="7" fill="#FFFFFF" />
  <ellipse cx="172" cy="188" rx="6.5" ry="6.5" fill="${u}" />
  <circle cx="172" cy="188" r="2.5" fill="#111" />
  <circle cx="174" cy="186" r="1.5" fill="#FFFFFF" />
  <path d="M156 186 Q172 178 188 186" fill="none" stroke="#2C2849" stroke-width="2.2" stroke-linecap="round" />

  <!-- Right Eye -->
  <ellipse cx="228" cy="188" rx="14" ry="7" fill="#FFFFFF" />
  <ellipse cx="228" cy="188" rx="6.5" ry="6.5" fill="${u}" />
  <circle cx="228" cy="188" r="2.5" fill="#111" />
  <circle cx="230" cy="186" r="1.5" fill="#FFFFFF" />
  <path d="M212 186 Q228 178 244 186" fill="none" stroke="#2C2849" stroke-width="2.2" stroke-linecap="round" />

  <!-- Eyebrows -->
  <path d="M156 176 Q172 170 188 174" fill="none" stroke="${r}" stroke-width="3" stroke-linecap="round" />
  <path d="M212 174 Q228 170 244 176" fill="none" stroke="${r}" stroke-width="3" stroke-linecap="round" />

  <!-- Mouth -->
  <path d="M185 264 Q200 270 215 264" fill="none" stroke="#A93226" stroke-width="2.2" stroke-linecap="round" opacity="0.8" />
  <path d="M188 263 Q200 266 212 263" fill="none" stroke="rgba(0,0,0,0.2)" stroke-width="1.2" />

  <!-- Front Hair Style -->
  <path d="M136 175 Q150 115 200 115 Q250 115 264 175 Q240 135 200 140 Q160 135 136 175 Z" fill="${r}" />
  <path d="M145 160 Q180 125 215 145" fill="none" stroke="${f}" stroke-width="2.5" opacity="0.4" />
  <path d="M170 120 Q200 105 230 120" fill="none" stroke="${f}" stroke-width="2" opacity="0.4" />

  <!-- Species Markings (Celestial Forehead Crest, Frost Crystals, or Dermal Spark) -->
  ${s.includes("angel")||s.includes("lightborn")||s.includes("aether")?`
    <!-- Celestial Forehead Star -->
    <path d="M200 138 L202 144 L208 146 L202 148 L200 154 L198 148 L192 146 L198 144 Z" fill="#C5AB78" opacity="0.85" filter="url(#glow-${c})" />
  `:s.includes("frost")?`
    <!-- Glacial Crystal Marks on cheek -->
    <circle cx="158" cy="205" r="1.5" fill="#FFFFFF" opacity="0.8" />
    <circle cx="162" cy="208" r="1.2" fill="#FFFFFF" opacity="0.8" />
    <circle cx="155" cy="210" r="1.2" fill="#FFFFFF" opacity="0.8" />
  `:""}

  <!-- Official Identification Stamp in lower right -->
  <g transform="translate(290, 410) scale(0.65)" opacity="0.75">
    <circle cx="40" cy="40" r="36" fill="none" stroke="#C5AB78" stroke-width="2" />
    <circle cx="40" cy="40" r="30" fill="none" stroke="#C5AB78" stroke-width="1" stroke-dasharray="3,3" />
    <text x="40" y="36" font-family="system-ui, sans-serif" font-size="8" font-weight="bold" fill="#C5AB78" text-anchor="middle">AURA</text>
    <text x="40" y="47" font-family="system-ui, sans-serif" font-size="7" fill="#C5AB78" text-anchor="middle">OFFICIAL</text>
  </g>
</svg>`;return`data:image/svg+xml;utf8,${encodeURIComponent(y)}`}function v(e,d){try{const c="miraverse-identity-registry-v3",s=localStorage.getItem(c);if(s)try{const t=JSON.parse(s);if(Array.isArray(t)){const a=t.findIndex(i=>i.record===e||i.maid===e||i.id===e||i.legacyRecord===e);a>=0&&(t[a].portraitData=d,localStorage.setItem(c,JSON.stringify(t)))}}catch{}const l="miraverse-canonical-identities-v1",o=localStorage.getItem(l);if(o)try{const t=JSON.parse(o);if(Array.isArray(t)){const a=t.findIndex(i=>i.record===e||i.maid===e||i.id===e||i.legacyRecord===e);a>=0&&(t[a].portraitData=d,localStorage.setItem(l,JSON.stringify(t)),w(async()=>{const{set:i}=await import("./vendor-runtime-B716weoc.js").then(n=>n.bm);return{set:i}},__vite__mapDeps([0,1,2])).then(({set:i})=>{i(l,t).catch(()=>{})}).catch(()=>{}))}}catch{}return typeof window<"u"&&(window.postMessage({source:"meridion-registry",type:"citizens-changed"},window.location.origin),window.dispatchEvent(new Event("storage"))),!0}catch(c){return console.error("Failed to persist citizen portrait:",c),!1}}export{b,x as d,C as g,v as p};
