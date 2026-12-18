"""Bucket harvested suggestions by search intent. Usage: python classify.py suggest.json"""
import json, re, sys, collections
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
names = json.loads((ROOT / 'public/data/class-names.json').read_text(encoding='utf-8'))
ALIASES = {'eni', 'enu', 'eca', 'elio', 'sacri', 'osa', 'panda', 'sasa', 'zurcarak', 'sacrogrito', 'aram'}
CLASS_WORDS = {n.lower() for v in names.values() for n in v.values()} | {'cra', 'feca', 'xelor'} | ALIASES
CLASS_RE = re.compile(r'\b(' + '|'.join(sorted(map(re.escape, CLASS_WORDS), key=len, reverse=True)) + r')\b')
ELEM = r'(feu|eau|terre|air|neutre|fire|water|earth|strength|int|chance|agi|agilit[eé]|force|intel\w*|fuego|agua|tierra|aire|multi|do crit|sagesse|wisdom|tank|soin|heal|invo\w*)'
OTHER_GAME = re.compile(r'\b(touch|retro|r[eé]tro|1\.29|temporis|wakfu|unity|reddit|skin|colores|templo|scott|canyon|scramble|generators|runescape|bot)\b')
RULES = [
    ('tool',       re.compile(r'(builder|planner|stuffeur|stuffer|simulat|creator|maker|generator|calculat|calcul|calc\b|set dofus ia|builder ai)')),
    ('forgemagie', re.compile(r'(forgemag|forjamag|forjamago|smithmag|rune|runa|exo\b|exotique|over max|reliquat|transcend|poids|peso|coeficiente|dracorune|dragoune)')),
    ('damage',     re.compile(r'(d[eé]g[aâ]ts|damage|dommage|da[nñ]o)')),
    ('class_element', None),
    ('class_level',   None),
    ('class_build',   None),
    ('class_info',    None),
    ('level_or_element_gear', re.compile(r'(stuff|set|panoplie|gear|equip)\w*.*\b(\d{2,3}|lvl|niveau|level|' + ELEM[1:-1] + r')\b')),
    ('sets_gear',  re.compile(r'(stuff|panoplie|panoplia|set|gear|equip|leveling|progression)')),
]

def bucket(q: str) -> str:
    if OTHER_GAME.search(q):
        return 'other_version_or_offtopic'
    for name, rx in RULES:
        if rx is None:
            if not CLASS_RE.search(q):
                continue
            if name == 'class_element' and re.search(r'\b' + ELEM + r'\b', q): return name
            if name == 'class_level' and re.search(r'\b(\d{2,3}|lvl|niveau|level|songe|pvm|pvp)\b', q) and not re.search(r'\b3\.\d\b|\b3\b', q.split('dofus')[-1] if False else ''): return name
            if name == 'class_build' and re.search(r'(build|stuff|equip|set)', q): return name
            if name == 'class_info': return name
            continue
        if rx.search(q):
            return name
    return 'other'

data = json.loads(Path(sys.argv[1]).read_text(encoding='utf-8'))
out = {}
for lang, seeds in data.items():
    uniq = list(dict.fromkeys(q.lower() for v in seeds.values() for q in v))
    b = collections.defaultdict(list)
    for q in uniq:
        b[bucket(q)].append(q)
    out[lang] = {k: sorted(v) for k, v in sorted(b.items(), key=lambda kv: -len(kv[1]))}
    print('##', lang, len(uniq), {k: len(v) for k, v in out[lang].items()})
Path('buckets-2026-12-18.json').write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding='utf-8')

combo = collections.Counter()
for lang in out:
    for q in out[lang].get('class_element', []):
        c = CLASS_RE.search(q).group(1); e = re.search(r'\b' + ELEM + r'\b', q).group(1)
        combo[(c, e)] += 1
print('top class+element:', combo.most_common(40))
