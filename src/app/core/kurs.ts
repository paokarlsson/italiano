import { Deck, ItemStat } from '../models/quiz.models';
import { ReadState, WordState } from '../models/leggi.models';
import { MAX_LEVEL } from './levels';

/**
 * Kursen som går att klara. Varje steg har tre delar som väger lika:
 *
 * - **Läsa:** Trappans texter och de inbyggda böckernas sidor på steget. En text i Trappan
 *   är klar när den är läst och frågan efter den har besvarats rätt någon gång; en boksida
 *   när den är läst.
 * - **Öva:** gymmets mazzi på steget. En fråga är klar när det senaste svaret var rätt och den
 *   har besvarats rätt på två olika dagar. Frågor som Claude har skrivit till räknas inte.
 * - **Ord:** orden i stegets texter. Ett ord är klart när det sitter: lästs utan uppslag,
 *   eller slagits upp och sedan gått hela vägen i repetitionen.
 *
 * Det som Claude skriver — egna texter och böcker — räknas inte: det är extra läsning, och
 * kursen har ett fast slut.
 */

/** Så många olika dagar en fråga i gymmet ska ha besvarats rätt för att vara klar. */
export const RIGHT_DAYS = 2;

/** Vilket steg varje mazzo i gymmet hör till — efter nivåerna i core/levels.ts. */
export const DECK_STEP: Readonly<Record<string, number>> = {
  // Il collante
  'D1.1': 1,
  'D1.2': 1,
  'D1.3': 1,
  'D1.4': 1,
  'D1.5': 2,
  'D1.6': 2,
  'D1.7': 2,
  'D1.8': 2,
  'D1.9': 2,
  'D1.10': 3,
  'D1.11': 3,
  'D1.12': 2,
  'D1.13': 6,
  'D1.14': 7,
  // Le regole
  'D2.1': 2,
  'D2.2': 2,
  'D2.3': 2,
  'D2.4': 2,
  'D2.5': 2,
  'D2.6': 3,
  'D2.7': 3,
  'D2.8': 2,
  'D2.9': 3,
  'D2.10': 3,
  'D2.11': 4,
  'D2.12': 4,
  'D2.13': 5,
  'D2.14': 7,
  'D2.15': 6,
  // Il motore
  'D3.1': 1,
  'D3.2': 1,
  'D3.3': 1,
  'D3.4': 2,
  'D3.5': 2,
  'D3.6': 2,
  'D3.7': 2,
  'D3.8': 2,
  'D3.9': 3,
  'D3.10': 3,
  'D3.11': 4,
  'D3.12': 4,
  'D3.13': 3,
  'D3.14': 5,
  'D3.15': 5,
  'D3.16': 6,
  'D3.17': 6,
  'D3.18': 5,
  'D3.19': 7,
  // Le parole
  'D4.1': 1,
  'D4.2': 2,
  'D4.3': 1,
  'D4.4': 3,
  'D4.5': 2,
  'D4.6': 2,
  'D4.7': 1,
  'D4.8': 1,
  'D4.9': 3,
  'D4.10': 3,
  'D4.11': 1,
  'D4.12': 2,
  'D4.13': 4,
  'D4.14': 5,
  'D4.15': 4,
  'D4.16': 3,
  'D4.17': 3,
  'D4.18': 6,
};

/** Mazzots steg. Ett mazzo som inte står i listan hör till det sista. */
export function deckStep(deckId: string): number {
  return DECK_STEP[deckId] ?? MAX_LEVEL;
}

