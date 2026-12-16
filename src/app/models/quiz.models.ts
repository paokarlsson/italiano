import { Voice } from './leggi.models';

/** Datamodellen bakom app-data.json — fyra pelare, 66 mazzi, ~1 000 frågor. */

export type QuestionType = 'mc' | 'tf' | 'match';

interface QuestionBase {
  /** Ämnestagg, t.ex. «non» eller «mean» — grupperar frågor i statistiken. */
  tag: string;
  /** Unik nyckel per fråga i mazzot, används för att inte ställa samma fråga två gånger. */
  _k: string;
  /** Nyckel som statistiken förs på: `<deckId>::<tag>`. */
  statKey: string;
  /** Sant på frågor som Claude skrivit till när mazzot tog slut — se core/ai-deck.ts. */
  ai?: boolean;
}

export interface McQuestion extends QuestionBase {
  type: 'mc';
  q: string;
  options: string[];
  answer: string;
  explain: string;
  kind?: string;
  /**
   * Ledtrådar som visas en i taget före svaret: en svensk mening med formen i
   * **fetstil**, sedan en italiensk mening där ordet är bytt mot `___`.
   * På ordfrågor med `listen` är det omvänt: först en italiensk mening med ordet i
   * **fetstil**, sedan en annan, svensk mening där betydelsen är bytt mot `___`.
   */
  hints?: string[];
  /** Det som fyller luckan när frågan är besvarad, när det inte är svaret självt («vill» för «vilja»). */
  gap?: string;
  /** Ordfrågor: ordet och den italienska ledtråden går att lyssna på, var och en med sin röst. */
  listen?: Listen;
}

/** Vad som läses upp i en ordfråga, och med vilken röst — ibland den kvinnliga, ibland den manliga. */
export interface Listen {
  /** Ordet som frågan gäller, som det sägs. */
  word: string;
  wordVoice: Voice;
  /** Rösten som läser den italienska meningen i första ledtråden. */
  sentenceVoice: Voice;
}

export interface TfQuestion extends QuestionBase {
  type: 'tf';
  q: string;
  answer: boolean;
  explain: string;
  /** Ledtrådar som visas en i taget före svaret — se McQuestion.hints. */
  hints?: string[];
}

export interface MatchQuestion extends QuestionBase {
  type: 'match';
  instr: string;
  pairs: [string, string][];
}

export type Question = McQuestion | TfQuestion | MatchQuestion;

/** En fråga i den aktuella rundans kö. `_retry` sätts på repetitioner. */
export type QueuedQuestion = Question & { _retry?: boolean };

export interface Deck {
  deckId: string;
  title: string;
  hint: string;
  pool: Question[];
}

export interface Pillar {
  pillarId: string;
  pillarTitle: string;
  decks: Deck[];
}

export interface StatMeta {
  deckId: string;
  deckTitle: string;
  pillarId: string;
  pillarTitle: string;
  /** Den interna taggnyckeln, t.ex. «sap-con». */
  tag: string;
  /** Taggen i läsbar form, t.ex. «sapere eller conoscere». */
  tagLabel: string;
}

export interface TagStat {
  attempts: number;
  correct: number;
  last5: boolean[];
  lastSeen: number | null;
}

/** Hur det har gått med en enskild fråga — underlag till vilka frågor en runda tar med. */
export interface ItemStat {
  seen: number;
  /** Rätt i rad sedan senaste felet. */
  streak: number;
  /** Sant när frågan har missats någon gång. */
  missed: boolean;
  lastSeen: number;
  /** Antal olika dagar frågan har besvarats rätt — se core/kurs.ts. Saknas i äldre data. */
  rightDays?: number;
  /** Dagen frågan senast besvarades rätt, «ÅÅÅÅ-MM-DD» i läsarens tidszon. */
  lastRightDay?: string;
  /**
   * Sant när de rätta svaren sedan senaste felet alla kom efter en ledtråd — då sitter
   * frågan inte än. Saknas i äldre data, och då räknas svaret som utan ledtråd.
   */
  hinted?: boolean;
}

export interface StatsData {
  tags: Record<string, TagStat>;
  deckDone: Record<string, boolean>;
  /** Per mazzo och fråga (`_k`). Saknas i äldre sparad data. */
  items?: Record<string, Record<string, ItemStat>>;
}

/** En rad i statistikvyn — en tagg med träffsäkerhet och trend. */
export interface StatRow extends StatMeta, TagStat {
  key: string;
  acc: number;
}
