import { LexEntry, Lettura, Token } from '../models/leggi.models';
import { MAX_LEVEL, MIN_LEVEL } from './levels';

/**
 * Placeringen: en blandad korthög där italienska ord-kort hittar läsarens nivå och svenska
 * personkort lär appen känna personen. Allt räknas här, i appen — inget anrop medan man sveper.
 *
 * Varje kort är ett påstående som sveps sant (höger), falskt (vänster) eller vet inte (ned).
 */

export type Swipe = 'sant' | 'falskt' | 'vet';

/** Ett ord i ordbanken. Bandet är nivån på den första inbyggda text där ordet står. */
export interface BankWord {
  form: string;
  sv: string;
  band: number;
  /** Regeln ordet går att gissa genom — bara ord ur pelaren «reglerna». */
  rule?: string;
}

/** Ett italienskt kort: ordet och en översättning, som stämmer eller inte. */
export interface WordCard {
  kind: 'word';
  id: string;
  word: BankWord;
  /** Översättningen som visas — ordets egen, eller ett annat ords. */
  shown: string;
  /** Sant om `shown` är ordets egen översättning. */
  truth: boolean;
}

/** Ett svenskt kort om personen. Kan inte besvaras fel och flyttar aldrig nivån. */
export interface PersonCard {
  kind: 'person';
  id: string;
  text: string;
  /** Livsområdet kortet hör till. */
  area: string;
  icon: IconName;
}

export type Card = WordCard | PersonCard;

export type IconName = 'chat' | 'pot' | 'sun' | 'plane' | 'music' | 'fork' | 'book' | 'globe';

/** Det första kortet — att svepa det startar högen. */
export const START_CARD: PersonCard = {
  kind: 'person',
  id: 'start',
  text: 'Jag vill lära mig italienska',
  area: 'italien',
  icon: 'chat',
};

/** Personkorten, brett först och jämnt över livet, med några om Italien. */
export const PERSON_CARDS: readonly PersonCard[] = [
  { kind: 'person', id: 'mat', text: 'Jag lagar gärna mat', area: 'mat', icon: 'pot' },
  { kind: 'person', id: 'ute', text: 'Jag är hellre ute än inne', area: 'natur', icon: 'sun' },
  {
    kind: 'person',
    id: 'italien',
    text: 'Jag har varit i Italien',
    area: 'italien',
    icon: 'plane',
  },
  {
    kind: 'person',
    id: 'musik',
    text: 'Jag lyssnar på italiensk musik',
    area: 'musik',
    icon: 'music',
  },
  { kind: 'person', id: 'bok', text: 'Jag läser gärna böcker', area: 'läsning', icon: 'book' },
  {
    kind: 'person',
    id: 'restaurang',
    text: 'Jag vill kunna beställa på restaurang',
    area: 'resa',
    icon: 'fork',
  },
  { kind: 'person', id: 'engelska', text: 'Jag kan bra engelska', area: 'språk', icon: 'globe' },
];

/** Bandet testet börjar på — ett lätt första kort. */
export const START_BAND = 2;
/** Så många rätt i rad som flyttar upp ett band. */
const UP_AFTER = 3;
/** Testet slutar efter så många ord-kort, eller efter så många vändningar. */
export const MAX_WORD_CARDS = 16;
const MAX_REVERSALS = 6;
/** Nivån räknas på så många av de sista vändningarna. */
const LAST_REVERSALS = 4;
/** Ett personkort efter så här många ord-kort — var femte kort blir en person. */
export const WORDS_PER_PERSON = 4;
/** Längre översättningar än så blir för tunga på ett kort. */
const MAX_SV = 24;
/** Kortare former än så blir inga kort. */
const MIN_FORM = 3;

/**
 * Ordbanken ur appens egna texter: varje ord i ordlistan som står i en inbyggd text, i bandet
 * för den lättaste text det står i. Så betyder «känt i testet» också «står i berättelserna».
 */
export function buildBank(
  texts: readonly Lettura[],
  tokensOf: (id: string) => Token[][],
): BankWord[] {
  const bands = new Map<string, { entry: LexEntry; band: number }>();
  for (const text of texts) {
    if (!text.level) continue;
    for (const tok of tokensOf(text.id).flat()) {
      if (!tok.key || !tok.entry) continue;
      const prev = bands.get(tok.key);
      if (!prev || text.level < prev.band)
        bands.set(tok.key, { entry: tok.entry, band: text.level });
    }
  }
  const out: BankWord[] = [];
  for (const [form, { entry, band }] of bands) {
    const sv = cleanSv(entry.sv);
    if (!sv || sv.length > MAX_SV || !isCardWord(form, sv)) continue;
    const rule = entry.p === 'D2' ? ruleOf(entry) : undefined;
    out.push({ form, sv, band, ...(rule ? { rule } : {}) });
  }
  return out.sort((a, b) => a.band - b.band || a.form.localeCompare(b.form));
}

/**
 * Ord som duger på ett kort. De kortaste småorden — «a», «la», «un» — betyder för många
 * saker för att ett påstående om dem ska gå att svara på.
 */
