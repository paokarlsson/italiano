/**
 * Nivåerna en text kan ligga på. De följer ordningen i de inbyggda texterna, och varje
 * nivå bygger på de föregående. `scope` är det som sägs till Claude när en text beställs.
 */
export interface Level {
  n: number;
  label: string;
  scope: string;
  /** Flest ord en mening får ha. */
  maxWords: number;
}

export const LEVELS: readonly Level[] = [
  {
    n: 1,
    label: 'è och ha',
    scope: 'Presens av essere och avere, artiklar, enkla adjektiv. Inga andra tempus.',
    maxWords: 8,
  },
  {
    n: 2,
    label: 'presens',
    scope:
      "Presens av regelbundna verb, c'è och ci sono, många kognater (-zione, -tà, -ale, -ico).",
    maxWords: 9,
  },
  {
    n: 3,
    label: 'reflexiva och pronomen',
    scope: 'Reflexiva verb, piacere, objektspronomen (lo, la, mi, ti, ci), oregelbundet presens.',
    maxWords: 11,
  },
  {
    n: 4,
    label: 'dåtid: perfekt',
    scope: 'Passato prossimo med avere och essere, regelbundna och vanliga oregelbundna particip.',
    maxWords: 12,
  },
  {
    n: 5,
    label: 'dåtid: imperfekt',
    scope: 'Imperfetto, imperfetto mot passato prossimo, stare + gerundio.',
    maxWords: 12,
  },
  {
    n: 6,
    label: 'framtid och artighet',
    scope: 'Futurum, konditionalis (vorrei, potresti), ci och ne.',
    maxWords: 14,
  },
  {
    n: 7,
    label: 'fri text',
    scope: 'Fri text på A2–B1: längre meningar, bisatser med che, relativsatser, alla tempus ovan.',
    maxWords: 18,
  },
];

export const MIN_LEVEL = 1;
/**
 * De första stegen, där nästan alla ord är nya. Här räknas det lästa i ord i stället för i
 * andel på egen hand, och repetitionen frågar på ordet självt i stället för på mönstret.
 */
export const WORDS_FIRST = 2;
export const MAX_LEVEL = LEVELS.length;

/** Över det här lästes texten för lätt, under det andra för tungt — andel på egen hand. */
const TOO_EASY = 97;
const TOO_HARD = 85;

export function level(n: number): Level {
  return LEVELS[Math.min(MAX_LEVEL, Math.max(MIN_LEVEL, Math.round(n))) - 1];
}

/**
 * Trögheten: nivån flyttas på snittet av de senaste läsningarna, inte på en enda text.
 * Snittet räknas på högst `TREND_WINDOW` första läsningar sedan nivån senast ändrades, och
 * först när det finns minst `TREND_MIN` av dem.
 */
export const TREND_WINDOW = 4;
export const TREND_MIN = 2;

/** Vart nivån ska röra sig efter en läsning: ett steg upp, ett ned eller stilla. */
export function levelShift(own: number): -1 | 0 | 1 {
  if (own >= TOO_EASY) return 1;
  if (own < TOO_HARD) return -1;
  return 0;
}

/**
 * Vart nivån ska röra sig efter de senaste läsningarna: snittet av andelen på egen hand.
 * Med färre än `TREND_MIN` läsningar står den stilla.
 */
export function trendShift(recent: readonly number[]): -1 | 0 | 1 {
  if (recent.length < TREND_MIN) return 0;
  return levelShift(recent.reduce((a, b) => a + b, 0) / recent.length);
}

/** Hur en bok eller kurs passar läsaren: lagom, lite över, eller för svår än. */
export type Fit = 'ok' | 'stretch' | 'hard';

/** Passformen för något som börjar på nivån `start`, för en läsare på nivån `at`. */
export function fit(start: number, at: number): Fit {
  if (start <= at) return 'ok';
  return start === at + 1 ? 'stretch' : 'hard';
}

/**
 * Vad Trappan är, för den som ser namnet första gången. `levels` är stegen texterna ligger
 * på, en per text: lika många på varje steg ger «7 steg med 3 korta texter på varje».
 */
export function trappanAbout(levels: readonly number[]): string {
  const top = Math.max(1, ...levels);
  const per = levels.filter((l) => l === top).length;
  const even = Array.from({ length: top }, (_, i) => i + 1).every(
    (step) => levels.filter((l) => l === step).length === per,
  );
  const shape =
    even && per > 1
      ? `Trappan har ${top} steg med ${per} korta texter på varje.`
      : `Trappan är ${levels.length} korta texter från steg 1 till ${top}.`;
  return (
    `${shape} Varje text lär dig en sak i grammatiken, i den ordning du behöver dem. Du ` +
    'kliver upp ett steg när stegets texter är lästa. Går det tungt vilar Trappan en stund, ' +
    'och när den är läst skriver Claude nya texter på ditt steg.'
  );
}

/** Passformen i ord, som den står i märket. */
export const FIT_LABEL: Record<Fit, string> = {
  ok: 'lagom för dig',
  stretch: 'lite över ditt steg',
  hard: 'för svår än',
};

/** Ett nivåspann som det visas: «Steg 2» eller «Steg 1–3». */
export function spanLabel([lo, hi]: readonly [number, number]): string {
  return lo === hi ? `Steg ${lo}` : `Steg ${lo}–${hi}`;
}
