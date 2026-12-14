import { WordState } from '../models/leggi.models';

/**
 * Repetition med mellanrum för de uppslagna orden.
 *
 * Ett ord som slås upp i en text läggs i ruta 0 och är dags att repetera direkt. Varje rätt
 * svar i Ripasso flyttar det en ruta upp och skjuter nästa fråga längre fram; efter ett rätt
 * svar i den sista rutan sitter ordet. Ett fel svar lägger det tillbaka i ruta 0, och det
 * kommer tillbaka om en stund. Läses ordet i en text utan uppslag sitter det direkt.
 *
 * Ett ord som har väntat för länge efter att det blev dags räknas som troligen bortglömt.
 * Det står inte bland det som ska repeteras och frågas inte, så att listan inte svämmar
 * över. Det kommer tillbaka när det läggs in igen: när läsaren slår upp det i en text, eller
 * när Claude väver in det i en ny.
 */

const MINUTE = 60_000;
export const DAY = 24 * 60 * MINUTE;

/** Hur länge ordet vilar i varje ruta innan det är dags: ruta 0 direkt, ruta 4 drygt två veckor. */
export const WAIT = [0, 1, 3, 7, 16].map((days) => days * DAY);

/**
 * Hur länge ordet står kvar efter att det blev dags, per ruta, innan det räknas som troligen
 * bortglömt. Ett ord som bara slogs upp en gång är borta efter några dagar; ett som har suttit
 * flera gånger håller längre.
 */
export const WINDOW = [4, 4, 9, 21, 48].map((days) => days * DAY);

/** Efter ett fel svar: ordet kommer tillbaka om en stund, inte i samma runda. */
export const RETRY = 10 * MINUTE;

/** Väntar på sin tid, är dags att repetera, eller är troligen bortglömt. */
export type Phase = 'waiting' | 'due' | 'faded';

/** Var ett öppet ord står just nu — null för ett ord som inte är öppet. */
export function phase(word: WordState, now: number): Phase | null {
  if (!word.open) return null;
  // Ett öppet ord utan tid gick inte att datera: det slogs upp för länge sedan.
  if (word.due === undefined) return 'faded';
  if (now < word.due) return 'waiting';
  return now - word.due < WINDOW[word.box ?? 0] ? 'due' : 'faded';
}

/**
 * Hur nära ordet är att glömmas: 0 när det just blev dags, nära 1 strax innan det räknas
 * som bortglömt. Det som håller på att försvinna repeteras först.
 */
export function urgency(word: WordState, now: number): number {
  if (word.due === undefined) return 1;
  return (now - word.due) / WINDOW[word.box ?? 0];
}

/** Ordet slogs upp i en text: ruta 0, dags att repetera direkt. */
export function lookedUp(word: WordState, now: number): WordState {
  return { ...word, open: true, box: 0, due: now, lookedAt: now };
}

/** Så lång tid det tar för ett uppslag att väga hälften så mycket i förslagen på Öva. */
export const LOOKUP_HALF_LIFE = 14 * DAY;

/**
 * Hur mycket ett uppslag väger nu: fullt när det är nytt, hälften efter två veckor och så
 * vidare. Uppslag utan tid är gjorda innan tiden sparades och räknas som en månad gamla.
 */
export function lookupFade(lookedAt: number | undefined, now: number): number {
  const age = lookedAt === undefined ? 2 * LOOKUP_HALF_LIFE : Math.max(0, now - lookedAt);
  return Math.pow(0.5, age / LOOKUP_HALF_LIFE);
}

/** Ordet efter ett svar i repetitionen. */
export function answered(word: WordState, right: boolean, now: number): WordState {
  if (!right) return { ...word, open: true, box: 0, due: now + RETRY };
  const box = (word.box ?? 0) + 1;
  if (box >= WAIT.length) return { ...word, open: false };
  return { ...word, open: true, box, due: now + WAIT[box] };
}

/** När något är dags, i ord: «om en stund», «senare i dag», «i morgon», «om 3 dagar». */
export function whenLabel(due: number, now: number): string {
  const day = (t: number) => {
    const d = new Date(t);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  };
  const days = Math.round((day(due) - day(now)) / DAY);
  if (days <= 0) return due - now < 60 * MINUTE ? 'om en stund' : 'senare i dag';
  if (days === 1) return 'i morgon';
  return `om ${days} dagar`;
}
