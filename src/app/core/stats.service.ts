import { inject, Injectable, signal } from '@angular/core';
import { Deck, ItemStat, StatRow, StatsData } from '../models/quiz.models';
import { DataService } from './data.service';
import { dayKey } from './kurs';
import { StorageService } from './storage.service';

const STATS_KEY = 'it_companion_stats_v1';
const SAVE_DEBOUNCE_MS = 400;

/** Håller träffsäkerhet per tagg och vilka mazzi som är klarade. */
@Injectable({ providedIn: 'root' })
export class StatsService {
  private readonly storage = inject(StorageService);
  private readonly data = inject(DataService);

  private readonly _stats = signal<StatsData>({ tags: {}, deckDone: {} });
  readonly stats = this._stats.asReadonly();

  private saveTimer: ReturnType<typeof setTimeout> | null = null;

  async load(): Promise<void> {
    const raw = await this.storage.get(STATS_KEY);
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as Partial<StatsData>;
      this._stats.set({
        tags: parsed.tags ?? {},
        deckDone: parsed.deckDone ?? {},
        items: parsed.items ?? {},
      });
    } catch {
      /* trasig data ignoreras */
    }
  }

  recordAnswer(statKey: string, isCorrect: boolean): void {
    this._stats.update((prev) => {
      const s = prev.tags[statKey] ?? { attempts: 0, correct: 0, last5: [], lastSeen: null };
      const last5 = [...s.last5, isCorrect].slice(-5);
      return {
        ...prev,
        tags: {
          ...prev.tags,
          [statKey]: {
            attempts: s.attempts + 1,
            correct: s.correct + (isCorrect ? 1 : 0),
            last5,
            lastSeen: Date.now(),
          },
        },
      };
    });
    this.scheduleSave();
  }

  /** Bokför ett svar på en enskild fråga — se core/round.ts. */
  recordItem(deckId: string, key: string, isCorrect: boolean, hinted = false): void {
    this._stats.update((prev) => {
      const deck = prev.items?.[deckId] ?? {};
      const s: ItemStat = deck[key] ?? { seen: 0, streak: 0, missed: false, lastSeen: 0 };
      const now = Date.now();
      const next: ItemStat = {
        ...s,
        seen: s.seen + 1,
        streak: isCorrect ? s.streak + 1 : 0,
        missed: s.missed || !isCorrect,
        lastSeen: now,
      };
      if (isCorrect) {
        const today = dayKey(now);
        // Äldre data saknar dagarna: ett rätt svar i rad räknas då som en dag, den senaste.
        const last = s.lastRightDay ?? (s.streak > 0 ? dayKey(s.lastSeen) : undefined);
        const days = s.rightDays ?? (s.streak > 0 ? 1 : 0);
        next.rightDays = last === today ? Math.max(1, days) : days + 1;
        next.lastRightDay = today;
        // Ett rätt svar utan ledtråd står sig tills nästa fel, även om ledtråden tas fram senare.
        const cleanBefore = s.streak > 0 && !s.hinted;
        if (hinted && !cleanBefore) next.hinted = true;
        else delete next.hinted;
      }
      return { ...prev, items: { ...prev.items, [deckId]: { ...deck, [key]: next } } };
    });
    this.scheduleSave();
  }

  /** Frågornas historik i ett mazzo. */
  itemsOf(deckId: string): Record<string, ItemStat> {
    return this._stats().items?.[deckId] ?? {};
  }

  markDeckDone(deckId: string): void {
    this._stats.update((prev) => ({ ...prev, deckDone: { ...prev.deckDone, [deckId]: true } }));
    this.scheduleSave();
  }

  isDeckDone(deckId: string): boolean {
    return !!this._stats().deckDone[deckId];
  }

  /** Ett mazzo är «svagt» om någon tagg ligger under 60 % efter minst tre försök. */
  deckHasWeakTag(deck: Deck): boolean {
    const tags = this._stats().tags;
    for (const key of new Set(deck.pool.map((q) => q.statKey))) {
      const s = tags[key];
      if (s && s.attempts >= 3 && s.correct / s.attempts < 0.6) return true;
    }
    return false;
  }

  /** Taggar under 60 % efter minst tre försök, svagast först — underlag till repetitionen. */
  weakTags(): { statKey: string; label: string }[] {
    return this.rows()
      .filter((r) => r.attempts >= 3 && r.acc < 0.6)
      .map((r) => ({ statKey: r.key, label: r.tagLabel }));
  }

  reset(): void {
    this._stats.set({ tags: {}, deckDone: {}, items: {} });
    if (this.saveTimer) clearTimeout(this.saveTimer);
    void this.storage.set(STATS_KEY, JSON.stringify(this._stats()));
  }

  /** Alla övade taggar, svagast först. */
  rows(): StatRow[] {
    const tags = this._stats().tags;
    const rows: StatRow[] = [];
    for (const [key, s] of Object.entries(tags)) {
      const meta = this.data.meta(key);
      if (!meta || !s.attempts) continue;
      rows.push({ key, ...meta, ...s, acc: s.correct / s.attempts });
    }
    rows.sort((a, b) => a.acc - b.acc || b.attempts - a.attempts);
    return rows;
  }

  private scheduleSave(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      void this.storage.set(STATS_KEY, JSON.stringify(this._stats()));
    }, SAVE_DEBOUNCE_MS);
  }
}
