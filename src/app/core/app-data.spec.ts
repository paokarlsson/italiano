import { describe, expect, it } from 'vitest';
import appData from '../../../public/data/app-data.json';
import { Pillar, Question } from '../models/quiz.models';

const questions = (appData as Pillar[]).flatMap((p) => p.decks.flatMap((d) => d.pool));
const quick = questions.filter(
  (q): q is Exclude<Question, { type: 'match' }> => q.type === 'mc' || q.type === 'tf',
);

/** Italienska grammatiktermer får bara stå inom parentes, efter den svenska termen. */
const BARE_TERM = /(?<!\()\b(imperfetto|passato prossimo|passato remoto|condizionale)\b/i;

describe('app-data', () => {
  it('skriver grammatiktermer på svenska i frågor och förklaringar', () => {
    const texts = questions.flatMap((q) =>
      q.type === 'match'
        ? [q.instr, ...q.pairs.flat()]
        : [q.q, q.explain, ...(q.type === 'mc' ? q.options : []), ...(q.hints ?? [])],
    );
    expect(texts.filter((t) => BARE_TERM.test(t))).toEqual([]);
  });

  it('har ledtrådar som går att visa: två rader med text', () => {
    for (const q of quick.filter((q) => q.hints)) {
      expect(q.hints!.length, q._k).toBe(2);
      for (const h of q.hints!) expect(h.trim(), q._k).not.toBe('');
    }
  });

  it('har ledtrådar på alla verbmazzin från perfektparticipet och framåt', () => {
    const verbDecks = /^D3\.(1[1-9])_/;
    const without = quick.filter((q) => verbDecks.test(q._k) && !q.hints).map((q) => q._k);
    expect(without).toEqual([]);
  });
});
