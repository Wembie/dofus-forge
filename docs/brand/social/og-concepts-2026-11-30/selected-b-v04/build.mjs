import {chromium} from '@playwright/test';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
const out=fileURLToPath(new URL('.',import.meta.url));
const root=resolve(out,'../../../../..');
const apply=process.argv.includes('--apply');
const languages=apply?['en','es','fr','pt']:['en'];
const renderDir=apply?resolve(root,'temp/brand-v04/selected-b'):out;
mkdirSync(renderDir,{recursive:true});
const data=(path,type='image/png')=>'data:'+type+';base64,'+readFileSync(resolve(root,path)).toString('base64');
const local=(name)=>data('docs/brand/social/og-concepts-2026-11-30/selected-b-v04/sources/'+name);
const font=(folder,file)=>data('public/fonts/'+folder+'/'+file,'font/woff2');
const logo=readFileSync(resolve(root,'public/brand/lockup-horizontal.svg'),'utf8').replace('<svg ','<svg class="brand" ');
const frameCss=readFileSync(resolve(root,'src/features/profile/streakFrame.css'),'utf8');
function reward(slug,tier){
 const engraved=tier!=='bronze',crest=tier==='gold'||tier==='molten';
 const svg='<svg class="streak-frame-ornament" viewBox="0 0 120 120" aria-hidden="true"><circle class="frame-rim" cx="60" cy="60" r="54"/>'+(engraved?'<circle class="frame-etch" cx="60" cy="60" r="57"/>':'')+'<path class="frame-clasp" d="M2 56 6 53 12 56 12 64 6 67 2 64ZM108 56 114 53 118 56 118 64 114 67 108 64Z"/><path class="frame-rivet" d="M5 59H9V61H5ZM111 59H115V61H111Z"/>'+(engraved?'<path class="frame-clasp" d="M54 5 60 2 66 5 64 10H56Z"/>':'')+(crest?'<path class="frame-clasp" d="M48 110 54 107H66L72 110 67 117 60 120 53 117Z"/><path class="frame-stamp" d="M53 110H67L65 113H62V115H65V116H55V115H58V113H56Z"/>'+(tier==='molten'?'<path class="frame-inlay" d="M59 2 62 5 60 8 57 5ZM3 60 6 57 9 60 6 63ZM111 60 114 57 117 60 114 63Z"/>':''):'<path class="frame-clasp" d="M56 111H64L66 115 60 118 54 115Z"/>')+'</svg>';
 return '<span class="streak-frame" data-tier="'+tier+'"><img src="'+data('public/avatars/exclusive/v1/'+slug+'.webp','image/webp')+'" alt="'+slug+' exclusive profile reward">'+svg+'</span>';
}
const browser=await chromium.launch();
for(const lang of languages){
console.log('Rendering selected OG: '+lang);
const strings=JSON.parse(readFileSync(resolve(root,'public/locales',lang,'translation.json'),'utf8'));
const t=key=>{const value=strings['brand_og_'+key];if(typeof value!=='string')throw Error('Missing OG copy: '+lang+'/'+key);return value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');};
const stem=apply?'og-v04-'+lang:'og-b-real-v04';
const html=`<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><title>Dofus Forge — real product OG</title><style>
@font-face{font-family:Alegreya;src:url('${font('alegreya','Alegreya-v04.woff2')}');font-weight:400 900}
@font-face{font-family:Source;src:url('${font('sourcesans3','SourceSans3-v04.woff2')}');font-weight:300 900}
@font-face{font-family:Barlow;src:url('${font('barlowcondensed','BarlowCondensed-SemiBold-v04.woff2')}');font-weight:600}
*{box-sizing:border-box}html,body{margin:0;width:1200px;height:630px;overflow:hidden;background:#111615;color:#e9e8df}
body{font-family:Source,sans-serif;--canvas:#111615;--gold:#e4b28b;--gold-bright:#f1c6a5}.poster{position:relative;width:1200px;height:630px;overflow:hidden;isolation:isolate;background:#111615}
.grain{position:absolute;inset:0;opacity:.045;pointer-events:none;z-index:12}
.backdrop{position:absolute;inset:0;width:1200px;height:630px;object-fit:fill}
.rule{display:none}
.brand{position:absolute;left:27px;top:15px;width:414px;height:100px;z-index:8}
.copy{position:absolute;left:42px;top:138px;z-index:7}
h1{font:600 70px/.97 Alegreya,serif;letter-spacing:-1.2px;margin:0}
h1 span{display:block;white-space:nowrap}h1{width:421px}h1 .accent{color:#e4b28b;margin-top:8px}
.tagline{font-size:23px;margin:18px 0 0;letter-spacing:.1px}
.address{display:inline-flex;align-items:center;gap:24px;margin-top:24px;height:52px;padding:0 24px;border-radius:5px;background:#e4b28b;color:#231d17;font-size:28px;font-weight:650;letter-spacing:.2px}
.address svg{width:23px;height:23px;stroke:currentColor;fill:none;stroke-width:2}
.main-window{position:absolute;left:482px;top:60px;width:692px;height:433px;padding:3px;border:1px solid #80634d;border-radius:9px;background:#28312a;box-shadow:-12px 22px 35px #0007;transform:perspective(1700px) rotateY(-7deg) rotateZ(-3.5deg);transform-origin:50% 50%;z-index:2;overflow:hidden}
.main-window img{display:block;width:100%;height:100%;object-fit:cover;border-radius:5px}
.mini{position:absolute;margin:0;padding:2px;background:#191e1c;border:1px solid #343c35;border-radius:6px;box-shadow:-7px 12px 24px #0009;z-index:5;overflow:hidden}
.mini .viewport{position:relative;width:100%;height:144px;overflow:hidden;border-radius:3px;background:#191e1c}
.mini img{display:block;position:absolute;left:0;top:0;width:486px;max-width:none;height:auto}
.mini figcaption{height:29px;display:flex;align-items:center;gap:8px;padding:0 10px;font-size:15px;font-weight:650;color:#e9e8df;border-top:1px solid #343c35}
.mini figcaption span{font-size:12px;font-weight:400;color:#a1aaa0}
.forger{left:441px;top:355px;width:280px;transform:rotate(-5deg)}
.mage{left:717px;top:365px;width:266px;transform:rotate(1.5deg);z-index:6}
.mage img{width:345px}
.dofus{position:absolute;object-fit:contain;z-index:8;filter:drop-shadow(-4px 9px 7px #0008)}
.sylvan{left:957px;top:357px;width:149px;height:180px;transform:rotate(-8deg)}
.crimson{left:1033px;top:410px;width:125px;height:141px;transform:rotate(9deg);z-index:9}
.turquoise{left:1085px;top:429px;width:101px;height:119px;transform:rotate(10deg);z-index:10}
.ivory{left:929px;top:407px;width:99px;height:126px;transform:rotate(-13deg);z-index:7}
.ochre{left:1053px;top:367px;width:108px;height:136px;transform:rotate(11deg);z-index:7}
.gear{position:absolute;object-fit:contain;z-index:7;filter:drop-shadow(-3px 6px 6px #0009)}
.mace{left:1046px;top:299px;width:102px;height:127px;transform:rotate(-19deg)}
.shield{left:1104px;top:339px;width:84px;height:93px;transform:rotate(15deg)}
.streak{position:absolute;left:43px;top:487px;height:57px;display:flex;align-items:center;gap:18px;z-index:9}
.reward-portraits{display:flex;padding-left:5px;gap:0}
.reward-portraits .streak-frame{width:45px;height:45px;margin-left:-4px;background:#111615}
.reward-portraits img{width:45px;height:45px;object-fit:cover;border-radius:50%}
.reward-copy strong{display:block;font-size:17px;line-height:22px;font-weight:650;color:#e9e8df}
.reward-copy span{display:block;font-size:13px;line-height:19px;color:#a1aaa0}
.footer{position:absolute;left:0;right:0;bottom:0;height:72px;display:flex;justify-content:center;align-items:center;gap:27px;border-top:1px solid #59655f;background:#111615d9;z-index:11;font-size:27px;font-weight:600;letter-spacing:.25px}
.footer b{color:#e4b28b;font-size:28px;font-weight:400}
${frameCss}
</style></head><body><main class="poster">
<img class="backdrop" src="${local('background-plate.png')}" alt="Decorative teal watercolor workshop wall and foliage"><div class="rule"></div>
${logo}
<div class="copy"><h1><span>${t('headline_1')}</span><span>${t('headline_2')}</span><span class="accent">${t('headline_3')}</span></h1>
<p class="tagline">${t('tagline')}</p><div class="address">dofusforge.com<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 18 18 6M6 6h12v12"/></svg></div></div>
<div class="main-window"><img src="${local('planner.png')}" alt="Actual Dofus Forge 0.4 workshop with the selected Cra PvP build, mount, equipment and computed statistics"></div>
<figure class="mini forger"><div class="viewport"><img src="${local('forger.png')}" alt="Actual Forger order with AP and MP goals"></div><figcaption>${t('forger')}<span>${t('optimization')}</span></figcaption></figure>
<figure class="mini mage"><div class="viewport"><img src="${local('magesmithy.png')}" alt="Actual magesmithy interface with original rune icons"></div><figcaption>${t('magesmithy')}<span>${t('runes')}</span></figcaption></figure>
<img class="gear mace" src="${local('game-assets/item-31760.png')}" alt="Original Bony Mace from the selected build">
<img class="gear shield" src="${local('game-assets/item-22191.png')}" alt="Original War's Fortress from the selected build">
<img class="dofus ivory" src="${local('game-assets/item-7115.png')}" alt="Original Ivory Dofus from the selected build">
<img class="dofus ochre" src="${local('game-assets/item-7754.png')}" alt="Original Ochre Dofus from the selected build">
<img class="dofus sylvan" src="${local('game-assets/item-29136.png')}" alt="Original Sylvan Dofus from the selected build">
<img class="dofus crimson" src="${local('game-assets/item-694.png')}" alt="Original Crimson Dofus from the selected build">
<img class="dofus turquoise" src="${local('game-assets/item-739.png')}" alt="Original Turquoise Dofus from the selected build">
<div class="streak"><div class="reward-portraits">${reward('kerubim','bronze')}${reward('julith','silver')}${reward('ogrest','molten')}</div><div class="reward-copy"><strong>${t('rewards')}</strong><span>${t('reward_items')}</span></div></div>
<div class="footer"><span>${t('planner')}</span><b>/</b><span>${t('optimizer')}</span><b>/</b><span>${t('magesmithy')}</span><b>/</b><span>${t('community')}</span></div>
</main></body></html>`;
writeFileSync(resolve(renderDir,stem+'.html'),html);
const page=await browser.newPage({viewport:{width:1200,height:630},deviceScaleFactor:2});
await page.goto(pathToFileURL(resolve(renderDir,stem+'.html')).href,{waitUntil:'load'});
await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(async image=>{try{await image.decode()}catch{throw Error('Cannot decode OG asset: '+image.alt)}}))});
await page.evaluate(()=>{const heading=document.querySelector('h1');const size=parseFloat(getComputedStyle(heading).fontSize);const width=Math.max(...[...heading.children].map(span=>span.scrollWidth));if(width>421)heading.style.fontSize=(size*421/width)+'px';});
await page.screenshot({path:resolve(renderDir,stem+'-master.png')});
const boxes=await page.locator('.copy,.brand,.main-window,.mini,.dofus,.footer').evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return {class:n.className?.baseVal??n.className,x:r.x,y:r.y,width:r.width,height:r.height}}));
writeFileSync(resolve(renderDir,apply?stem+'-layout.json':'layout-review.json'),JSON.stringify(boxes,null,2)+'\n');
await page.close();
}
await browser.close();
const py=`from pathlib import Path
from PIL import Image
import sys,hashlib,json,base64,shutil
out=Path(sys.argv[1])
apply=sys.argv[2]=='apply'
if apply:
 public=Path(sys.argv[3])/'public'
 brand=public/'brand'
 for lang in ['en','es','fr','pt']:
  stem='og-v04-'+lang
  with Image.open(out/(stem+'-master.png')) as im:
   assert im.size==(2400,1260)
   small=im.resize((1200,630),Image.Resampling.LANCZOS)
   small.save(brand/(stem+'.png'))
   small.convert('RGB').save(brand/(stem+'.jpg'),quality=95,subsampling=0,optimize=True)
  data=base64.b64encode((brand/(stem+'.png')).read_bytes()).decode()
  (brand/(stem+'.svg')).write_text('<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630"><image width="1200" height="630" href="data:image/png;base64,'+data+'"/></svg>',encoding='utf-8')
  shutil.copyfile(brand/(stem+'.jpg'),brand/('og-preview-'+lang+'.jpg'))
 for directory in [brand,public]:
  shutil.copyfile(brand/'og-v04-en.jpg',directory/'og-preview.jpg')
 print('Selected B applied to all four public language cards and preview aliases.')
 sys.exit(0)
master=out/'og-b-real-v04-master.png'
with Image.open(master) as im:
 assert im.size==(2400,1260)
 small=im.resize((1200,630),Image.Resampling.LANCZOS)
 small.save(out/'og-b-real-v04.png')
 small.convert('RGB').save(out/'og-b-real-v04.jpg',quality=95,subsampling=0,optimize=True)
 small.resize((600,315),Image.Resampling.LANCZOS).save(out/'preview-600.png')
records=[]
for name in ['og-b-real-v04-master.png','og-b-real-v04.png','og-b-real-v04.jpg']:
 p=out/name
 with Image.open(p) as im: size=list(im.size)
 records.append(dict(file=name,dimensions=size,bytes=p.stat().st_size,sha256=hashlib.sha256(p.read_bytes()).hexdigest()))
(out/'exports.json').write_text(json.dumps(records,indent=2)+'\\n',encoding='utf-8')
print(json.dumps(records,indent=2))
`;
process.stdout.write(execFileSync('python',['-c',py,renderDir,apply?'apply':'review',root],{encoding:'utf8'}));
