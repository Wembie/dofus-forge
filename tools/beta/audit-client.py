"""Read the installed beta's Unity data without launching or changing the game."""
import argparse
import hashlib
import json
import os
import warnings
from datetime import datetime, timezone
from pathlib import Path

import UnityPy

UnityPy.config.FALLBACK_UNITY_VERSION = '6000.3.16f1'
warnings.filterwarnings('ignore')
RUNE_ACTIONS = {31564: (4081, 4, 100), 31565: (4081, 2, 100), 31566: (4081, 3, 100), 31569: (4081, 1, 100), 31571: (4082, 0, 100), 31573: (4083, 0, 70)}


def read_root(path):
    env = UnityPy.load(str(path))
    for obj in env.objects:
        if obj.type.name != 'MonoBehaviour':
            continue
        tree = obj.read_typetree()
        if 'objectsById' not in tree or 'references' not in tree:
            continue
        refs = {entry['rid']: entry['data'] for entry in tree['references']['RefIds']}
        rows = {refs[value['rid']]['id']: refs[value['rid']] for value in tree['objectsById']['m_values']}
        return rows, refs
    raise ValueError(f'No readable data root in {path.name}')


def audit(client, out):
    assets = client / 'Dofus_Data' / 'StreamingAssets'
    version = dict(line.split('=', 1) for line in (assets / 'version').read_text().splitlines() if '=' in line)
    data = assets / 'Content' / 'Data'
    names = ['items', 'itemsets', 'effects', 'spells', 'spelllevels']
    roots = {}
    fingerprints = {}
    for name in names:
        path = data / f'data_assets_{name}dataroot.asset.bundle'
        roots[name] = read_root(path)
        fingerprints[name] = hashlib.sha256(path.read_bytes()).hexdigest()
    items, item_refs = roots['items']
    sets, set_refs = roots['itemsets']
    def effects(rows, refs):
        return [{key: refs[row['rid']].get(key) for key in ['actionId', 'diceNum', 'diceSide', 'value']} for row in rows]
    runes = []
    for item_id, (action, element, amount) in RUNE_ACTIONS.items():
        rows = effects(items[item_id]['possibleEffects'], item_refs)
        verified = any(e['actionId'] == action and e['diceSide'] == element and e['value'] == amount for e in rows) and any(e['actionId'] == 4180 for e in rows)
        runes.append({'id': item_id, 'effects': rows, 'expectedActionMatches': verified})
    snapshot = out.parent / 'version.json'
    api_version = json.loads(snapshot.read_text())['gameVersion'] if snapshot.exists() else None
    report = {
        'schema': 1, 'generatedAt': datetime.now(timezone.utc).isoformat(),
        'clientVersion': version['Version'], 'clientBuildDate': version.get('BuildDate'),
        'apiSnapshotVersion': api_version, 'sameVersion': version['Version'] == api_version,
        'bundleSha256': fingerprints, 'dracorunes': runes,
        'primordialSets': [{'id': item_id, 'items': sets[item_id]['items'], 'tiers': [effects(tier['values'], set_refs) for tier in sets[item_id]['effects']]} for item_id in range(1119, 1125)],
        'sourceDofus': {'id': 34577, 'effects': effects(items[34577]['possibleEffects'], item_refs)},
        'spellDefinitionCount': len(roots['spells'][0]),
        'runtimeBehaviorVerified': False,
    }
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    if not all(rune['expectedActionMatches'] for rune in runes):
        raise ValueError('Client Dracorune definitions changed: review the report before validating the rules')
    print(f"Client {version['Version']}; API snapshot {api_version}; six Dracorune definitions match. Report: {out}")
    if not report['sameVersion']:
        print('Different versions: this report does not validate the newer API snapshot or server-side execution.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--client', type=Path, default=Path(os.environ.get('LOCALAPPDATA', '')) / 'Ankama' / 'Dofus-beta')
    parser.add_argument('--out', type=Path, default=Path(__file__).parent / 'data' / 'client-audit.json')
    args = parser.parse_args()
    audit(args.client, args.out)
