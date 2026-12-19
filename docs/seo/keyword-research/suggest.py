"""Harvest Google autocomplete suggestions for Dofus build/stuff/forge queries.

Usage: python suggest.py OUT.json
Seeds come from the class names in public/data/class-names.json plus a fixed
list of generic topics, in fr/es/en/pt. Output: {lang: {seed: [suggestions]}}.
"""
import json, sys, time, urllib.parse, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
CLASSES = json.loads((ROOT / 'public/data/class-names.json').read_text(encoding='utf-8'))

GENERIC = {
    'fr': ['stuff dofus', 'stuff dofus 3', 'stuffeur dofus', 'simulateur stuff dofus', 'dofus planner',
           'dofus build', 'meilleur stuff dofus', 'meilleure panoplie dofus', 'panoplie dofus',
           'stuff dofus niveau', 'stuff pvp dofus', 'stuff pvm dofus', 'dofus forgemagie',
           'simulateur forgemagie dofus', 'forgemagie exo', 'forgemagie over', 'rune dofus',
           'dofus formule dégâts', 'calcul dégâts dofus', 'dofus dracorune', 'dofus trophée',
           'dofus familier', 'dofus monture', 'stuff dofus 200', 'stuff dofus 150', 'stuff dofus 100',
           'stuff dofus 50', 'stuff do crit', 'stuff multi élément dofus', 'stuff tank dofus'],
    'es': ['build dofus', 'dofus builder', 'dofus build planner', 'equipo dofus', 'equipo dofus 3',
           'mejor equipo dofus', 'set dofus', 'panoplia dofus', 'mejores sets dofus', 'forjamagia dofus',
           'simulador forjamagia', 'runas dofus', 'dofus calcular daño', 'dofus dracorunas',
           'equipo dofus nivel', 'build pvp dofus', 'dofus 3 guia', 'stuff dofus'],
    'en': ['dofus build', 'dofus builder', 'dofus planner', 'dofus gear', 'dofus set', 'best set dofus',
           'dofus stuff', 'dofus forgemagic', 'dofus smithmagic', 'dofus runes', 'dofus damage formula',
           'dofus damage calculator', 'dofus dracorune', 'dofus 3 build', 'dofus pvp build',
           'dofus leveling', 'dofus gear progression', 'dofus exo'],
    'pt': ['build dofus', 'dofus builder', 'equipamento dofus', 'set dofus', 'melhor set dofus',
           'forjamagia dofus', 'runas dofus', 'dofus 3 build', 'stuff dofus', 'dofus planner'],
}
CLASS_PATTERNS = {
    'fr': ['stuff {c}', 'build {c} dofus', '{c} dofus 3'],
    'es': ['build {c} dofus', '{c} dofus', 'equipo {c}'],
    'en': ['dofus {c} build', '{c} build dofus 3'],
    'pt': ['build {c} dofus', '{c} dofus'],
}


def suggest(q: str, hl: str) -> list[str]:
    url = 'https://suggestqueries.google.com/complete/search?client=firefox&hl=%s&q=%s' % (hl, urllib.parse.quote(q))
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=15) as r:
                raw = r.read()
            charset = 'utf-8'
            try:
                data = json.loads(raw.decode(charset))
            except UnicodeDecodeError:
                data = json.loads(raw.decode('latin-1'))
            return data[1]
        except Exception:
            time.sleep(2 + attempt * 3)
    return []


def main(out: str) -> None:
    result: dict[str, dict[str, list[str]]] = {}
    for lang in ('fr', 'es', 'en', 'pt'):
        seeds = list(GENERIC[lang])
        names = sorted({n[lang].lower() for n in CLASSES.values()})
        for pat in CLASS_PATTERNS[lang]:
            seeds += [pat.format(c=n) for n in names]
        result[lang] = {}
        for s in seeds:
            result[lang][s] = suggest(s, lang)
            time.sleep(0.35)
        print(lang, len(seeds), 'seeds', file=sys.stderr)
    Path(out).write_text(json.dumps(result, ensure_ascii=False, indent=1), encoding='utf-8')


if __name__ == '__main__':
    main(sys.argv[1])
