import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LettureData, StoryData, StoryPage } from '../models/leggi.models';
import { AiService } from './ai.service';
import { DataService } from './data.service';
import { LeggiService } from './leggi.service';
import { StoryStore } from './story-store';
import { SupplyService } from './supply.service';

const sentences = (n: number, it = 'Alba è qui.') =>
  Array.from({ length: n }, () => ({ it, sv: 'Alba är här.' }));
const question = { sv: '?', options: ['a', 'b', 'c'], answer: 0 };

const page = (chapter: number, part: number, extra: Partial<StoryPage> = {}): StoryPage => ({
  id: `alba-luca-${String(chapter).padStart(2, '0')}-${part}`,
  chapter,
  part,
  title: `p${chapter}.${part}`,
  sv: 'sida',
  nota: 'nota',
  level: 1,
  narrator: 'f',
  scene: 'Alba är här.',
  sentences: sentences(6),
  question,
  ...extra,
});

const story: StoryData = {
  id: 'alba-luca',
  title: 'Alba & Luca',
  sv: 'En kärlekshistoria.',
  names: ['alba'],
  lexicon: { qui: { p: 'D1', sv: 'här' } },
  chapters: [
    { n: 0, title: 'Prologo', sv: 'Prolog', pages: [page(0, 1)], songs: [] },
    {
      n: 1,
      title: 'Prima di te',
      sv: 'Före dig',
      pages: [page(1, 1, { level: 3 }), page(1, 2, { level: 3, locked: ['Sto bene'] })],
      songs: [
        {
          id: 'alba-luca-01-canzone',
          chapter: 1,
          part: 3,
          title: 'Prima di te',
          sv: 'Före dig',
          nota: '',
          lines: [{ it: 'Prima di te', sv: 'Före dig' }],
        },
      ],
    },
    { n: 2, title: 'Qualcosa', sv: 'Något', pages: [page(2, 1, { level: 4 })], songs: [] },
  ],
};

const base: LettureData = {
  names: [],
  lexicon: { è: { p: 'D1', sv: 'är' }, ciao: { p: 'D4', sv: 'hej' } },
  texts: [
    {
      id: 'uno',
      title: 'uno',
      sv: '',
      nota: '',
      level: 1,
      sentences: [{ it: 'Ciao.', sv: '' }],
      question,
    },
  ],
};

