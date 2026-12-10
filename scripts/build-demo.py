import json, sys, glob, os
import sys
SNAP = sys.argv[1] if len(sys.argv) > 1 else '/tmp/snaps'
# (datei, titel, text, ms)
SEL = json.load(open(__file__.replace('build-demo.py', 'demo-select.json')))
out = []
for f, title, text, ms, *opt in SEL:
    d = json.load(open(f'{SNAP}/{f}.json'))
    r = d['room']; s = r['state']
    over = opt[0] if opt else {}
    if over.get('lobby'):
        s = {'phase': 'lobby'}; r['meta']['status'] = 'lobby'
    rnd = s.get('round')
    if over.get('wheel'):
        tids = list(r['teams'])
        old = r.get('wheel', {}).get(f'r{rnd}', {})
        s = {**s, 'phase': 'wheel', 'endsAt': None, 'pub': None}
        neu = {}
        for k, t in enumerate(tids):
            if over['wheel'] == 'wait':
                neu[t] = {'stake': [100, 50][k]} if k < 2 else {}
            else:
                o = dict(old[t]['result']); o['stake'] = 100; o['at'] = d['at'] + 400 + k * 700
                if o['field'] == 1: o['delta'] = 400; o['text'] = 'Jackpot! +400'
                if o['field'] == 2: o['delta'] = -100; o['text'] = 'Pleite: Einsatz weg, −100'
                if o['field'] == 0: o['delta'] = 100; o['text'] = 'Einsatz verdoppelt: +100'
                neu[t] = {'stake': 100, 'spin': [7, -5, 9][k % 3], 'result': o}
        r.setdefault('wheel', {})[f'r{rnd}'] = neu
    data = {
        'code': r['meta'].get('code', '4827') if isinstance(r.get('meta'), dict) else '4827',
        'meta': r['meta'], 'settings': r.get('settings'), 'state': s,
        'players': r.get('players', {}), 'teams': r.get('teams', {}),
        'progress': r.get('progress', {}) if s.get('phase') in ('play', 'finalBet') else {},
        'results': r.get('results', {}).get(f'r{rnd}'),
        'wheel': r.get('wheel', {}).get(f'r{rnd}'),
        'drinks': r.get('drinks'),
    }
    data['code'] = 'DEMO'
    out.append({'title': title, 'text': text, 'ms': ms, 'at': d['at'] - over.get('back', 0), 'data': data})
json.dump(out, open('/home/user/la-schickeria-games/src/demo/demo.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(out), os.path.getsize('/home/user/la-schickeria-games/src/demo/demo.json'))
