"""Build review-only OG compositions from the native 0.4 design system."""
from pathlib import Path
from functools import lru_cache
import base64
import hashlib
import json
import subprocess
import xml.etree.ElementTree as ET
from PIL import Image, ImageDraw, ImageFont
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

OUT = Path(__file__).resolve().parent
ROOT = OUT.parents[4]
FONTS = ROOT / 'src/worker/fonts'
DARK = dict(bg='#111615', panel='#191e1c', ink='#e9e8df', accent='#e4b28b', muted='#a1aaa0', line='#343c35')
LIGHT = dict(bg='#eeeae0', panel='#faf8f0', ink='#202b28', accent='#8c482e', muted='#59655f', line='#cfcec3')
BODY = 'SourceSans3-Regular.ttf'
DISPLAY = 'Alegreya-SemiBold.ttf'
MONO = 'IBMPlexMono-Medium.ttf'

@lru_cache
def face(name):
    return TTFont(FONTS / name)

def text(value, size, x, y, color, font=BODY, spacing=0):
    f = face(font)
    glyphs, cmap = f.getGlyphSet(), f.getBestCmap()
    scale = size / f['head'].unitsPerEm
    paths = []
    for char in value:
        name = cmap.get(ord(char), '.notdef')
        pen = SVGPathPen(glyphs)
        glyphs[name].draw(TransformPen(pen, (scale, 0, 0, -scale, x, y)))
        paths.append(pen.getCommands())
        x += f['hmtx'][name][0] * scale + spacing
    return '<path fill="' + color + '" d="' + ' '.join(paths) + '"/>'

def rect(x, y, w, h, fill, stroke='none', radius=0):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{radius}" fill="{fill}" stroke="{stroke}"/>'

def line(x1, y1, x2, y2, color):
    return f'<path d="M{x1} {y1}H{x2}" stroke="{color}"/>' if y1 == y2 else f'<path d="M{x1} {y1}L{x2} {y2}" stroke="{color}"/>'

def image(path, x, y, w, h):
    path = ROOT / path
    data = base64.b64encode(path.read_bytes()).decode()
    return f'<image href="data:image/png;base64,{data}" x="{x}" y="{y}" width="{w}" height="{h}" preserveAspectRatio="xMidYMid meet"/>'

def logo(x, y, width, light=False):
    raw = (ROOT / 'public/brand/lockup-horizontal.svg').read_text()
    if light:
        raw = raw.replace('#e9e8df', LIGHT['ink']).replace('#e4b28b', LIGHT['accent'])
    el = ET.fromstring(raw)
    el.set('x', str(x))
    el.set('y', str(y))
    el.set('width', str(width))
    el.set('height', str(width * 160 / 660))
    return ET.tostring(el, encoding='unicode')

def header(p, light=False):
    return logo(36, 21, 294, light) + text('THE WORKSHOP OF THE TWELVE', 13, 792, 65, p['muted'], MONO)

def footer(p):
    s = line(48, 545, 1152, 545, p['line'])
    s += text('Builds', 23, 48, 586, p['ink'])
    s += text('Optimizer', 23, 160, 586, p['ink'])
    s += text('Magesmithy', 23, 310, 586, p['ink'])
    s += text('Combat', 23, 482, 586, p['ink'])
    s += text('Community', 23, 607, 586, p['ink'])
    s += text('dofusforge.com', 17, 954, 586, p['accent'], MONO)
    return s

def screenshot(path, x, y, w, h):
    s = rect(x-9, y-9, w+18, h+18, '#000000', radius=8)
    s += rect(x-4, y-4, w+8, h+8, '#28312a', '#59655f', 6)
    return s + image(path, x, y, w, h)

def save(name, p, content):
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">{rect(0,0,1200,630,p["bg"])}{content}</svg>'
    (OUT / (name+'.svg')).write_text(svg, encoding='utf-8')

p = DARK
s = header(p)
s += text('Your build.', 84, 48, 220, p['ink'], DISPLAY)
s += text('Every detail.', 84, 48, 300, p['accent'], DISPLAY)
s += text('Plan your gear. Find the right stats.', 24, 52, 355, p['muted'])
s += text('Make it yours.', 24, 52, 387, p['muted'])
s += rect(52, 432, 215, 45, p['accent'], radius=4)
s += text('Build. Refine. Share.', 21, 66, 461, p['bg'])
s += '<g transform="rotate(-3 853 319)">'
s += screenshot('public/brand/screenshots/planner-wide.png', 536, 142, 650, 365.625)
s += '</g>'
s += footer(p)
save('a-workshop-tinta', p, s)

