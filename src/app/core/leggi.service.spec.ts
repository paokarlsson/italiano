import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LettureData, Lettura, UserText } from '../models/leggi.models';
import { LeggiService } from './leggi.service';
import { DAY, RETRY, WAIT, WINDOW } from './repeat';
import { StorageService } from './storage.service';

const text = (id: string, it: string, level = 2): Lettura => ({
  id,
  title: id,
  sv: id,
  nota: '',
  level,
  sentences: [{ it, sv: '' }],
  question: { sv: '?', options: ['a', 'b'], answer: 0 },
});

const data: LettureData = {
  names: ['maria'],
  lexicon: {
    è: { p: 'D1', sv: 'är' },
    grande: { p: 'D4', sv: 'stor' },
    casa: { p: 'D4', sv: 'hus' },
    la: { p: 'D1', sv: 'artikel' },
  },
  texts: [text('uno', 'Maria è grande.'), text('due', 'La casa è grande.')],
};

describe('LeggiService', () => {
  let leggi: LeggiService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    leggi = TestBed.inject(LeggiService);
    leggi.hydrate(data);
  });

  afterEach(() => vi.restoreAllMocks());

  it('börjar med den första texten och går vidare i ordning', () => {
    expect(leggi.next()?.id).toBe('uno');
    leggi.complete('uno', new Set());
    expect(leggi.next()?.id).toBe('due');
  });

  it('minns om frågan efter texten någon gång blev rätt', () => {
    leggi.complete('uno', new Set(), undefined, false);
    expect(leggi.progress().texts['uno'].right).toBe(false);
    leggi.complete('uno', new Set(), undefined, true);
    expect(leggi.progress().texts['uno']).not.toHaveProperty('right');
    leggi.complete('uno', new Set(), undefined, false);
    expect(leggi.progress().texts['uno']).not.toHaveProperty('right');
  });

  it('samlar kursens texter och orden på varje steg', () => {
    const units = leggi.courseUnits();
    expect(units.texts.map((t) => t.id)).toEqual(['uno', 'due']);
    expect(units.stepWords[1].sort()).toEqual(['grande', 'la', 'casa', 'è'].sort());
    expect(units.stepWords[0]).toEqual([]);
  });

  it('räknar egen läsning på uppslagbara ord, inte på egennamn', () => {
    const summary = leggi.complete('uno', new Set(['grande']));
    expect(summary).toMatchObject({ words: 2, looked: 1, own: 50, lookedKeys: ['grande'] });
    expect(leggi.own()).toBe(50);
    expect(leggi.readCount()).toBe(1);
  });

  it('räknar böjformer av samma ord som ett ord, och säger hur många former det var', () => {
    leggi.hydrate({
      ...data,
      lexicon: {
        ...data.lexicon,
        case: { p: 'D3', sv: 'hus', base: 'casa' },
        grandi: { p: 'D3', sv: 'stora', base: 'grande' },
      },
      texts: [...data.texts, text('tre', 'Casa, case, grande, grandi.')],
    });
    const summary = leggi.complete('tre', new Set(['case']));
    expect(summary).toMatchObject({ words: 2, forms: 4, looked: 1, own: 75 });
    expect(leggi.progress().texts['tre']).toMatchObject({ words: 4, base: 2 });
    expect(leggi.reading()).toEqual({ texts: 1, words: 2, forms: 4 });
  });

  it('samlar orden i allt du har läst i en ordlista, ett ord per grundform', () => {
    leggi.hydrate({
      ...data,
      lexicon: {
        ...data.lexicon,
        case: { p: 'D3', sv: 'hus (flera)', base: 'casa' },
        grandi: { p: 'D3', sv: 'stora', base: 'grande' },
      },
      texts: [...data.texts, text('tre', 'Case grandi.')],
    });
    // En text från Claude utan grundformer lånar dem ur appens ordlista.
    leggi.addUserText({
      ...text('ai-1', 'Le case grandi.', 4),
      source: 'ai',
      createdAt: 1,
      lexicon: { case: { p: 'D3', sv: 'hus' }, grandi: { p: 'D3', sv: 'stora' } },
    });
    leggi.complete('tre', new Set(['case']));
    leggi.complete('due', new Set());
    leggi.complete('ai-1', new Set(['case']));

    const words = leggi.vocabulary();
    expect(words.map((w) => w.base)).toEqual(['casa', 'è', 'grande', 'la']);
    expect(words.find((w) => w.base === 'casa')).toEqual({
      base: 'casa',
      sv: 'hus',
      forms: ['casa', 'case'],
      seen: 3,
      looked: 2,
    });
    expect(leggi.progress().texts['ai-1']).toMatchObject({ words: 2, base: 2 });
  });

  it('räknar om en läsning från före grundformerna ur texten', () => {
    leggi.complete('due', new Set());
    const { base: _, ...old } = leggi.progress().texts['due'];
    leggi.hydrate({
      ...data,
      lexicon: { ...data.lexicon, la: { p: 'D1', sv: 'artikel', base: 'il' } },
    });
    expect(leggi.baseOf('due', old)).toBe(4);
    expect(leggi.baseOf('saknas', { ...old, words: 7 })).toBe(7);
  });

  it('håller ett uppslaget ord öppet tills det läses utan hjälp', () => {
    leggi.complete('uno', new Set(['grande']));
    expect(leggi.openWords()).toEqual(['grande']);

    const summary = leggi.complete('due', new Set(['casa']));
    expect(summary.settledKeys).toEqual(['grande']);
    expect(leggi.openWords()).toEqual(['casa']);
  });

  it('föreslår texten med flest öppna ord när allt är läst', () => {
    leggi.complete('uno', new Set());
    leggi.complete('due', new Set(['casa', 'la']));
    expect(leggi.next()?.id).toBe('due');
  });

  it('repeterar ett uppslaget ord med längre mellanrum tills det sitter', () => {
    const now = vi.spyOn(Date, 'now');
    let t = 1_000_000;
    now.mockReturnValue(t);
    leggi.complete('uno', new Set(['grande']));
    // Nyss uppslaget: dags direkt.
    expect(leggi.dueWords()).toEqual(['grande']);

    leggi.answer('grande', true);
    expect(leggi.dueWords()).toEqual([]);
    expect(leggi.repetition().next).toBe(t + WAIT[1]);
    for (let box = 1; box < WAIT.length; box++) {
      t += WAIT[box];
      now.mockReturnValue(t);
      leggi.answer('grande', true);
    }
    expect(leggi.openWords()).toEqual([]);
  });

  it('tar tillbaka ett ord om en stund efter ett fel svar', () => {
    const now = vi.spyOn(Date, 'now');
    now.mockReturnValue(1_000_000);
    leggi.complete('uno', new Set(['grande']));
    leggi.answer('grande', false);
    expect(leggi.dueWords()).toEqual([]);
    now.mockReturnValue(1_000_000 + RETRY);
    leggi.tick();
    expect(leggi.dueWords()).toEqual(['grande']);
  });

  it('släpper ett ord som troligen är glömt ur listan, och tar in det igen vid nästa uppslag', () => {
    const now = vi.spyOn(Date, 'now');
    now.mockReturnValue(0);
    leggi.complete('due', new Set(['casa', 'grande']));
    now.mockReturnValue(WINDOW[0] + 1);
    leggi.complete('uno', new Set());
    // «grande» lästes utan hjälp och sitter; «casa» har väntat för länge.
    expect(leggi.openWords()).toEqual(['casa']);
    expect(leggi.dueWords()).toEqual([]);
    expect(leggi.repetition().faded).toEqual(['casa']);
    // Det glömda vävs in först i nästa text från Claude.
    expect(leggi.weaveWords()[0]).toBe('casa');

    leggi.complete('due', new Set(['casa']));
    expect(leggi.dueWords()).toEqual(['casa']);
  });

  it('repeterar först det som håller på att glömmas', () => {
    const now = vi.spyOn(Date, 'now');
    now.mockReturnValue(0);
    leggi.complete('due', new Set(['casa', 'la']));
    now.mockReturnValue(DAY);
    leggi.complete('uno', new Set(['grande']));
    // «casa» och «la» har väntat en dag, «grande» slogs nyss upp.
    expect(leggi.dueWords()).toHaveLength(3);
    expect(leggi.dueWords().at(-1)).toBe('grande');
  });

  it('daterar öppna ord från tiden före repetitionen efter texten där de stod', () => {
    const now = vi.spyOn(Date, 'now');
    now.mockReturnValue(5 * DAY);
    leggi.complete('due', new Set(['casa']));
    now.mockReturnValue(10 * DAY);
    leggi.complete('uno', new Set(['grande']));
    // Som det sparades förr: öppna ord utan ruta och tid.
    const old = leggi.progress();
    const words = Object.fromEntries(
      Object.entries(old.words).map(([k, w]) => [
        k,
        { seen: w.seen, looked: w.looked, open: w.open },
      ]),
    );
    leggi.hydrate(data);
    (leggi as unknown as { _progress: { set(p: unknown): void } })._progress.set({ ...old, words });
    expect(leggi.repetition().faded).toEqual(['casa', 'grande']);

    leggi.dateOpenWords();
    expect(leggi.progress().words['casa']).toMatchObject({ box: 0, due: 5 * DAY });
    expect(leggi.progress().words['grande']).toMatchObject({ box: 0, due: 10 * DAY });
    // «casa» slogs upp för länge sedan; «grande» är dags.
    expect(leggi.repetition().faded).toEqual(['casa']);
    expect(leggi.dueWords()).toEqual(['grande']);
  });

  it('ger orden med meningen de stod i, i den ordning de ges', () => {
    const now = vi.spyOn(Date, 'now');
    now.mockReturnValue(1000);
    leggi.complete('due', new Set(['casa', 'grande']));
    now.mockReturnValue(2000);
    leggi.complete('uno', new Set(['grande']));
    const [first, second] = leggi.wordDetails(['grande', 'casa']);
    expect(first).toMatchObject({ key: 'grande', looked: 2, entry: { sv: 'stor' } });
    // Meningen hämtas ur den senast lästa texten.
    expect(first.sentence.map((t) => t.text).join(' ')).toBe('Maria è grande');
    expect(second.key).toBe('casa');
  });

  it('ger ett öppet ord meningens ljuddelar, samma som läsningen spelar', () => {
    leggi.complete('uno', new Set(['grande']));
    const [word] = leggi.wordDetails(['grande']);
    expect(word.sound).toEqual([{ text: 'Maria è grande.', voice: 'f' }]);
  });

  it('ger ett öppet ord frågorna som följde med texten där det stod', () => {
    const own: UserText = {
      ...text('ai-1', 'Il gatto è grande.', 4),
      source: 'ai',
      createdAt: 1,
      lexicon: { gatto: { p: 'D4', sv: 'katt' }, grande: { p: 'D4', sv: 'vuxen' } },
      questions: [
        {
          form: 'gatto',
          q: '**gatto**?',
          options: ['katt', 'hund', 'häst'],
          answer: 0,
          explain: '',
        },
        { form: 'cane', q: '**cane**?', options: ['katt', 'hund', 'häst'], answer: 1, explain: '' },
      ],
    };
    leggi.addUserText(own);
    leggi.complete('ai-1', new Set(['gatto', 'grande']));

    const details = leggi.wordDetails(leggi.openWords());
    expect(details.find((w) => w.key === 'gatto')?.questions).toEqual([own.questions![0]]);
    expect(details.find((w) => w.key === 'grande')?.questions).toBeUndefined();
  });

  it('räknar per pelare hur ofta orden slås upp, och i vilka mazzin', () => {
    leggi.hydrate({
      ...data,
      lexicon: { ...data.lexicon, casa: { p: 'D4', sv: 'hus', deck: 'D4.1' } },
    });
    leggi.addUserText({
      ...text('ai-1', 'Parlano.', 2),
      source: 'ai',
      createdAt: 1,
      lexicon: { parlano: { p: 'D3', sv: 'de pratar', deck: 'D3.7' } },
    });
    leggi.complete('uno', new Set(['grande']));
    leggi.complete('due', new Set(['casa']));
    leggi.complete('ai-1', new Set(['parlano']));

    const { pillars, decks } = leggi.profile();
    const load = Object.fromEntries(pillars.map((l) => [l.p, [l.seen, l.looked]]));
    // è två gånger och la en; grande två gånger och casa en; parlano ur den egna textens ordlista.
    expect(load).toEqual({ D1: [3, 0], D2: [0, 0], D3: [1, 1], D4: [3, 2] });
    expect(decks.map(({ deckId, looked }) => ({ deckId, looked }))).toEqual([
      { deckId: 'D4.1', looked: 1 },
      { deckId: 'D3.7', looked: 1 },
    ]);
    // Uppslagen är nyss gjorda och väger fullt.
    for (const d of decks) expect(d.recent).toBeCloseTo(1, 3);
  });

  it('låter första läsningen flytta nivån — till textens steg, ned eller inte alls', () => {
    expect(leggi.level()).toBe(1);
    // Inga uppslag: nivån följer med till textens steg, men inte förbi det. En enda läsning
    // flyttar den inte uppåt — det gör snittet först.
    expect(leggi.complete('uno', new Set()).levelShift).toBe(0);
    expect(leggi.level()).toBe(2);
    // En omläsning räknas inte.
    expect(leggi.complete('uno', new Set(['grande', 'è'])).levelShift).toBeNull();
    expect(leggi.level()).toBe(2);
    // Hälften uppslaget: snittet (100 och 50) är för tungt, ett steg under textens nivå.
    expect(leggi.complete('due', new Set(['casa', 'la'])).levelShift).toBe(-1);
    expect(leggi.level()).toBe(1);
  });

  describe('trögheten', () => {
    // Tio olika ord: ett uppslag är 90 % på egen hand, tre är 70 %.
    const WORDS = [
      'uno',
      'due',
      'tre',
      'quattro',
      'cinque',
      'sei',
      'sette',
      'otto',
      'nove',
      'dieci',
    ];
    const written = (id: string, level = 3) =>
      leggi.addUserText({
        ...text(id, WORDS.join(' ') + '.', level),
        source: 'ai',
        createdAt: 1,
        lexicon: Object.fromEntries(WORDS.map((w) => [w, { p: 'D1', sv: w }])),
      });
    const read = (id: string, looked: number) => {
      written(id);
      return leggi.complete(id, new Set(WORDS.slice(0, looked))).levelShift;
    };

    beforeEach(() => leggi.setLevel(3));

    it('flyttar inte nivån på en enda text', () => {
      expect(read('a', 0)).toBe(0);
      expect(leggi.level()).toBe(3);
      // En tung text över nivån drar inte heller upp den till sin.
      leggi.addUserText({
        ...text('b', WORDS.join(' ') + '.', 5),
        source: 'ai',
        createdAt: 1,
        lexicon: Object.fromEntries(WORDS.map((w) => [w, { p: 'D1', sv: w }])),
      });
      leggi.setLevel(3);
      expect(leggi.complete('b', new Set(WORDS.slice(0, 5))).levelShift).toBe(0);
      expect(leggi.level()).toBe(3);
    });

    it('låter en tung text bland lagom stå utan att sänka nivån', () => {
      for (const id of ['a', 'b', 'c', 'd']) expect(read(id, 1)).toBe(0);
      // 90, 90, 90, 70: snittet är 85 % — ingen ändring, fast texten själv var för tung.
      expect(read('e', 3)).toBe(0);
      expect(leggi.level()).toBe(3);
      expect(leggi.progress().recent).toEqual([90, 90, 90, 70]);
      // En tung till: 90, 90, 70, 70 — nu sjunker nivån, och snittet börjar om.
      expect(read('f', 3)).toBe(-1);
      expect(leggi.level()).toBe(2);
      expect(leggi.progress().recent).toBeUndefined();
    });

    it('räknar bara de fyra senaste läsningarna', () => {
      for (const id of ['a', 'b', 'c', 'd']) read(id, 1);
      // 90, 90, 90, 100 och 90, 90, 100, 100: kvar.
      expect(read('e', 0)).toBe(0);
      expect(read('f', 0)).toBe(0);
      // 90, 100, 100, 100 är 97,5 %: upp. Med alla sju vore snittet 94 %.
      expect(read('g', 0)).toBe(1);
      expect(leggi.level()).toBe(4);
    });
  });

  it('kliver upp i Trappan när stegets moment är lästa, inte för att en text gick lätt', () => {
    leggi.hydrate({
      ...data,
      texts: [
        text('a1', 'Maria è grande.', 1),
        text('a2', 'La casa è grande.', 1),
        text('b1', 'La casa è grande.', 2),
      ],
    });
    expect(leggi.standing()).toBe(1);
    expect(leggi.moment('a2')).toEqual({ step: 1, n: 2, of: 2 });
    expect(leggi.moment('finns-inte')).toBeNull();
    // Första momentet utan ett enda uppslag: kvar på steg 1.
    leggi.complete('a1', new Set());
    expect(leggi.level()).toBe(1);
    expect(leggi.standing()).toBe(1);
    // Stegets sista moment: ett steg upp.
    leggi.complete('a2', new Set());
    expect(leggi.level()).toBe(2);
    expect(leggi.standing()).toBe(2);
  });

  it('står kvar på steget i Trappan när en tung text sänker nivån', () => {
    leggi.hydrate({
      ...data,
      texts: [
        text('a1', 'Maria è grande.', 1),
        text('b1', 'La casa è grande.', 2),
        text('b2', 'La casa è grande.', 2),
      ],
    });
    leggi.complete('a1', new Set());
    expect(leggi.level()).toBe(2);
    // Hälften uppslaget: nivån nya texter skrivs på sjunker, steget som visas gör det inte.
    leggi.complete('b1', new Set(['casa', 'la']));
    expect(leggi.level()).toBe(1);
    expect(leggi.standing()).toBe(2);
  });

  it('kliver inte upp på ett fel svar, men står på nästa steg i Trappan', () => {
    leggi.hydrate({
      ...data,
      texts: [text('a1', 'Maria è grande.', 1), text('b1', 'La casa è grande.', 2)],
    });
    leggi.complete('a1', new Set(), undefined, false);
    expect(leggi.level()).toBe(1);
    expect(leggi.standing()).toBe(2);
    // Nästa moment går bra: nivån är ikapp.
    leggi.complete('b1', new Set());
    expect(leggi.level()).toBe(2);
  });

  it('låter skrivna texter som går lätt lyfta nivån ett steg över textens', () => {
    for (const id of ['ai-3', 'ai-4'])
      leggi.addUserText({
        ...text(id, 'La casa è grande.', 2),
        source: 'ai',
        createdAt: 1,
        lexicon: data.lexicon,
      });
    leggi.complete('ai-3', new Set());
    expect(leggi.level()).toBe(2);
    leggi.complete('ai-4', new Set());
    expect(leggi.level()).toBe(3);
  });

  describe('startsteget', () => {
    const stairs = {
      ...data,
      texts: [
        text('a1', 'Maria è grande.', 1),
        text('a2', 'La casa è grande.', 1),
        text('b1', 'La casa è grande.', 2),
        text('b2', 'Maria è grande.', 2),
        text('c1', 'La casa è grande.', 3),
      ],
    };

    beforeEach(() => leggi.hydrate(stairs));

    it('börjar på steg 1 för den som inte har placerats', () => {
      expect(leggi.start()).toBe(1);
      expect(leggi.courseNext()?.id).toBe('a1');
      expect(leggi.course().length).toBe(5);
      expect(leggi.isSkipped('a1')).toBe(false);
    });

    it('börjar Trappan på steget korten gav och hoppar över stegen under', () => {
      leggi.setLevel(2);
      expect(leggi.start()).toBe(2);
      expect(leggi.standing()).toBe(2);
      expect(leggi.courseNext()?.id).toBe('b1');
      expect(leggi.next()?.id).toBe('b1');
      // Stegen under räknas inte till läsarens Trappa, men är inte lästa.
      expect(leggi.course().map((t) => t.id)).toEqual(['b1', 'b2', 'c1']);
      expect(leggi.isSkipped('a1')).toBe(true);
      expect(leggi.isSkipped('b1')).toBe(false);
      expect(leggi.isRead('a1')).toBe(false);
    });

    it('är läst när stegen från startsteget är lästa, också med olästa moment under', () => {
      leggi.setLevel(2);
      leggi.complete('b1', new Set());
      leggi.complete('b2', new Set());
      expect(leggi.courseDone()).toBe(false);
      expect(leggi.level()).toBe(3);
      leggi.complete('c1', new Set(['casa']));
      expect(leggi.courseDone()).toBe(true);
      expect(leggi.courseNext()).toBeNull();
      expect(leggi.readCount()).toBe(3);
      // Inget oläst står på tur: då föreslås en läst text, aldrig en överhoppad.
      expect(['b1', 'b2', 'c1']).toContain(leggi.next()?.id);
    });

    it('låter ett överhoppat moment läsas utan att nivån eller platsen flyttas', () => {
      leggi.setLevel(3);
      leggi.complete('a1', new Set());
      expect(leggi.level()).toBe(3);
      expect(leggi.isSkipped('a1')).toBe(false);
      expect(leggi.isSkipped('a2')).toBe(true);
      expect(leggi.courseNext()?.id).toBe('c1');
      expect(leggi.readCount()).toBe(0);
    });

    it('behåller startsteget när en text läses och när Trappan får gå vidare', () => {
      leggi.setLevel(2);
      leggi.complete('b1', new Set(['casa', 'la']));
      expect(leggi.start()).toBe(2);
      leggi.resumeCourse();
      expect(leggi.start()).toBe(2);
      expect(leggi.courseNext()?.id).toBe('b2');
    });

    it('flyttar startsteget när korten görs om', () => {
      leggi.setLevel(3);
      leggi.setLevel(1);
      expect(leggi.start()).toBe(1);
      expect(leggi.courseNext()?.id).toBe('a1');
    });

    const loadWith = async (saved: object): Promise<LeggiService> => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({});
      await TestBed.inject(StorageService).set('it_companion_leggi_v1', JSON.stringify(saved));
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => ({ ok: true, json: async () => stairs })),
      );
      const service = TestBed.inject(LeggiService);
      await service.load();
      return service;
    };
    const read = { at: 1, words: 2, looked: 0, times: 1 };

    it('låter den som läste före startsteget börja där hen har hunnit', async () => {
      // «a2» har kommit till sedan sist: läsaren står redan på steg 2 och får den inte nu.
      const old = await loadWith({ texts: { a1: read, b1: read }, words: {}, level: 2 });
      expect(old.start()).toBe(2);
      expect(old.courseNext()?.id).toBe('b2');
      expect(old.isSkipped('a2')).toBe(true);
      vi.unstubAllGlobals();
    });

    it('ger den som inte har läst något i Trappan nivån från korten som startsteg', async () => {
      const placed = await loadWith({ texts: {}, words: {}, level: 3 });
      expect(placed.start()).toBe(3);
      expect(placed.courseNext()?.id).toBe('c1');
      const fresh = await loadWith({ texts: {}, words: {} });
      expect(fresh.start()).toBe(1);
      vi.unstubAllGlobals();
    });

    it('läser ett sparat startsteg som det står', async () => {
      const saved = await loadWith({ texts: { c1: read }, words: {}, level: 3, start: 1 });
      expect(saved.start()).toBe(1);
      expect(saved.courseNext()?.id).toBe('a1');
      vi.unstubAllGlobals();
    });
  });

  it('behåller placeringen när en lätt text under nivån läses', () => {
    leggi.setLevel(6);
    leggi.complete('uno', new Set());
    expect(leggi.complete('due', new Set()).levelShift).toBe(1);
    expect(leggi.level()).toBe(6);
  });

  it('räknar ett uppslaget ord en gång, hur många gånger det än står', () => {
    // «grande» står två gånger, «è» en gång: ett av två olika ord, inte två av tre förekomster.
    leggi.addUserText({
      ...text('ai-2', 'Grande è grande.', 2),
      source: 'ai',
      createdAt: 1,
      lexicon: { grande: { p: 'D4', sv: 'stor' }, è: { p: 'D1', sv: 'är' } },
    });
    const s = leggi.complete('ai-2', new Set(['grande']));
    expect(s.words).toBe(2);
    expect(s.looked).toBe(1);
    expect(s.own).toBe(50);
  });

  it('flyttar aldrig nivån uppåt när frågan besvaras fel', () => {
    // Inga uppslag men fel svar: nivån står still på textens nivå.
    expect(leggi.complete('uno', new Set(), undefined, false).levelShift).toBe(0);
    expect(leggi.level()).toBe(2);
    // Ett fel svar på en för tung text sänker fortfarande.
    expect(leggi.complete('due', new Set(['casa', 'la']), undefined, false).levelShift).toBe(-1);
    expect(leggi.level()).toBe(1);
  });

  it('läser en egen text med dess egen ordlista, inte den inbyggda', () => {
    const own: UserText = {
      ...text('ai-1', 'Il gatto è grande.', 4),
      source: 'ai',
      createdAt: 1,
      lexicon: { gatto: { p: 'D4', sv: 'katt' }, grande: { p: 'D4', sv: 'vuxen' } },
    };
    leggi.addUserText(own);

    expect(leggi.text('ai-1')?.title).toBe('ai-1');
    expect(leggi.number('ai-1')).toBe(0);
    const keys = leggi.tokens('ai-1')[0].map((t) => [t.key, t.entry?.sv]);
    expect(keys).toEqual([
      [null, undefined],
      ['gatto', 'katt'],
      [null, undefined],
      ['grande', 'vuxen'],
    ]);
    // Egna texter räknas inte in bland de inbyggda.
    expect(leggi.texts().length).toBe(2);
    expect(leggi.next()?.id).toBe('uno');

    leggi.complete('ai-1', new Set());
    leggi.removeUserText('ai-1');
    expect(leggi.text('ai-1')).toBeUndefined();
    expect(leggi.isRead('ai-1')).toBe(false);
  });

  it('håller den senaste berättelsen, från dess del 1, utan inklistrade texter', () => {
    const own = (id: string, part: number | undefined, source: UserText['source'] = 'ai') =>
      leggi.addUserText({ ...text(id, 'Il gatto.', 3), source, createdAt: 1, part, lexicon: {} });
    expect(leggi.story()).toEqual([]);

    // En gammal berättelse, en inklistrad text och en ny berättelse med en delad del.
    own('a1', 1);
    own('a2', 2);
    own('p1', undefined, 'paste');
    own('b1', 1);
    own('b2', 2);
    own('b3', 3, 'shared');
    expect(leggi.story().map((t) => t.id)).toEqual(['b1', 'b2', 'b3']);

    // Finns ingen del 1 kvar räknas berättelsen från den första texten.
    leggi.removeUserText('b1');
    leggi.removeUserText('a1');
    expect(leggi.story().map((t) => t.id)).toEqual(['a2', 'b2', 'b3']);
  });

  it('har bara olästa texter på läsarens nivå i lagret, de egna först, och inklistrade före', () => {
    const own = (id: string, level: number | null, source: UserText['source'] = 'ai') =>
      leggi.addUserText({ ...text(id, 'Il gatto.', 2), level, source, createdAt: 1, lexicon: {} });
    const at = leggi.level();
    own('s1', at, 'shared');
    own('a1', at);
    own('far', at + 1);
    own('p1', null, 'paste');
    own('s2', at, 'shared');
    own('a2', at);
    expect(leggi.stock().map((t) => t.id)).toEqual(['a1', 'a2', 's1', 's2']);
    expect(leggi.yours().map((t) => t.id)).toEqual(['p1', 'a1', 'a2', 's1', 's2']);
  });

  it('glömmer allt vid nollställning', () => {
    leggi.complete('uno', new Set(['grande']));
    leggi.reset();
    expect(leggi.own()).toBeNull();
    expect(leggi.openWords()).toEqual([]);
    expect(leggi.next()?.id).toBe('uno');
  });
});