function isCardWord(form: string, sv: string): boolean {
  return form.replace(/'/g, '').length >= MIN_FORM && !/artikel|pronomen/.test(sv);
}

/** Första betydelsen, utan förklaring inom parentes: «min (maskulin)» → «min». */
function cleanSv(sv: string): string {
  return sv
    .replace(/\s*\(.*?\)\s*/g, ' ')
    .split(/[,;]/)[0]
    .trim();
}

/** Regeln ur ordlistans not: «partial → parziale · -al → -ale» → «-al → -ale». */
function ruleOf(entry: LexEntry): string | undefined {
  const parts = (entry.note ?? '').split('·').map((s) => s.trim());
  return parts.find((p) => p.startsWith('-') && p.includes('→')) ?? entry.deck ?? 'reglerna';
}

/** Banden som har ord, lägst först. */
export function bandsOf(bank: readonly BankWord[]): number[] {
  return [...new Set(bank.map((w) => w.band))].sort((a, b) => a - b);
}

/**
 * Ett kort ur bandet: ett ord som inte visats, och — varannan gång ungefär — ett annat ords
 * översättning ur samma band, så att falskt inte går att se på avståndet.
 */
export function drawWordCard(
  bank: readonly BankWord[],
  band: number,
  used: ReadonlySet<string>,
  rand: () => number = Math.random,
): WordCard | null {
  const pool = bank.filter((w) => w.band === band && !used.has(w.form));
  const fallback = bank.filter((w) => !used.has(w.form));
  const from = pool.length ? pool : nearest(fallback, band);
  if (!from.length) return null;
  const word = from[Math.floor(rand() * from.length)];
  const others = bank.filter((w) => w.sv !== word.sv && w.form !== word.form);
  const near = others.filter((w) => w.band === word.band);
  const decoys = near.length ? near : others;
  const truth = !decoys.length || rand() < 0.5;
  const shown = truth ? word.sv : decoys[Math.floor(rand() * decoys.length)].sv;
  return { kind: 'word', id: 'w:' + word.form, word, shown, truth };
}

/** Orden i bandet närmast det önskade. */
function nearest(words: readonly BankWord[], band: number): BankWord[] {
  if (!words.length) return [];
  const best = Math.min(...words.map((w) => Math.abs(w.band - band)));
  return words.filter((w) => Math.abs(w.band - band) === best);
}

/** Ett svar på ett ord-kort, som det loggas. */
export interface WordAnswer {
  form: string;
  band: number;
  rule?: string;
  /** Vad kortet påstod. */
  shown: string;
  truth: boolean;
  swipe: Swipe;
  /** Rätt, fel, eller vet inte. */
  result: 'right' | 'wrong' | 'vet';
  ms: number;
}

/** Trappan: var den står och hur den har rört sig. */
export interface Staircase {
  band: number;
  /** Rätt i rad på nuvarande band. */
  streak: number;
  /** Senaste riktningen: +1 upp, -1 ned, 0 ingen än. */
  dir: -1 | 0 | 1;
  /** Bandet vid varje vändning. */
  reversals: number[];
}

export function startStaircase(bands: readonly number[]): Staircase {
  const band = bands.includes(START_BAND) ? START_BAND : (bands[0] ?? MIN_LEVEL);
  return { band, streak: 0, dir: 0, reversals: [] };
}

export function resultOf(card: WordCard, swipe: Swipe): WordAnswer['result'] {
  if (swipe === 'vet') return 'vet';
  return (swipe === 'sant') === card.truth ? 'right' : 'wrong';
}

/**
 * Ett steg i trappan: tre rätt i rad flyttar upp ett band, ett fel eller vet inte ned ett.
 * En 3-upp/1-ned-trappa stannar där läsaren har ungefär 80 % rätt.
 */
export function stepStaircase(
  s: Staircase,
  result: WordAnswer['result'],
  bands: readonly number[],
): Staircase {
  const i = Math.max(0, bands.indexOf(s.band));
  let move: -1 | 0 | 1 = 0;
  let streak = s.streak;
  if (result === 'right') {
    streak += 1;
    if (streak >= UP_AFTER) {
      streak = 0;
      if (i < bands.length - 1) move = 1;
    }
  } else {
    streak = 0;
    if (i > 0) move = -1;
  }
  if (!move) return { ...s, streak };
  const reversals = s.dir && move !== s.dir ? [...s.reversals, s.band] : s.reversals;
  return { band: bands[i + move], streak, dir: move, reversals };
}

/** Sant när testet har nog: alla ord-kort, eller nog många vändningar. */
export function isDone(s: Staircase, wordCards: number): boolean {
  return wordCards >= MAX_WORD_CARDS || s.reversals.length >= MAX_REVERSALS;
}

/**
 * Nivån: snittet av bandet vid de sista vändningarna, eller bandet trappan står på om den
 * knappt har vänt. Vid tvekan den lägre.
 */
export function levelOf(s: Staircase): number {
  const last = s.reversals.slice(-LAST_REVERSALS);
  const n = last.length >= 2 ? Math.floor(last.reduce((a, b) => a + b, 0) / last.length) : s.band;
  return Math.min(MAX_LEVEL, Math.max(MIN_LEVEL, n));
}

/** Det som sparas när högen är svept. */
export interface Placement {
  at: number;
  level: number;
  words: WordAnswer[];
  /** Personkortens svar, per kort-id. */
  person: Record<string, Swipe>;
}

/** Ord läsaren tydligt kan: rätt, och inte långsamt. */
export function knownForms(p: Placement): string[] {
  const right = p.words.filter((w) => w.result === 'right');
  if (!right.length) return [];
  const sorted = right.map((w) => w.ms).sort((a, b) => a - b);
  const slow = sorted[Math.floor(sorted.length / 2)] * 2;
  return right.filter((w) => w.ms <= slow).map((w) => w.form);
}

/** Reglerna läsaren redan använder: regelord som blev rätt. */
export function rulesUsed(p: Placement): string[] {
  return [...new Set(p.words.filter((w) => w.rule && w.result === 'right').map((w) => w.rule!))];
}

/** Ungefär så många ord läsaren kan: banken under nivån, plus de rätta svaren ovanför. */
export function wordEstimate(bank: readonly BankWord[], p: Placement): number {
  const below = bank.filter((w) => w.band < p.level).length;
  const above = p.words.filter((w) => w.result === 'right' && w.band >= p.level).length;
  return Math.round((below + above) / 5) * 5 || above;
}

/** Livsområdena läsaren svepte sant på. */
export function areasOf(p: Placement): string[] {
  const all = [START_CARD, ...PERSON_CARDS];
  return [
    ...new Set(all.filter((c) => p.person[c.id] === 'sant' && c.id !== 'start').map((c) => c.area)),
  ];
}

/**
 * Livsområdena som ämnen i en beställning till Claude. «språk» saknas med flit: att kunna
 * engelska är en förkunskap, inget man vill läsa om.
 */
const TOPIC_AREAS: Record<string, string> = {
  mat: 'mat och matlagning',
  natur: 'att vara ute i naturen',
  italien: 'Italien — platser och vardag där',
  musik: 'musik',
  läsning: 'böcker och läsning',
  resa: 'att resa och klara sig på restaurang, hotell och tåg',
};

/**
 * Hur personkorten lutar ett fritt ämne: mot något läsaren gillar, eller bort från allt det
 * för att tänka på annat en stund.
 */
export type Lean = { near: string } | { away: string[] };

/** Chansen att en beställning lutar bort, som den börjar och efter en bort-lutning. */
const AWAY_START = 0.3;
const AWAY_AFTER_AWAY = 0.15;
/** Så mycket chansen att luta bort växer för varje nära-lutning i rad. */
const AWAY_GROWTH = 0.2;

/**
 * Lutningen för den n:te beställningen. Oftast nära ett av läsarens områden, men ju fler
 * nära i rad desto troligare att nästa lutar bort från dem alla — det man gillar är inte allt
 * man vill läsa. Två bort i rad händer, fast sällan, och samma område kommer inte två gånger
 * i följd. Slumpen är fröad med `seed`, så samma läsare och n ger alltid samma svar och
 * ingen historik behöver sparas. Null när personkorten inte sa något som duger som ämne.
 */
export function leanOf(areas: readonly string[], n: number, seed = 0): Lean | null {
  const topics = areas.map((a) => TOPIC_AREAS[a]).filter((t): t is string => !!t);
  if (!topics.length) return null;
  const turn = Math.max(0, Math.floor(n));
  let away = AWAY_START;
  let lastNear = -1;
  let lean: Lean = { away: topics };
  for (let i = 0; i <= turn; i++) {
    if (chance(seed, i, 0) < away) {
      lean = { away: topics };
      away = AWAY_AFTER_AWAY;
      continue;
    }
    const pick = Math.floor(chance(seed, i, 1) * topics.length);
    const near = topics.length > 1 && pick === lastNear ? (pick + 1) % topics.length : pick;
    lean = { near: topics[near] };
    lastNear = near;
    away = Math.min(1, (away === AWAY_AFTER_AWAY ? AWAY_START : away) + AWAY_GROWTH);
  }
  return lean;
}

/** Ett fröat tal i [0, 1) för steg `i` — samma in, samma ut. */
function chance(seed: number, i: number, salt: number): number {
  let h = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(i + 1, 0xc2b2ae35) ^ salt;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Lutningen som den sägs till Claude, när läsaren lämnat ämnet fritt. */
export function leanLine(lean: Lean): string {
  return 'near' in lean
    ? `Läsaren har sagt att hen tycker om ${lean.near}. Låt ämnet gärna ha med det att göra, utan att det blir en lektion om det.`
    : `Läsaren har sagt att hen tycker om ${lean.away.join(', ')}. Välj den här gången något helt annat, så att läsaren får tänka på annat en stund.`;
}
