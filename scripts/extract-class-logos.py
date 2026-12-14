"""
ETL: local Dofus 3 client -> per-class background logo (the faint crest/weapon
watermark shown behind the character stage, e.g. crossed arrows for Cra).

Usage:
  python scripts/extract-class-logos.py [--client PATH] [--out DIR]

Unlike extract-characters.py's animated-character pipeline (uploaded to R2,
never committed), these are small static PNGs committed straight to the repo,
the same way the class portraits under public/data/classes are.

Source: Content/Picto/UI/class_assets_.bundle, Sprite/Texture2D objects named
"logo_<breed>" (pale grayscale art, already styled for background use). Keyed
directly by the game's breed id -- the same id already used throughout
src/data/classes.generated.ts and the character-extraction pipeline.
"""

import argparse
import os
import warnings

import UnityPy

UnityPy.config.FALLBACK_UNITY_VERSION = '6000.3.16f1'
warnings.filterwarnings('ignore')

DEFAULT_CLIENT = os.path.join(os.environ.get('LOCALAPPDATA', ''), 'Ankama', 'Dofus-dofus3')
DEFAULT_OUT = os.path.join('public', 'data', 'classes', 'logos')
BUNDLE = os.path.join('Dofus_Data', 'StreamingAssets', 'Content', 'Picto', 'UI', 'class_assets_.bundle')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--client', default=DEFAULT_CLIENT)
    ap.add_argument('--out', default=DEFAULT_OUT)
    args = ap.parse_args()

    os.makedirs(args.out, exist_ok=True)
    env = UnityPy.load(os.path.join(args.client, BUNDLE))

    best = {}
    for obj in env.objects:
        if obj.type.name not in ('Sprite', 'Texture2D'):
            continue
        data = obj.read()
        name = getattr(data, 'm_Name', None)
        if not name or not name.startswith('logo_'):
            continue
        breed = name[len('logo_'):]
        if not breed.isdigit():
            continue
        img = data.image
        if breed not in best or img.size[0] > best[breed].size[0]:
            best[breed] = img

    for breed, img in sorted(best.items(), key=lambda kv: int(kv[0])):
        img.save(os.path.join(args.out, f'{breed}.png'))
    print(f'{len(best)} class logos -> {args.out}')


if __name__ == '__main__':
    main()
