"""Snabbkontroll av en bok medan den skrivs: en Python-kopia av tokenize.ts och av
ordkontrollen i story.spec.ts.

    python3 tools/bok/lexcheck.py public/data/storie/<bok>.json

Skriver sidor med fel antal meningar, meningar över nivåns ordtak, ord som saknar
uppslag (med första sidan där de står) och poster som ingen sida använder. Tempus,
låsta repliker och frågornas form kontrolleras bara av `npm test` — den är facit.
"""
import json, re, sys
from pathlib import Path

ROOT = str(Path(__file__).resolve().parents[2] / 'public' / 'data') + '/'
LEAD = re.compile(r'^[«"“(—–-]+')
TRAIL = re.compile(r'[.,!?;:»"”)…—–-]+$')
MAXW = {1: 8, 2: 9, 3: 11, 4: 12, 5: 12, 6: 14, 7: 18}


def words(s):
    out = []
    for chunk in s.replace('’', "'").split():
        m = LEAD.match(chunk); pre = m.group(0) if m else ''
        rest = chunk[len(pre):]
        m = TRAIL.search(rest); post = m.group(0) if m else ''
        core = rest[:len(rest) - len(post)]
        if not core:
            if out: out[-1]['post'] += ' ' + chunk
            continue
        parts = re.split(r"(?<=')", core)
        parts = [p for p in parts if p != ''] or ['']
        for i, t in enumerate(parts):
            last = i == len(parts) - 1
            out.append(dict(pre=pre if i == 0 else '', text=t, post=post if last else '', space=last))
    return out


def join(ws):
    return ''.join(w['text'] + (' ' if w['space'] and i < len(ws) - 1 else '') for i, w in enumerate(ws))


def tokenize(s, lex):
    ws = words(s); toks = []; i = 0
    while i < len(ws):
        taken, key = 1, None
        for n in range(min(3, len(ws) - i), 0, -1):
            unit = ws[i:i + n]
            if not all((j == n - 1 or not w['post']) and (j == 0 or not w['pre']) for j, w in enumerate(unit)):
                continue
            c = join(unit).lower()
            if c in lex:
                key, taken = c, n; break
        toks.append((join(ws[i:i + taken]), key)); i += taken
    return toks


def wc(s):
    return len([w for w in s.replace('’', "'").split() if re.search(r'[^\W\d_]', w)])


def main():
    book = json.load(open(sys.argv[1]))
    base = json.load(open(ROOT + 'letture.json'))
    names = set(base['names']) | set(book['names'])
    used = set(); unknown = {}
    for ch in book['chapters']:
        for p in ch['pages']:
            lex = {**base['lexicon'], **book['lexicon'], **p.get('lexicon', {})}
            n = len(p['sentences'])
            if not 6 <= n <= 8: print(f"{p['id']}: {n} meningar")
            for s in p['sentences']:
                if wc(s['it']) > MAXW[p['level']]:
                    print(f"{p['id']}: {wc(s['it'])} ord: {s['it']}")
                for text, key in tokenize(s['it'], lex):
                    if key: used.add(key)
                    elif text.lower() not in names:
                        unknown.setdefault(text.lower(), p['id'])
    print('OKÄNDA', len(unknown))
    for w, pid in unknown.items(): print(f'  {w}  ({pid})')
    pagelex = [k for ch in book['chapters'] for p in ch['pages'] for k in p.get('lexicon', {})]
    unused = [k for k in list(book['lexicon']) + pagelex if k not in used]
    print('OANVÄNDA', unused)


main()