describe('följetongen i läsningen', () => {
  let leggi: LeggiService;
  let store: StoryStore;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    leggi = TestBed.inject(LeggiService);
    store = TestBed.inject(StoryStore);
    leggi.hydrate(base);
    store.hydrate([story]);
  });

  it('står utanför grundkursen: föreslås, och följs när den är påbörjad', () => {
    expect(leggi.step()).toMatchObject({ kind: 'text', text: { id: 'uno' } });
    expect(leggi.suggestedBook()).toBeNull();
    leggi.complete('uno', new Set());
    // Grundkursen är läst: boken föreslås, men nästa lösa text går inte in i den.
    expect(leggi.suggestedBook()?.id).toBe('alba-luca');
    expect(leggi.next()?.id).not.toBe('alba-luca-00-1');
    expect(leggi.storyNext()).toBeNull();

    leggi.complete('alba-luca-00-1', new Set());
    expect(leggi.openBook()?.id).toBe('alba-luca');
    expect(leggi.suggestedBook()).toBeNull();
    expect(leggi.step()).toMatchObject({ kind: 'text', text: { id: 'alba-luca-01-1' } });
    leggi.complete('alba-luca-01-1', new Set());
    leggi.complete('alba-luca-01-2', new Set());
    expect(leggi.step()).toMatchObject({ kind: 'song', song: { id: 'alba-luca-01-canzone' } });

    leggi.markHeard('alba-luca-01-canzone');
    expect(leggi.storyRead()).toBe(4);
    expect(leggi.step()).toMatchObject({ kind: 'text', text: { id: 'alba-luca-02-1' } });
    leggi.complete('alba-luca-02-1', new Set());
    expect(leggi.openBook()).toBeNull();
  });

  it('föreslår en bok för grundkursens första nivåer först, när texterna på dess nivå är lästa', () => {
    const short = (id: string, level: number): StoryPage => ({
      ...page(1, 1, { level }),
      id,
    });
    const course: StoryData = {
      ...story,
      id: 'kort',
      title: 'Kort',
      course: true,
      chapters: [
        {
          n: 1,
          title: 'Uno',
          sv: '',
          pages: [short('kort-1', 1), short('kort-2', 2)],
          songs: [],
        },
      ],
    };
    const text = (id: string, level: number) => ({ ...base.texts[0], id, title: id, level });
    leggi.hydrate({
      ...base,
      texts: [text('uno', 1), text('due', 1), text('tre', 2)],
    });
    store.hydrate([story, course]);
    leggi.complete('uno', new Set());
    expect(leggi.suggestedBook()).toBeNull();
    leggi.complete('due', new Set());
    expect(leggi.suggestedBook()?.id).toBe('kort');
    // Grundkursen går vidare som vanligt.
    expect(leggi.next()?.id).toBe('tre');
    expect(store.after('kort-1')?.id).toBe('kort-2');
    expect(store.after('kort-2')).toBeNull();
  });

  it('håller sig till den lösa texten när den lästes efter boken', () => {
    leggi.hydrate({
      ...base,
      texts: [base.texts[0], { ...base.texts[0], id: 'due', title: 'due' }],
    });
    const now = Date.now();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
    leggi.complete('alba-luca-00-1', new Set());
    expect(leggi.step()).toMatchObject({ kind: 'text', text: { id: 'alba-luca-01-1' } });
    clock.mockReturnValue(now + 1000);
    leggi.complete('uno', new Set());
    clock.mockRestore();
    expect(leggi.step()).toMatchObject({ kind: 'text', text: { id: 'due' } });
    expect(leggi.storyNext()?.id).toBe('alba-luca-01-1');
  });

  it('läser en sida med appens ordlista och berättelsens ovanpå', () => {
    const keys = leggi.tokens('alba-luca-00-1')[0].map((t) => t.key);
    expect(keys).toEqual([null, 'è', 'qui']);
  });

  it('glömmer det som lästes, hördes och tyckts om i en äldre utgåva av boken', () => {
    // Första utgåvan: en sida, en låt, en sida som inte finns i nästa — och ett omdöme.
    leggi.complete('uno', new Set());
    leggi.complete('alba-luca-00-1', new Set());
    leggi.markHeard('alba-luca-01-canzone');
    leggi.complete('alba-luca-02-1', new Set());
    store.setReview('alba-luca', 4, 'Fin.');

    // Boken skrivs om: utgåva 2.
    store.hydrate([{ ...story, edition: 2 }]);
    leggi.forgetOldEditions();
    expect(store.forgetOldEditions()).toBe(true);
    expect(Object.keys(leggi.progress().texts)).toEqual(['uno']);
    expect(store.review('alba-luca')).toBeNull();

    // Det som läses i den nya utgåvan ligger kvar nästa gång.
    leggi.complete('alba-luca-00-1', new Set());
    leggi.markHeard('alba-luca-01-canzone');
    store.setReview('alba-luca', 5, 'Ännu finare.');
    leggi.forgetOldEditions();
    expect(store.forgetOldEditions()).toBe(false);
    expect(Object.keys(leggi.progress().texts).sort()).toEqual([
      'alba-luca-00-1',
      'alba-luca-01-canzone',
      'uno',
    ]);
    expect(store.review('alba-luca')?.stars).toBe(5);
  });
});

describe('påfyllningen och följetongen', () => {
  let leggi: LeggiService;
  let store: StoryStore;
  let ai: FakeAi;
  let supply: SupplyService;

  class FakeAi {
    readonly hasKey = signal(true);
    readonly auto = signal(true);
    readonly status = signal('');
    readonly busy = signal(false);
    writes = 0;
    async write(): Promise<unknown> {
      this.writes++;
      return {};
    }
    async extend(): Promise<unknown> {
      return { added: 0, cost: 0 };
    }
  }

  const settle = async () => {
    for (let i = 0; i < 40; i++) {
      TestBed.tick();
      await Promise.resolve();
    }
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: AiService, useFactory: () => new FakeAi() }],
    });
    leggi = TestBed.inject(LeggiService);
    store = TestBed.inject(StoryStore);
    leggi.hydrate(base);
    store.hydrate([story]);
    TestBed.inject(DataService).hydrate([]);
    ai = TestBed.inject(AiService) as unknown as FakeAi;
    supply = TestBed.inject(SupplyService);
  });

  it('lämnar böckerna som de står: en påbörjad bok ger inga beställningar', async () => {
    leggi.complete('alba-luca-00-1', new Set());
    supply.start();
    await settle();
    expect(ai.writes).toBe(0);
    expect(leggi.text('alba-luca-01-1')).toBe(store.page('alba-luca-01-1'));
  });

  it('fyller på med fria texter när grundkursen är läst, bok eller inte', async () => {
    supply.start();
    await settle();
    expect(ai.writes).toBe(0);
    leggi.complete('uno', new Set());
    await settle();
    expect(ai.writes).toBeGreaterThan(0);
  });
});
