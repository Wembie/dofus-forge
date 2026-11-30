import {chromium} from '@playwright/test';
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve,basename} from 'node:path';
const root=resolve(fileURLToPath(new URL('../../../../../',import.meta.url)));
const out=fileURLToPath(new URL('./sources/',import.meta.url));mkdirSync(out,{recursive:true});
const base=process.argv[2]??'http://127.0.0.1:4173';
const manifest=JSON.parse(readFileSync(resolve(root,'docs/design-v0.4/assets/manifest.json'),'utf8'));
const icons=new Map(manifest.filter(x=>x.url).map(x=>[basename(x.url),resolve(root,x.file)]));
const encoded=readFileSync(out+'build-encoded.txt','utf8').trim();
const snap=JSON.parse(Buffer.from(encoded.slice(3),'base64url').toString('utf8'));
const equipment=JSON.parse(readFileSync(resolve(root,'public/data/en/equipment.json'),'utf8'));
const assetDir=out+'game-assets/';mkdirSync(assetDir,{recursive:true});
const chosen=equipment.filter(item=>snap.e.includes(item.ankama_id));
await Promise.all(chosen.map(async item=>{
 const target=assetDir+'item-'+item.ankama_id+'.png';
 if(!existsSync(target)){
  const response=await fetch('https://dofusforge.com'+item.image_url);
  if(!response.ok)throw Error('Game asset '+item.ankama_id+': '+response.status);
  writeFileSync(target,Buffer.from(await response.arrayBuffer()));
 }
 icons.set(basename(item.image_url),target);
}));
writeFileSync(out+'game-assets/manifest.json',JSON.stringify(chosen.map(item=>({id:item.ankama_id,name:item.name,source:'https://dofusforge.com'+item.image_url,file:'item-'+item.ankama_id+'.png'})),null,2)+'\n');
const browser=await chromium.launch();
const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1,colorScheme:'dark',reducedMotion:'reduce'});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
await page.addInitScript(()=>{localStorage.setItem('dofus-forge-theme','dark');localStorage.setItem('i18nextLng','en')});
await page.route('**/char/**',async route=>{
 const key=new URL(route.request().url()).pathname.slice('/char/'.length);
 const file=resolve(root,'char-assets',key);
 if(existsSync(file)){await route.fulfill({path:file,contentType:file.endsWith('.json')?'application/json':file.endsWith('.webp')?'image/webp':'application/octet-stream'});}
 else await route.continue();
});
await page.route('**/img/item/**',async route=>{
 const file=icons.get(basename(new URL(route.request().url()).pathname));
 if(file)await route.fulfill({path:file,contentType:'image/png'});else await route.continue();
});
await page.goto(base+'/en/?b='+encodeURIComponent(encoded),{waitUntil:'networkidle',timeout:60000});
await page.locator('html[data-hydrated]').waitFor();
await page.getByRole('heading',{level:1}).waitFor();
await page.waitForTimeout(2500);
await page.evaluate(()=>document.fonts.ready);
await page.screenshot({path:out+'planner.png'});
console.log('planner: '+await page.getByRole('heading',{level:1}).innerText());
await page.getByRole('button',{name:'The Forger',exact:true}).click();
const forge=page.getByRole('dialog');
await forge.waitFor();
await forge.getByRole('button',{name:'Add AP to the order',exact:true}).click();
await forge.getByRole('button',{name:'Add MP to the order',exact:true}).click();
await page.waitForTimeout(400);
await forge.screenshot({path:out+'forger.png'});
await page.keyboard.press('Escape');
await page.waitForTimeout(300);
const hatItem=chosen.find(item=>item.ankama_id===snap.e[0]);
const hat=page.getByRole('button',{name:'Hat: '+hatItem.name,exact:true});
await hat.focus();
await hat.press('r');
const mage=page.getByRole('dialog');
await mage.waitFor();
await mage.getByRole('tab',{name:/^Transcendence/}).click();
await page.waitForTimeout(300);
await mage.screenshot({path:out+'magesmithy.png'});
writeFileSync(out+'capture-report.json',JSON.stringify({base,viewport:{width:1440,height:900},snapshot:snap,pageErrors:errors},null,2)+'\n');
await browser.close();
