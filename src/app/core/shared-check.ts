import { StoryData, UserText } from '../models/leggi.models';

/** Sant om en delad text ser ut som en text som går att läsa. */
export function readable(text: UserText): boolean {
  return (
    typeof text?.id === 'string' &&
    typeof text.title === 'string' &&
    Array.isArray(text.sentences) &&
    text.sentences.length > 0 &&
    text.sentences.every((s) => typeof s?.it === 'string' && typeof s.sv === 'string') &&
    !!text.lexicon &&
    typeof text.lexicon === 'object' &&
    Array.isArray(text.question?.options) &&
    Number.isInteger(text.question.answer)
  );
}

/** Sant om en delad bok ser ut som en egen bok som går att läsa. */
export function readableBook(book: StoryData): boolean {
  return (
    typeof book?.id === 'string' &&
    typeof book.title === 'string' &&
    !!book.own &&
    Array.isArray(book.own.plan) &&
    Array.isArray(book.names) &&
    Array.isArray(book.chapters) &&
    book.chapters.length > 0 &&
    book.chapters.every(
      (c) =>
        Number.isInteger(c?.n) &&
        Array.isArray(c.pages) &&
        Array.isArray(c.songs) &&
        c.pages.every((p) => readable(p as unknown as UserText)),
    )
  );
}
