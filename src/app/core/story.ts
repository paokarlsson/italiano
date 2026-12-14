import { LexEntry, ReadState, StoryData, StoryItem, StoryPage } from '../models/leggi.models';

/**
 * Följetongen som följer med appen — rena funktioner över dess data. Själva läsningen och
 * det som sparas ligger i LeggiService och StoryStore.
 */

/**
 * Ordlistan en sida läses med: appens, berättelsens ovanpå, och sidans egna poster överst —
 * så att en sida kan förklara «la» som pronomen där resten läser den som artikel.
 */
export function storyLexicon(
  base: Readonly<Record<string, LexEntry>>,
  story: Pick<StoryData, 'lexicon'>,
  page: Pick<StoryPage, 'lexicon'>,
): Record<string, LexEntry> {
  return { ...base, ...story.lexicon, ...(page.lexicon ?? {}) };
}

/** Allt i en följetong i läsordning: kapitlets sidor, sedan dess låtar. */
export function storyItems(story: StoryData | null): StoryItem[] {
  if (!story) return [];
  return story.chapters.flatMap((chapter) => [
    ...chapter.pages.map((page) => ({ kind: 'page' as const, id: page.id, story, chapter, page })),
    ...chapter.songs.map((song) => ({ kind: 'song' as const, id: song.id, story, chapter, song })),
  ]);
}

/** Nivån en bok börjar på: dess första sidas. */
export function startLevel(story: StoryData): number {
  return story.chapters.flatMap((c) => c.pages)[0]?.level ?? 1;
}

/** Den lägsta och den högsta nivån bland bokens sidor. */
export function levelSpan(story: StoryData): [number, number] {
  const levels = story.chapters.flatMap((c) => c.pages).map((p) => p.level ?? 1);
  return levels.length ? [Math.min(...levels), Math.max(...levels)] : [1, 1];
}

/** Antal låtar i boken. */
export function songCount(story: StoryData): number {
  return story.chapters.reduce((n, c) => n + c.songs.length, 0);
}

/** Kapitlets namn som det visas: «Prolog» eller «3 · Le prime parole». */
export function chapterLabel(chapter: { n: number; title: string }): string {
  return chapter.n === 0 ? 'Prolog' : `${chapter.n} · ${chapter.title}`;
}

/** Hur det gick med en bok, räknat ur det som är läst. */
export interface BookSummary {
  /** Sidor och låtar i boken, och hur många av dem som är lästa och hörda. */
  pages: number;
  songs: number;
  read: number;
  total: number;
  /** Sant när allt är läst. */
  done: boolean;
  /**
   * Ord på de lästa sidorna — per grundform och sida — och samma sak räknat i former, uppslag,
   * och hur stor del av formerna som lästes på egen hand.
   */
  words: number;
  forms: number;
  looked: number;
  own: number;
  /** När den första och den sista sidan lästes — den senaste läsningen av varje. */
  first: number | null;
  last: number | null;
}

/** Hur det gick med en bok: sidor, ord, uppslag och när den lästes. */
export function bookSummary(
  items: readonly StoryItem[],
  texts: Readonly<Record<string, ReadState>>,
  baseOf: (id: string, r: ReadState) => number = (_, r) => r.base ?? r.words,
): BookSummary {
  const read = items.filter((i) => texts[i.id]);
  const pages = read.filter((i) => i.kind === 'page');
  const forms = pages.reduce((n, i) => n + texts[i.id].words, 0);
  const words = pages.reduce((n, i) => n + baseOf(i.id, texts[i.id]), 0);
  const looked = pages.reduce((n, i) => n + texts[i.id].looked, 0);
  const times = read.map((i) => texts[i.id].at);
  return {
    pages: items.filter((i) => i.kind === 'page').length,
    songs: items.filter((i) => i.kind === 'song').length,
    read: read.length,
    total: items.length,
    done: items.length > 0 && read.length === items.length,
    words,
    forms,
    looked,
    own: forms ? Math.round((100 * (forms - looked)) / forms) : 100,
    first: times.length ? Math.min(...times) : null,
    last: times.length ? Math.max(...times) : null,
  };
}
