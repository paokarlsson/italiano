import { computed, inject, Injectable, signal } from '@angular/core';
import { QueuedQuestion } from '../models/quiz.models';
import { DataService } from './data.service';
import { StatsService } from './stats.service';
import { pillarLabel } from './profile';
import { buildRound, openQuestions } from './round';

/** Så många extra repetitioner en runda kan få — fler i en lång runda, en per sex frågor. */
const MAX_RETRIES = 4;
/** Så många frågor efter den missade som samma fråga kommer tillbaka. */
const RETRY_GAP = 2;
/** Andel rätt som krävs för att ett mazzo ska räknas som klarat. */
const PASS_RATIO = 0.6;

export const ROUND_LENGTHS = [6, 8, 12] as const;

/** Övningsmotorn: bygger rundans kö, räknar poäng och skjuter in repetitioner. */
@Injectable({ providedIn: 'root' })
export class QuizService {
  private readonly data = inject(DataService);
  private readonly stats = inject(StatsService);

  private readonly _deckId = signal<string | null>(null);
  private readonly _desiredCount = signal(8);
  private readonly _queue = signal<QueuedQuestion[]>([]);
  private readonly _pos = signal(-1);
  private readonly _correct = signal(0);
  private readonly _asked = signal(0);
  private readonly _plannedCount = signal(0);
  /** Rundan tar alla frågor i mazzot som inte sitter än. */
  private readonly _all = signal(false);
  /** Mazzot öppnades från kursen under Jag — tillbaka leder dit. */
  private readonly _fromJag = signal(false);

  private retried = new Set<string>();

  readonly deckId = this._deckId.asReadonly();
  readonly desiredCount = this._desiredCount.asReadonly();
  readonly queue = this._queue.asReadonly();
  readonly pos = this._pos.asReadonly();
  readonly correct = this._correct.asReadonly();
  readonly asked = this._asked.asReadonly();
  readonly plannedCount = this._plannedCount.asReadonly();
  readonly all = this._all.asReadonly();
  readonly fromJag = this._fromJag.asReadonly();
  /** Vart tillbaka leder från mazzots sidor: Jag om det öppnades därifrån. */
  readonly backTo = computed(() => (this._fromJag() ? '/jag' : null));
  /** Frågorna i mazzot som inte sitter än. */
  readonly openCount = computed(() => {
    const deck = this.deck();
    this.stats.stats();
    return deck ? openQuestions(deck.pool, this.stats.itemsOf(deck.deckId)).length : 0;
  });

  readonly current = computed<QueuedQuestion | null>(() => this._queue()[this._pos()] ?? null);
  readonly isRetry = computed(() => !!this.current()?._retry);
  readonly isLast = computed(() => this._pos() >= this._queue().length - 1);
  readonly hasRepeats = computed(() => this._asked() > this._plannedCount());
  readonly deck = computed(() => {
    const id = this._deckId();
    // Mazzot byts ut när det byggs på med nya frågor.
    this.data.pillars();
    return id ? (this.data.deck(id) ?? null) : null;
  });
  readonly pillar = computed(() => {
    const id = this._deckId();
    return id ? (this.data.pillarOf(id) ?? null) : null;
  });
  /** Området till rubrikraden: «Il collante · limmet». */
  readonly stepLabel = computed(() => {
    const pillar = this.pillar();
    return pillar ? pillarLabel(pillar.pillarId, pillar.pillarTitle) : '';
  });
  /** Sant när en runda har körts klart och resultatet kan visas. */
  readonly roundOver = computed(
    () => this._queue().length > 0 && this._pos() >= this._queue().length,
  );

  /**
   * Väljer mazzo och nollställer rundan (utan att bygga kön ännu). Från Jag tar rundan
   * som standard alla frågor som inte sitter än, så att mazzot går att klara på en gång.
   */
  selectDeck(deckId: string, fromJag = false): boolean {
    const deck = this.data.deck(deckId);
    if (!deck) return false;
    this._deckId.set(deckId);
    this._fromJag.set(fromJag);
    this._desiredCount.set(Math.min(8, deck.pool.length));
    this._all.set(fromJag && this.openCount() > 0);
    this.resetRound();
    return true;
  }

  setDesiredCount(n: number): void {
    this._desiredCount.set(n);
    this._all.set(false);
  }

  /** Rundan tar alla frågor som inte sitter än. */
  chooseAll(): void {
    this._all.set(true);
  }

  /**
   * Drar rundans frågor ur mazzots pool och startar rundan: först det som missats,
   * några nya och sedan det som var längst sedan — se core/round.ts.
   */
  begin(): void {
    const deck = this.deck();
    if (!deck) return;
    const items = this.stats.itemsOf(deck.deckId);
    const open = this._all() ? openQuestions(deck.pool, items) : [];
    const n = open.length || Math.min(this._desiredCount(), deck.pool.length);
    this.resetRound();
    this._queue.set((open.length ? open : buildRound(deck.pool, items, n)) as QueuedQuestion[]);
    this._plannedCount.set(n);
    this.advance();
  }

  /** Går till nästa fråga. Returnerar false när rundan är slut. */
  advance(): boolean {
    this._pos.update((p) => p + 1);
    const q = this.current();
    if (!q) {
      this.finishRound();
      return false;
    }
    this._asked.update((a) => a + 1);
    return true;
  }

  /**
   * Bokför ett svar på den aktuella frågan.
   * Returnerar true om frågan lades in i kön igen.
   */
  submit(isCorrect: boolean, hinted = false): boolean {
    const q = this.current();
    if (!q) return false;
    if (isCorrect) this._correct.update((c) => c + 1);
    this.stats.recordAnswer(q.statKey, isCorrect);
    const deckId = this._deckId();
    if (deckId) this.stats.recordItem(deckId, q._k, isCorrect, hinted);
    return isCorrect ? false : this.enqueueRetry(q);
  }

  /**
   * Ställer samma fråga igen några frågor senare, så att det man just missade hinner
   * fastna. En fråga kommer tillbaka högst en gång per runda; sitter den inte då heller
   * tar nästa runda upp den.
   */
  private enqueueRetry(q: QueuedQuestion): boolean {
    const max = Math.max(MAX_RETRIES, Math.ceil(this._plannedCount() / 6));
    if (this.retried.has(q._k) || this.retried.size >= max) return false;
    const clone: QueuedQuestion = { ...q, _retry: true };
    this._queue.update((queue) => {
      const next = queue.slice();
      next.splice(Math.min(this._pos() + 1 + RETRY_GAP, next.length), 0, clone);
      return next;
    });
    this.retried.add(q._k);
    return true;
  }

  private finishRound(): void {
    const deckId = this._deckId();
    const asked = this._asked();
    if (deckId && asked && this._correct() / asked >= PASS_RATIO) {
      this.stats.markDeckDone(deckId);
    }
  }

  private resetRound(): void {
    this._queue.set([]);
    this._pos.set(-1);
    this._correct.set(0);
    this._asked.set(0);
    this._plannedCount.set(0);
    this.retried = new Set();
  }
}