/** Dagen en tidpunkt ligger på, «ÅÅÅÅ-MM-DD» i läsarens tidszon. */
export function dayKey(t: number): string {
  const d = new Date(t);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Sant när en fråga i gymmet är klar: rätt senast, och rätt på två olika dagar. */
export function itemDone(s: ItemStat | undefined): boolean {
  if (!s || s.streak < 1) return false;
  return (s.rightDays ?? 1) >= RIGHT_DAYS;
}

/** Sant när en text i Trappan är klar: läst, och frågan rätt någon gång. */
export function textDone(r: ReadState | undefined): boolean {
  return !!r && r.right !== false;
}

/** Sant när ett ord sitter: det har stått i en läst text och är inte uppe för repetition. */
export function wordDone(w: WordState | undefined): boolean {
  return !!w && w.seen > 0 && !w.open;
}

/** En del av ett steg: så många klara av så många. */
export interface Part {
  done: number;
  of: number;
}

export interface StepProgress {
  step: number;
  read: Part;
  drill: Part;
  words: Part;
  /** Hela steget, 0–100. 100 bara när allt är klart. */
  pct: number;
  /** Under steget korten gav: överhoppat, men det går att klara ändå. */
  skipped: boolean;
  /** Det första att läsa som inte är klart: en text i Trappan, annars en boksida. */
  nextRead: string | null;
  /** Det första mazzot på steget som har frågor kvar. */
  nextDeck: string | null;
  /** Stegets ord som är uppe för repetition — slagna upp och inte satta än. */
  openWords: string[];
}

export interface CourseProgress {
  steps: StepProgress[];
  /** Hela kursen, 0–100: snittet av stegen. */
  pct: number;
  done: boolean;
}

export interface CourseInput {
  /** Trappans texter. */
  texts: readonly { id: string; level?: number | null }[];
  /** Sidorna i böckerna som följer med appen. */
  pages: readonly { id: string; level: number }[];
  read: Readonly<Record<string, ReadState>>;
  /** Gymmets mazzi. Frågor med `ai` räknas inte. */
  decks: readonly Deck[];
  items: Readonly<Record<string, Record<string, ItemStat>>>;
  /** Orden i stegets texter, per steg (index 0 = steg 1). */
  stepWords: readonly (readonly string[])[];
  words: Readonly<Record<string, WordState>>;
  /** Steget Trappan börjar på. */
  start: number;
}

/** Andelen klart i en del, 0–1 — null för en del som inte har något i sig. */
function share(p: Part): number | null {
  return p.of ? p.done / p.of : null;
}

/** Hela procent, nedåt: 100 står bara där allt är klart. */
function pctOf(x: number): number {
  return Math.floor(x * 100 + 1e-9);
}

/** Framstegen i kursen: per steg och för hela. */
export function courseProgress(input: CourseInput): CourseProgress {
  const steps: StepProgress[] = [];
  const fractions: number[] = [];
  for (let step = 1; step <= MAX_LEVEL; step++) {
    const texts = input.texts.filter((t) => (t.level ?? 1) === step);
    const pages = input.pages.filter((p) => p.level === step);
    const nextRead =
      texts.find((t) => !textDone(input.read[t.id]))?.id ??
      pages.find((p) => !input.read[p.id])?.id ??
      null;
    const read: Part = {
      of: texts.length + pages.length,
      done:
        texts.filter((t) => textDone(input.read[t.id])).length +
        pages.filter((p) => !!input.read[p.id]).length,
    };

    const drill: Part = { done: 0, of: 0 };
    let nextDeck: string | null = null;
    for (const deck of input.decks) {
      if (deckStep(deck.deckId) !== step) continue;
      const items = input.items[deck.deckId] ?? {};
      for (const q of deck.pool) {
        if (q.ai) continue;
        drill.of++;
        if (itemDone(items[q._k])) drill.done++;
        else nextDeck ??= deck.deckId;
      }
    }

    const keys = input.stepWords[step - 1] ?? [];
    const words: Part = {
      of: keys.length,
      done: keys.filter((k) => wordDone(input.words[k])).length,
    };
    const openWords = keys.filter((k) => input.words[k]?.open);

    const parts = [read, drill, words].map(share).filter((x): x is number => x !== null);
    const fraction = parts.length ? parts.reduce((a, b) => a + b, 0) / parts.length : 0;
    fractions.push(fraction);
    steps.push({
      step,
      read,
      drill,
      words,
      pct: pctOf(fraction),
      skipped: step < input.start,
      nextRead,
      nextDeck,
      openWords,
    });
  }
  const total = fractions.reduce((a, b) => a + b, 0) / fractions.length;
  return { steps, pct: pctOf(total), done: steps.every((s) => s.pct === 100) };
}
