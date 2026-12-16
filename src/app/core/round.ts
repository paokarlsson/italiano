import { ItemStat, Question } from '../models/quiz.models';
import { itemDone } from './kurs';
import { shuffle } from './utils';

/**
 * Vilka frågor en runda tar med. Tre slags frågor finns i ett mazzo:
 *
 * - **missade**: frågor som gått fel och ännu inte suttit två gånger i rad. De kommer först,
 *   så att det man missar får chansen att fastna.
 * - **nya**: frågor som aldrig ställts. De tas i den ordning de står i mazzot, där de
 *   vanligaste och enklaste står först, och bara några få per runda.
 * - **kända**: frågor som gått rätt. De som var längst sedan fyller ut rundan.
 *
 * Räcker det inte till fylls rundan på med fler missade och sedan fler nya.
 */

/** Så många rätt i rad en missad fråga behöver för att räknas som känd igen. */
export const LEARNED_STREAK = 2;
/** Så många nya frågor en runda tar med när det redan finns annat att öva på. */
export const NEW_PER_ROUND = 3;

export function isLearning(s: ItemStat | undefined): boolean {
  return !!s && s.missed && s.streak < LEARNED_STREAK;
}

export function buildRound<Q extends Question>(
  pool: readonly Q[],
  items: Readonly<Record<string, ItemStat>>,
  n: number,
): Q[] {
  n = Math.min(n, pool.length);
  const learning = shuffle(pool.filter((q) => isLearning(items[q._k])));
  const fresh = pool.filter((q) => !items[q._k]);
  const known = pool
    .filter((q) => items[q._k] && !isLearning(items[q._k]))
    .sort((a, b) => items[a._k].lastSeen - items[b._k].lastSeen);

  const picked: Q[] = [];
  const take = (from: Q[], max: number) => {
    while (picked.length < n && max-- > 0 && from.length) picked.push(from.shift()!);
  };
  // Missade får högst halva rundan, så att den inte bara består av sådant som gått fel.
  take(learning, Math.ceil(n / 2));
  take(fresh, NEW_PER_ROUND);
  take(known, n);
  take(learning, n);
  take(fresh, n);
  return shuffle(picked);
}

/**
 * Frågorna i mazzot som inte sitter än — en runda som tar hela resten av mazzot på en gång.
 * Missade först, sedan resten i mazzots ordning. Frågor som Claude har skrivit tas bara med
 * när kortlekens egna är klara, eftersom de inte räknas i kursen.
 */
export function openQuestions<Q extends Question>(
  pool: readonly Q[],
  items: Readonly<Record<string, ItemStat>>,
): Q[] {
  const open = pool.filter((q) => !itemDone(items[q._k]));
  const own = open.filter((q) => !q.ai);
  const left = own.length ? own : open;
  return [
    ...shuffle(left.filter((q) => isLearning(items[q._k]))),
    ...left.filter((q) => !isLearning(items[q._k])),
  ];
}
