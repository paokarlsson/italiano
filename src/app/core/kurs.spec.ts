import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Deck, ItemStat, McQuestion } from '../models/quiz.models';
import { DataService } from './data.service';
import {
  courseProgress,
  CourseInput,
  dayKey,
  DECK_STEP,
  deckStep,
  itemDone,
  textDone,
  wordDone,
} from './kurs';
import { MAX_LEVEL } from './levels';
import { StatsService } from './stats.service';
import appData from '../../../public/data/app-data.json';

const q = (k: string, ai = false): McQuestion => ({
  type: 'mc',
  tag: 't',
  _k: k,
  statKey: 'x::t',
  q: '?',
  options: ['a', 'b'],
  answer: 'a',
  explain: '',
  ...(ai ? { ai: true } : {}),
});

const stat = (streak: number, hinted = false): ItemStat => ({
  seen: 3,
  streak,
  missed: false,
  lastSeen: 0,
  ...(hinted ? { hinted } : {}),
});

const empty = (): CourseInput => ({
  texts: [],
  pages: [],
  read: {},
  decks: [],
  items: {},
  stepWords: [],
  words: {},
  start: 1,
});

describe('kursen', () => {
  it('ger varje mazzo i gymmet ett steg, och alla steg har övning', () => {
    const decks = (appData as { decks: { deckId: string }[] }[]).flatMap((p) => p.decks);
    expect(decks.map((d) => d.deckId).sort()).toEqual(Object.keys(DECK_STEP).sort());
    for (let step = 1; step <= MAX_LEVEL; step++) {
      expect(decks.some((d) => deckStep(d.deckId) === step)).toBe(true);
    }
  });

  it('en fråga är klar när den har besvarats rätt utan ledtråd, och rätt senast', () => {
    expect(itemDone(undefined)).toBe(false);
    expect(itemDone(stat(1))).toBe(true);
    expect(itemDone(stat(0))).toBe(false);
    expect(itemDone(stat(2, true))).toBe(false);
  });

  it('en text i Trappan är klar när frågan har blivit rätt; äldre läsningar räknas', () => {
    expect(textDone(undefined)).toBe(false);
    expect(textDone({ at: 0, words: 1, looked: 0, times: 1 })).toBe(true);
    expect(textDone({ at: 0, words: 1, looked: 0, times: 1, right: false })).toBe(false);
  });

  it('ett ord sitter när det har lästs och inte är uppe för repetition', () => {
    expect(wordDone(undefined)).toBe(false);
    expect(wordDone({ seen: 1, looked: 0, open: false })).toBe(true);
    expect(wordDone({ seen: 1, looked: 1, open: true, box: 2 })).toBe(false);
  });

  it('räknar läsa, öva och ord lika per steg, och hela kursen som snittet', () => {
    const deck: Deck = {
      deckId: 'D1.1',
      title: '',
      hint: '',
      pool: [q('a'), q('b'), q('c', true)],
    };
    const input: CourseInput = {
      ...empty(),
      texts: [
        { id: 't1', level: 1 },
        { id: 't2', level: 1 },
      ],
      pages: [{ id: 'p1', level: 1 }],
      read: {
        t1: { at: 0, words: 1, looked: 0, times: 1 },
        t2: { at: 0, words: 1, looked: 0, times: 1, right: false },
        p1: { at: 0, words: 1, looked: 0, times: 1 },
      },
      decks: [deck],
      items: { 'D1.1': { a: stat(1), b: stat(1, true), c: stat(1) } },
      stepWords: [['x', 'y']],
      words: { x: { seen: 1, looked: 0, open: false }, y: { seen: 1, looked: 1, open: true } },
    };
    const { steps, pct, done } = courseProgress(input);
    const one = steps[0];
    // Frågan som Claude skrev räknas inte.
    expect(one.read).toEqual({ done: 2, of: 3 });
    expect(one.drill).toEqual({ done: 1, of: 2 });
    expect(one.words).toEqual({ done: 1, of: 2 });
    expect(one.pct).toBe(55);
    // Nästa sak att göra: texten vars fråga inte blev rätt, mazzot med frågor kvar, ordet uppe.
    expect(one.nextRead).toBe('t2');
    expect(one.nextDeck).toBe('D1.1');
    expect(one.openWords).toEqual(['y']);
    expect(steps[1].nextRead).toBeNull();
    expect(steps).toHaveLength(MAX_LEVEL);
    // Tomma steg är 0 %: de har inget klarat.
    expect(steps[1].pct).toBe(0);
    expect(pct).toBe(Math.floor(((2 / 3 + 1 / 2 + 1 / 2) / 3 / MAX_LEVEL) * 100));
    expect(done).toBe(false);
  });

  it('säger klar först när allt är klart', () => {
    const input: CourseInput = {
      ...empty(),
      texts: Array.from({ length: MAX_LEVEL }, (_, i) => ({ id: `t${i}`, level: i + 1 })),
      read: Object.fromEntries(
        Array.from({ length: MAX_LEVEL }, (_, i) => [
          `t${i}`,
          { at: 0, words: 0, looked: 0, times: 1 },
        ]),
      ),
      start: 3,
    };
    const result = courseProgress(input);
    expect(result.pct).toBe(100);
    expect(result.done).toBe(true);
    expect(result.steps[0].skipped).toBe(true);
    expect(result.steps[2].skipped).toBe(false);
    expect(result.steps.every((s) => s.nextRead === null && s.nextDeck === null)).toBe(true);
  });
});

describe('när en fråga sitter', () => {
  let stats: StatsService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    TestBed.inject(DataService).hydrate([]);
    stats = TestBed.inject(StatsService);
  });

  it('räcker med ett rätt svar utan ledtråd', () => {
    stats.recordItem('D1.1', 'a', true);
    expect(itemDone(stats.itemsOf('D1.1')['a'])).toBe(true);
    stats.recordItem('D1.1', 'a', false);
    expect(itemDone(stats.itemsOf('D1.1')['a'])).toBe(false);
  });

  it('räknar inte ett rätt svar efter en ledtråd, men tar inte bort ett som redan sitter', () => {
    stats.recordItem('D1.1', 'a', true, true);
    expect(itemDone(stats.itemsOf('D1.1')['a'])).toBe(false);
    stats.recordItem('D1.1', 'a', true);
    expect(itemDone(stats.itemsOf('D1.1')['a'])).toBe(true);
    stats.recordItem('D1.1', 'a', true, true);
    expect(itemDone(stats.itemsOf('D1.1')['a'])).toBe(true);
  });

  it('räknar fortfarande dagarna', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date(2026, 11, 15, 9));
      stats.recordItem('D1.1', 'a', true);
      stats.recordItem('D1.1', 'a', true);
      vi.setSystemTime(new Date(2026, 11, 16, 9));
      stats.recordItem('D1.1', 'a', true);
      expect(stats.itemsOf('D1.1')['a']).toMatchObject({
        rightDays: 2,
        lastRightDay: dayKey(Date.now()),
      });
    } finally {
      vi.useRealTimers();
    }
  });
});
