import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { LettureData, Lettura, StoryData } from '../models/leggi.models';
import { fit, spanLabel } from './levels';
import { LeggiService } from './leggi.service';
import { levelSpan, songCount } from './story';
import { StoryStore } from './story-store';

const IT = 'La casa è grande.';
/** Alla ord uppslagna: 0 % på egen hand. */
const ALL = new Set(['la', 'casa', 'è', 'grande']);
const NONE = new Set<string>();

const text = (id: string, level: number): Lettura => ({
  id,
  title: id,
  sv: id,
  nota: '',
  level,
  sentences: [{ it: IT, sv: '' }],
  question: { sv: '?', options: ['a', 'b'], answer: 0 },
});

const data: LettureData = {
  names: [],
  lexicon: {
    la: { p: 'D1', sv: 'artikel' },
    casa: { p: 'D4', sv: 'hus' },
    è: { p: 'D1', sv: 'är' },
    grande: { p: 'D4', sv: 'stor' },
  },
  texts: [text('uno', 2), text('due', 3), text('tre', 4), text('quattro', 4)],
};

const book = (id: string, levels: number[], songs = 0): StoryData => ({
  id,
  title: id,
  sv: '',
  names: [],
  lexicon: {},
  chapters: [
    {
      n: 1,
      title: 'Uno',
      sv: '',
      pages: levels.map((level, i) => ({
        ...text(`${id}-${i + 1}`, level),
        chapter: 1,
        part: i + 1,
        level,
        narrator: 'f' as const,
        scene: '',
      })),
      songs: Array.from({ length: songs }, (_, i) => ({
        id: `${id}-canzone-${i}`,
        chapter: 1,
        part: levels.length + i + 1,
        title: 'Canzone',
        sv: '',
        nota: '',
        lines: [],
      })),
    },
  ],
});

describe('grundkursen vilar', () => {
  let leggi: LeggiService;
  let store: StoryStore;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    leggi = TestBed.inject(LeggiService);
    store = TestBed.inject(StoryStore);
    leggi.hydrate(data);
    store.hydrate([]);
  });

  const stock = (id: string, level: number) =>
    leggi.addUserText({ ...text(id, level), source: 'ai', createdAt: 1, lexicon: data.lexicon });

  it('vilar efter två tunga texter i rad, och tar vid när nivån hunnit ikapp', () => {
    expect(leggi.complete('uno', ALL).pausedCourse).toBe(false);
    expect(leggi.coursePaused()).toBe(false);
    expect(leggi.next()?.id).toBe('due');

    // Andra tunga texten: nivån är 2, nästa kurstext ligger på 4.
    expect(leggi.complete('due', ALL).pausedCourse).toBe(true);
    expect(leggi.level()).toBe(2);
    expect(leggi.coursePaused()).toBe(true);
    expect(leggi.courseNext()?.id).toBe('tre');
    // Ingenting på nivån står på tur förrän lagret har något.
    expect(leggi.next()).toBeNull();
    expect(leggi.step()).toBeNull();

    stock('egen-1', 2);
    expect(leggi.next()?.id).toBe('egen-1');
    // En lätt text för sig lyfter inte nivån: snittet behöver två.
    leggi.complete('egen-1', NONE);
    expect(leggi.level()).toBe(2);
    expect(leggi.coursePaused()).toBe(true);

    stock('egen-2', 3);
    leggi.complete('egen-2', NONE);
    expect(leggi.level()).toBe(4);
    expect(leggi.coursePaused()).toBe(false);
    expect(leggi.next()?.id).toBe('tre');
    // Vilan är över: en ny tung text startar en ny räkning, utan att kursen vilar.
    expect(leggi.progress().paused).toBeUndefined();
    leggi.complete('tre', ALL);
    expect(leggi.coursePaused()).toBe(false);
  });

  it('räknar bara tunga texter i rad — en som gick bra bryter raden', () => {
    leggi.complete('uno', ALL);
    stock('egen', 1);
    leggi.complete('egen', NONE);
    leggi.complete('due', ALL);
    expect(leggi.coursePaused()).toBe(false);
    expect(leggi.next()?.id).toBe('tre');
  });

  it('går vidare i grundkursen när läsaren väljer det', () => {
    leggi.complete('uno', ALL);
    leggi.complete('due', ALL);
    expect(leggi.coursePaused()).toBe(true);
    leggi.resumeCourse();
    expect(leggi.coursePaused()).toBe(false);
    expect(leggi.next()?.id).toBe('tre');
    // En ny tung text räcker inte för att kursen ska vila igen.
    leggi.complete('tre', ALL);
    expect(leggi.coursePaused()).toBe(false);
  });

  it('föreslår en bok som börjar på läsarens nivå medan kursen vilar', () => {
    store.hydrate([book('svar', [4, 5]), book('lagom', [2, 3])]);
    leggi.complete('uno', ALL);
    leggi.complete('due', ALL);
    expect(leggi.suggestedBook()?.id).toBe('lagom');
    // Är boken påbörjad står den på tur, när lagret är tomt.
    leggi.complete('lagom-1', NONE);
    expect(leggi.step()).toMatchObject({ kind: 'text', text: { id: 'lagom-2' } });
  });
});

describe('märkena på böckerna', () => {
  it('ger nivåspannet och antalet låtar', () => {
    expect(levelSpan(book('a', [1, 2, 1, 3], 2))).toEqual([1, 3]);
    expect(songCount(book('a', [1], 2))).toBe(2);
    expect(songCount(book('a', [1]))).toBe(0);
    expect(spanLabel([1, 3])).toBe('Steg 1–3');
    expect(spanLabel([2, 2])).toBe('Steg 2');
  });

  it('säger hur en bok passar läsaren', () => {
    expect(fit(1, 2)).toBe('ok');
    expect(fit(2, 2)).toBe('ok');
    expect(fit(3, 2)).toBe('stretch');
    expect(fit(4, 2)).toBe('hard');
  });
});
