"""
One-off: local Dofus 3 client -> per-class "bgSelect" background art (the
illustrated patron-deity scene shown behind the character on the class
selection screen). Reference dump for review, not wired into the site.

Source: Content/Picto/UI/class_assets_.bundle, Sprite/Texture2D objects named
"bgSelect_<breed>". Same bundle and breed-id scheme as extract-class-logos.py.
"""

import os
import re
import warnings

import UnityPy

UnityPy.config.FALLBACK_UNITY_VERSION = '6000.3.16f1'
warnings.filterwarnings('ignore')

CLIENT = os.path.join(os.environ.get('LOCALAPPDATA', ''), 'Ankama', 'Dofus-dofus3')
BUNDLE = os.path.join(CLIENT, 'Dofus_Data', 'StreamingAssets', 'Content', 'Picto', 'UI', 'class_assets_.bundle')
OUT = os.path.join('docs', 'brand', 'reference', 'class-select-backgrounds')

text = open('src/data/classes.generated.ts', encoding='utf-8').read()
rows = re.findall(r'"id": "(\w+)",\s*"name": "[^"]+",\s*"breed": (\d+)', text)
breed_to_id = {b: i for i, b in rows}

os.makedirs(OUT, exist_ok=True)
env = UnityPy.load(BUNDLE)

best = {}
for obj in env.objects:
    if obj.type.name not in ('Sprite', 'Texture2D'):
        continue
    data = obj.read()
    name = getattr(data, 'm_Name', None)
    if not name or not name.startswith('bgSelect_'):
        continue
    breed = name[len('bgSelect_'):]
    if not breed.isdigit():
        continue
    img = data.image
    if breed not in best or img.size[0] > best[breed].size[0]:
        best[breed] = img

for breed, img in sorted(best.items(), key=lambda kv: int(kv[0])):
    cls = breed_to_id.get(breed, f'breed{breed}')
    path = os.path.join(OUT, f'{cls}.png')
    img.save(path)
    print(f'{cls} (breed {breed}): {img.size} -> {path}')

print(f'{len(best)} images -> {OUT}')
