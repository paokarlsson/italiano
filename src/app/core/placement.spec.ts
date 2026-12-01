import { describe, expect, it } from 'vitest';
import { LexEntry, Lettura, Token } from '../models/leggi.models';
import {
  BankWord,
  bandsOf,
  buildBank,
  drawWordCard,
  isDone,
  leanLine,
  leanOf,
  levelOf,
  MAX_WORD_CARDS,
  Placement,
  resultOf,
  rulesUsed,
  startStaircase,
  stepStaircase,
  WordAnswer,
} from './placement';

const tok = (key: string, entry: LexEntry): Token => ({
  pre: '',
  text: key,
  post: '',
  space: true,
  key,
  entry,
});

const text = (id: string, level: number): Lettura => ({
  id,
  title: id,
  sv: id,
  nota: '',
  level,
  sentences: [],
  question: { sv: '?', options: ['a'], answer: 0 },
});

describe('buildBank', () => {
  it('lägger varje ord i bandet för den lättaste text det står i', () => {
    const tokens: Record<string, Token[][]> = {
      a: [[tok('casa', { p: 'D4', sv: 'hus' })]],
      b: [
        [
          tok('casa', { p: 'D4', sv: 'hus' }),
          tok('nazione', { p: 'D2', sv: 'nation', note: 'nation → nazione · -tion → -zione' }),
        ],
      ],
    };
    const bank = buildBank([text('b', 3), text('a', 1)], (id) => tokens[id]);
    expect(bank).toEqual([
      { form: 'casa', sv: 'hus', band: 1 },
      { form: 'nazione', sv: 'nation', band: 3, rule: '-tion → -zione' },
    ]);
  });

  it('kortar översättningen till första betydelsen, utan parentes', () => {
    const tokens = [
      [tok('mio', { p: 'D1', sv: 'min (maskulin)' }), tok('bello', { p: 'D4', sv: 'vacker, fin' })],
    ];
    const bank = buildBank([text('a', 1)], () => tokens);
    expect(bank.map((w) => w.sv)).toEqual(['vacker', 'min']);
  });
});

const bank: BankWord[] = [
  { form: 'casa', sv: 'hus', band: 1 },
  { form: 'cane', sv: 'hund', band: 1 },
  { form: 'gatto', sv: 'katt', band: 2 },
  { form: 'sole', sv: 'sol', band: 2 },
  { form: 'mare', sv: 'hav', band: 3 },
];
const bands = bandsOf(bank);

describe('drawWordCard', () => {
  it('tar ett ord ur bandet och visar ett annat ords översättning när kortet är falskt', () => {
    const rolls = [0, 0.9, 0];
    const card = drawWordCard(bank, 2, new Set(), () => rolls.shift() ?? 0)!;
    expect(card.word.form).toBe('gatto');
    expect(card.truth).toBe(false);
    expect(card.shown).toBe('sol');
  });

  it('visar ordets egen översättning när kortet är sant', () => {
    const card = drawWordCard(bank, 3, new Set(), () => 0)!;
    expect(card).toMatchObject({ truth: true, shown: 'hav' });
  });

  it('går till närmaste band när bandet är slut, och ger upp när allt är visat', () => {
    const used = new Set(['mare']);
    expect(drawWordCard(bank, 3, used, () => 0)!.word.band).toBe(2);
    expect(drawWordCard(bank, 2, new Set(bank.map((w) => w.form)))).toBeNull();
  });
});

