import { describe, expect, it } from 'vitest';
import appData from '../../../public/data/app-data.json';
import { McQuestion, Pillar, Question } from '../models/quiz.models';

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

  it('ger ordfrågorna «Vad betyder …?» en italiensk mening med ordet och en svensk med lucka', () => {
    // «Vad betyder il ragazzo parla?» frågar på en hel mening — där finns inget ord att visa i en till.
    const word = /^Vad betyder (<b>|\*\*)/;
    const targets = quick.filter(
      (q) => q.type === 'mc' && word.test(q.q) && !q._k.startsWith('D3.9_'),
    ) as McQuestion[];
    expect(targets.length).toBeGreaterThan(250);
    const voices = { word: new Set<string>(), sentence: new Set<string>() };
    for (const q of targets) {
      // Ordfrågor som redan hade ledtrådar av den äldre sorten (sig-verben) får behålla dem.
      if (!q.listen) {
        expect(q.hints, q._k).toBeDefined();
        continue;
      }
      const [it, sv] = q.hints ?? [];
      expect(it, q._k).toMatch(/\*\*.+\*\*/);
      expect(it, q._k).not.toContain('___');
      expect(sv, q._k).toContain('___');
      expect(sv, q._k).not.toContain('**');
      // Den svenska meningen är en annan än den italienska — och har inte svaret i sig.
      const answer = (q.gap ?? q.answer).toLowerCase();
      expect(
        sv
          .replace('___', '')
          .toLowerCase()
          .split(/[^\p{L}]+/u),
        q._k,
      ).not.toContain(answer);
      voices.word.add(q.listen.wordVoice);
      voices.sentence.add(q.listen.sentenceVoice);
    }
    expect([...voices.word].sort()).toEqual(['f', 'm']);
    expect([...voices.sentence].sort()).toEqual(['f', 'm']);
  });
});
