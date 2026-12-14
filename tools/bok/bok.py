"""Byggstenar för att skriva en bok till appen som ett Python-skript.

En bok skrivs som ett skript som importerar härifrån och skriver JSON-filen i
public/data/storie/. Därefter är JSON-filen källan: skriptet behöver inte sparas.
Se README.md i samma mapp.

    import sys; sys.path.insert(0, 'tools/bok')
    from bok import Book, S, e, are, IO

    b = Book('min-bok', names=['anna'])
    b.chapter(1, 'Buonasera città', 'God kväll, staden',
        pages=[b.page(1, 1, 'Titel', 'Svensk titel', 1, 'm', 'Scen på svenska.', 'Nota.',
                      [S('Io sono qui.', 'Jag är här.')] * 6,
                      'Fråga?', ['a', 'b', 'c'], 0)],
        refrain=[('Oh-oh, io sono qui', 'Oh-oh, jag är här')],
        spotify='https://open.spotify.com/track/…', lat='buonasera-citta')
    b.lexicon.update({'qui': e('D1', 'här', 'D1.9')})
    b.write(title='…', sv='…', cover='…')
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
STORIE = ROOT / 'public' / 'data' / 'storie'
CANTABILE = 'https://paokarlsson.github.io/cantabile/?lat='
SONG_NOTA = 'Refrängen ur Lontanos låt — autentisk text, inte förenklad för nivån.'


def S(it, sv, *speakers):
    """En mening. `speakers` är rösterna ('f'/'m') för replikerna inom «…», i ordning."""
    s = {'it': it, 'sv': sv}
    if speakers:
        s['speakers'] = list(speakers)
    return s


# ---------------------------------------------------------------- ordlistan

def e(p, sv, deck=None, note=None, base=None):
    """En post: pelare (D1–D4), betydelse, mazzo (t.ex. 'D3.7'), not och grundform.

    Grundformen ('bello' för 'bella', 'mangiare' för 'ho mangiato') gör att böjformer av
    samma ord räknas som ett ord. Den skrivs inte ut när den är formen själv.
    """
    d = {'p': p, 'sv': sv}
    if base:
        d['base'] = base
    if note:
        d['note'] = note
    if deck:
        d['deck'] = deck
    return d


IO, TU, LUI, LUI_E = ('o', 'jag'), ('i', 'du'), ('a', 'han/hon'), ('e', 'han/hon')
NOI, VOI = ('iamo', 'vi'), ('ate', 'ni')
LORO_A, LORO_O = ('ano', 'de'), ('ono', 'de')


def are(form, sv, inf, who):
    """Ett -are-verb i presens: are('parlo', 'pratar', 'parlare', IO)."""
    stem, end = form[:-len(who[0])], who[0]
    return e('D3', sv, 'D3.7', f'{stem}·{end} — -{end} = {who[1]} ({inf})', inf)


def ere(form, sv, inf, who):
    """Ett -ere- eller -ire-verb i presens: ere('prendo', 'tar', 'prendere', IO)."""
    stem, end = form[:-len(who[0])], who[0]
    return e('D3', sv, 'D3.8', f'{stem}·{end} — -{end} = {who[1]} ({inf})', inf)


def irr(sv, inf, note=None):
    """Ett oregelbundet verb: irr('kommer', 'venire', 'vengo, vieni, viene')."""
    return e('D3', sv, 'D3.10', f'{inf} — {note}' if note else inf, inf)


def pp(sv, note, deck='D3.11', base=None):
    """Passato prossimo som en enhet: 'ho visto': pp('har sett', 'avere + visto (vedere)').
    Grundformen tas ur parentesen i noten om den inte ges."""
    m = re.search(r'\((\w+)\)\s*$', note)
    return e('D3', sv, deck, note, base or (m.group(1) if m else None))


# ---------------------------------------------------------------- boken

class Book:
    """En bok som byggs kapitel för kapitel. Sid-id: <id>-KK-S, låtsidor <id>-KK-canzone."""

    def __init__(self, book_id, names=(), lexicon=None):
        self.id = book_id
        self.names = list(names)
        self.lexicon = dict(lexicon or {})
        self.chapters = []

    def page(self, ch, part, title, sv, level, narrator, scene, nota, sentences,
             question, options, answer, locked=None, lexicon=None):
        p = {'id': f'{self.id}-{ch:02d}-{part}', 'chapter': ch, 'part': part, 'title': title,
             'sv': sv, 'nota': nota, 'level': level, 'narrator': narrator, 'scene': scene}
        if locked:
            p['locked'] = locked
        p['sentences'] = sentences
        p['question'] = {'sv': question, 'options': options, 'answer': answer}
        if lexicon:
            p['lexicon'] = lexicon
        return p

    def song(self, ch, part, title, sv, lines, spotify=None, lat=None, sid=None, nota=SONG_NOTA):
        """En låtsida. `lat` är låtens id i Cantabile (= mappnamnet i karaoke-rigg)."""
        s = {'id': sid or f'{self.id}-{ch:02d}-canzone', 'chapter': ch, 'part': part,
             'title': title, 'sv': sv, 'nota': nota}
        if spotify:
            s['spotify'] = spotify
        if lat:
            s['cantabile'] = CANTABILE + lat
        s['lines'] = [{'it': a, 'sv': b} for a, b in lines]
        return s

    def chapter(self, n, title, sv, pages, refrain=None, spotify=None, lat=None, songs=None):
        """Ett kapitel. Med `refrain` blir låtens refräng en låtsida efter sidorna."""
        songs = list(songs or [])
        if refrain:
            songs.insert(0, self.song(n, len(pages) + 1, title, sv, refrain, spotify, lat))
        self.chapters.append({'n': n, 'title': title, 'sv': sv, 'pages': pages, 'songs': songs})

    def write(self, title, sv, cover='', **extra):
        """Skriver public/data/storie/<id>.json. Kör sedan prettier och npm test."""
        book = {'id': self.id, 'title': title, 'sv': sv, **extra, 'cover': cover,
                'names': self.names,
                'lexicon': {k: {f: x for f, x in v.items() if not (f == 'base' and x == k)}
                            for k, v in self.lexicon.items()}, 'chapters': self.chapters}
        out = STORIE / f'{self.id}.json'
        out.write_text(json.dumps(book, ensure_ascii=False, indent=2) + '\n')
        return out


def load(book_id):
    """En bok som redan finns, för att lägga till kapitel eller ord i den."""
    return json.loads((STORIE / f'{book_id}.json').read_text())