describe('trappan', () => {
  it('börjar på band 2', () => {
    expect(startStaircase(bands).band).toBe(2);
  });

  it('går upp efter tre rätt i rad och ned efter ett fel eller vet inte', () => {
    let s = startStaircase(bands);
    s = stepStaircase(s, 'right', bands);
    s = stepStaircase(s, 'right', bands);
    expect(s.band).toBe(2);
    s = stepStaircase(s, 'right', bands);
    expect(s.band).toBe(3);
    s = stepStaircase(s, 'vet', bands);
    expect(s.band).toBe(2);
    expect(s.reversals).toEqual([3]);
    s = stepStaircase(s, 'wrong', bands);
    expect(s.band).toBe(1);
    s = stepStaircase(s, 'wrong', bands);
    expect(s.band).toBe(1);
  });

  it('nivån är snittet av vändningarna, avrundat nedåt', () => {
    expect(levelOf({ band: 2, streak: 0, dir: -1, reversals: [3, 2, 3, 2] })).toBe(2);
    expect(levelOf({ band: 3, streak: 0, dir: 1, reversals: [3, 4] })).toBe(3);
    expect(levelOf({ band: 1, streak: 0, dir: -1, reversals: [] })).toBe(1);
  });

  it('slutar efter alla ord-kort eller sex vändningar', () => {
    const s = startStaircase(bands);
    expect(isDone(s, MAX_WORD_CARDS - 1)).toBe(false);
    expect(isDone(s, MAX_WORD_CARDS)).toBe(true);
    expect(isDone({ ...s, reversals: [1, 2, 1, 2, 1, 2] }, 3)).toBe(true);
  });
});

describe('svaren', () => {
  const card = drawWordCard(bank, 3, new Set(), () => 0)!;

  it('rätt, fel eller vet inte', () => {
    expect(resultOf(card, 'sant')).toBe('right');
    expect(resultOf(card, 'falskt')).toBe('wrong');
    expect(resultOf(card, 'vet')).toBe('vet');
    expect(resultOf({ ...card, truth: false }, 'falskt')).toBe('right');
  });

  it('reglerna läsaren använder är regelorden som blev rätt', () => {
    const w = (form: string, result: WordAnswer['result'], rule?: string): WordAnswer => ({
      form,
      band: 2,
      shown: '',
      truth: true,
      swipe: 'sant',
      result,
      ms: 900,
      ...(rule ? { rule } : {}),
    });
    const p: Placement = {
      at: 0,
      level: 2,
      words: [w('nazione', 'right', '-zione'), w('città', 'wrong', '-tà'), w('casa', 'right')],
      person: {},
    };
    expect(rulesUsed(p)).toEqual(['-zione']);
  });
});

describe('personkortens lutning', () => {
  const run = (areas: string[], seed: number, n = 200) =>
    Array.from({ length: n }, (_, i) => leanOf(areas, i, seed)!);

  it('lutar oftast nära, ibland bort, och inte i ett fast mönster', () => {
    const leans = run(['mat', 'musik', 'natur'], 42);
    const away = leans.filter((l) => 'away' in l).length;
    expect(away).toBeGreaterThan(30);
    expect(away).toBeLessThan(100);
    const pattern = leans.map((l) => ('away' in l ? 'b' : 'n')).join('');
    expect(pattern).not.toMatch(/^(nb)+$/);
    expect(run(['mat', 'musik', 'natur'], 7).map((l) => 'away' in l)).not.toEqual(
      leans.map((l) => 'away' in l),
    );
  });

  it('låter inte nära-lutningarna dra ut i det oändliga', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const pattern = run(['mat', 'musik'], seed)
        .map((l) => ('away' in l ? 'b' : 'n'))
        .join('');
      expect(pattern).not.toMatch(/n{5}/);
    }
  });

  it('tar aldrig samma område två gånger i följd', () => {
    const leans = run(['mat', 'musik'], 9);
    for (let i = 1; i < leans.length; i++) {
      const [a, b] = [leans[i - 1], leans[i]];
      if ('near' in a && 'near' in b) expect(b.near).not.toBe(a.near);
    }
  });

  it('ger samma svar för samma läsare och n', () => {
    expect(leanOf(['mat', 'musik'], 13, 5)).toEqual(leanOf(['mat', 'musik'], 13, 5));
  });

  it('säger inget när inget område duger som ämne', () => {
    expect(leanOf([], 0)).toBeNull();
    expect(leanOf(['språk'], 0)).toBeNull();
    expect(run(['språk', 'natur'], 3).filter((l) => 'near' in l)[0]).toEqual({
      near: 'att vara ute i naturen',
    });
  });

  it('säger lutningen till Claude åt båda hållen', () => {
    expect(leanLine({ near: 'musik' })).toContain('tycker om musik');
    expect(leanLine({ away: ['musik', 'mat och matlagning'] })).toMatch(
      /musik, mat och matlagning[\s\S]*något helt annat/,
    );
  });
});
