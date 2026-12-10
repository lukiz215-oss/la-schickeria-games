import json, sys, glob, os
SNAP = '/tmp/snaps'
# (datei, titel, text, ms)
SEL = json.load(open('/tmp/pwtest/demo-select.json'))
out = []
for f, title, text, ms, *opt in SEL:
    d = json.load(open(f'{SNAP}/{f}.json'))
    r = d['room']; s = r['state']
    over = opt[0] if opt else {}
    if over.get('lobby'):
        s = {'phase': 'lobby'}; r['meta']['status'] = 'lobby'
    rnd = s.get('round')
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