s = header(p)
s += text('One workshop.', 75, 48, 205, p['ink'], DISPLAY)
s += text('Every possibility.', 75, 48, 278, p['accent'], DISPLAY)
s += text('Create your next Dofus build.', 25, 52, 326, p['muted'])
for i, (label, desc) in enumerate([
    ('Build & optimize', 'Equipment, sets and stat goals.'),
    ('Test & compare', 'Spells, combat and magesmithy.'),
    ('Discover & share', 'Community builds. Your own ideas.')
]):
    y = 375 + i * 51
    s += text('0'+str(i+1), 14, 52, y, p['accent'], MONO)
    s += text(label, 24, 92, y+1, p['ink'], DISPLAY)
    s += text(desc, 18, 92, y+23, p['muted'])
s += rect(697, 115, 455, 409, '#141b18', radius=4)
s += text('IOP', 160, 787, 286, '#202923', 'BarlowCondensed-SemiBold.ttf', 8)
s += '<ellipse cx="926" cy="481" rx="93" ry="12" fill="#111615" stroke="#343c35"/>'
s += image('public/brand/workshop-character.png', 796, 117, 247, 366)
items=['item-9461.png','item-958.png','item-8098.png','item-9464.png','item-8877.png','item-8861.png']
for i, item in enumerate(items):
    x = 718 if i < 3 else 1060
    y = 148 + (i % 3) * 96
    s += rect(x, y, 72, 72, p['panel'], p['line'], 4)
    s += image('docs/design-v0.4/assets/'+item, x+7, y+7, 58, 58)
for i in range(3):
    s += image(f'public/brand/workshop-dofus-{i+1}.png', 851+i*55, 473, 44, 44)
s += footer(p)
save('b-character-tinta', p, s)

p = LIGHT
s = header(p, True)
s += text('Build smarter.', 70, 48, 198, p['ink'], DISPLAY)
s += text('Play your way.', 70, 48, 273, p['accent'], DISPLAY)
s += text('Your equipment. Your strategy.', 25, 52, 326, p['muted'])
s += text('One place to bring it together.', 25, 52, 359, p['muted'])
s += line(52, 401, 415, 401, p['line'])
s += text('Plan  /  Optimize  /  Compare', 22, 52, 439, p['ink'])
s += text('Mage  /  Simulate  /  Share', 22, 52, 473, p['ink'])
s += screenshot('public/brand/screenshots/planner-wide.png', 506, 124, 640, 360)
s += screenshot('public/brand/screenshots/sets-wide.png', 778, 331, 356, 200.25)
s += footer(p)
save('c-workshop-mineral', p, s)

js = """import {readFileSync,writeFileSync} from 'node:fs';import {Resvg} from '@cf-wasm/resvg/node';for(const file of process.argv.slice(1)){const r=await Resvg.async(readFileSync(file));writeFileSync(file.replace(/\\.svg$/,'.png'),r.render().asPng());}"""
names = ['a-workshop-tinta','b-character-tinta','c-workshop-mineral']
subprocess.run(['node','--input-type=module','--eval',js,*[str(OUT/(n+'.svg')) for n in names]], cwd=ROOT, check=True)
records=[]
for n in names:
    with Image.open(OUT/(n+'.png')) as im:
        assert im.size == (1200,630)
        im.convert('RGB').save(OUT/(n+'.jpg'),quality=94,subsampling=0,optimize=True)
    path=OUT/(n+'.jpg')
    records.append(dict(file=path.name,dimensions=[1200,630],bytes=path.stat().st_size,sha256=hashlib.sha256(path.read_bytes()).hexdigest()))
canvas=Image.new('RGB',(1248,748),DARK['bg'])
draw=ImageDraw.Draw(canvas)
font=ImageFont.truetype(str(FONTS/BODY),22)
tiles=[('Original',ROOT/'public/brand/og-v04-en.jpg')]+[(label,OUT/(n+'.jpg')) for label,n in zip(['A — Workshop / Tinta','B — Character / Tinta','C — Workshop / Mineral'],names)]
for i,(label,path) in enumerate(tiles):
    x,y=16+(i%2)*624,12+(i//2)*374
    draw.text((x,y),label,font=font,fill=DARK['accent'])
    with Image.open(path) as im:
        canvas.paste(im.resize((600,315),Image.Resampling.LANCZOS),(x,y+34))
canvas.save(OUT/'comparison.jpg',quality=94,subsampling=0,optimize=True)
(OUT/'exports.json').write_text(json.dumps(records,indent=2)+'\n',encoding='utf-8')
print(json.dumps(records,indent=2))
