import { describe, expect, it } from 'vitest';
import { ItemStat, Question } from '../models/quiz.models';
import { buildRound, NEW_PER_ROUND } from './round';

const q = (k: string): Question => ({
  type: 'tf',
  tag: 't',
  q: k,
  answer: true,
  explain: '',
  _k: k,
  statKey: 'T::t',
});
const pool = Array.from({ length: 20 }, (_, i) => q(`q${i}`));
const keys = (qs: Question[]) => qs.map((x) => x._k).sort();
const stat = (over: Partial<ItemStat>): ItemStat => ({
  seen: 1,
  streak: 1,
  missed: false,
  lastSeen: 1,
  ...over,
});

describe('buildRound', () => {
  it('börjar med mazzots första frågor när inget har övats', () => {
    const round = buildRound(pool, {}, 8);
    expect(keys(round)).toEqual(keys(pool.slice(0, 8)));
  });

  it('tar med missade frågor och bara några nya', () => {
    const items: Record<string, ItemStat> = {};
    for (let i = 0; i < 8; i++) items[`q${i}`] = stat({ lastSeen: i });
    items['q2'] = stat({ missed: true, streak: 0 });
    items['q5'] = stat({ missed: true, streak: 1 });
    const round = keys(buildRound(pool, items, 8));

    expect(round).toContain('q2');
    expect(round).toContain('q5');
    const fresh = round.filter((k) => !items[k]);
    expect(fresh.length).toBe(NEW_PER_ROUND);
    expect(fresh).toEqual(['q8', 'q9', 'q10'].sort());
  });

  it('räknar en missad fråga som känd efter två rätt i rad', () => {
    const items: Record<string, ItemStat> = {};
    for (let i = 0; i < 20; i++) items[`q${i}`] = stat({ lastSeen: 100 + i });
    items['q19'] = stat({ missed: true, streak: 2, lastSeen: 200 });
    const round = keys(buildRound(pool, items, 4));
    expect(round).toEqual(['q0', 'q1', 'q2', 'q3']);
  });

  it('fyller på med nya när inget annat räcker', () => {
    const items = { q0: stat({}) };
    expect(buildRound(pool, items, 8).length).toBe(8);
  });
});
