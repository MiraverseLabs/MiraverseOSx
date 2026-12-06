import { chromium } from '@playwright/test';
const b=await chromium.launch();const p=await b.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
await p.route('**/api/**',r=>r.fulfill({status:503,contentType:'application/json',body:'{}'}));
await p.goto('http://127.0.0.1:4174');await p.getByRole('button',{name:'Admin Login',exact:true}).click();await p.getByRole('button',{name:'Open Orbit',exact:true}).waitFor();
for(const id of ['meridian-classic','aetheric-twilight','verdant-realm','solar-court','coastal-dawn']){
 await p.evaluate(async id=>{const {useOSStore}=await import('/src/store/useOSStore.ts');useOSStore.getState().setDesktopTheme(id)},id);
 await p.waitForFunction(id=>document.querySelector('.mira-desktop')?.getAttribute('data-theme')===id,id);
 console.log('palette OK',id);
}
await p.evaluate(async()=>{const {useOSStore}=await import('/src/store/useOSStore.ts');useOSStore.getState().setDesktopTheme('aetheric-twilight')});
await p.getByRole('button',{name:'Open Orbit',exact:true}).click();
console.log('icon frames',await p.locator('.app-glyph').first().evaluate(e=>({border:getComputedStyle(e).borderWidth,pseudo:getComputedStyle(e,'::before').display})));
await p.setViewportSize({width:390,height:844});await p.screenshot({path:'.visual-review/launcher-narrow.png'});
console.log('narrow dialog',await p.locator('.app-drawer').evaluate(e=>({width:e.getBoundingClientRect().width,screen:innerWidth})));
await b.close();
