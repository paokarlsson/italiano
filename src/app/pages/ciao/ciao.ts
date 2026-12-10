import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { LeggiService } from '../../core/leggi.service';
import { MAX_LEVEL, trappanAbout } from '../../core/levels';
import {
  bandsOf,
  Card,
  drawWordCard,
  IconName,
  isDone,
  levelOf,
  MAX_WORD_CARDS,
  PERSON_CARDS,
  Placement,
  resultOf,
  rulesUsed,
  START_CARD,
  startStaircase,
  stepStaircase,
  Swipe,
  WordAnswer,
  WORDS_PER_PERSON,
} from '../../core/placement';
import { PlacementService } from '../../core/placement.service';
import { SwipeCard } from '../../shared/swipe-card';

/** Ikonerna på personkorten — enkla linjer, ritade i kortets cirkel. */
const ICONS: Record<IconName, string[]> = {
  chat: [
    'M4 5h11a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H9l-4 3v-3H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z',
    'M19 9h1a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-1v3l-3-3h-3',
  ],
  pot: [
    'M3 11h18',
    'M5 11v6a3 3 0 0 0 3 3h8a3 3 0 0 0 3-3v-6',
    'M1.5 11h2M20.5 11h2',
    'M9 7c0-1.5 1-2 1-3.5M13 7c0-1.5 1-2 1-3.5',
  ],
  sun: [
    'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
    'M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  ],
  plane: ['M2 16l20-6-20-6 4 6-4 6z', 'M6 10h8'],
  music: [
    'M9 18V5l12-2v13',
    'M6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    'M18 19a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  ],
  fork: [
    'M7 2v9a2 2 0 0 0 2 2v9',
    'M4 2v6a3 3 0 0 0 3 3',
    'M10 2v6a3 3 0 0 1-3 3',
    'M17 22V2c-2 2-3 5-3 9h3',
  ],
  book: ['M4 4h6a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4z', 'M20 4h-6a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h6z'],
  globe: [
    'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z',
    'M2 12h20',
    'M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20z',
  ],
};

/**
 * Första mötet: en hög kort som sveps sant, falskt eller vet inte. Italienska ord-kort
 * hittar nivån, svenska personkort lär appen känna personen — och sist kommer resultatet.
 */
@Component({
  selector: 'app-ciao',
  imports: [RouterLink, SwipeCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './ciao.html',
})
export class Ciao {
  private readonly placementService = inject(PlacementService);
  private readonly leggi = inject(LeggiService);
  private readonly router = inject(Router);

  protected readonly icons = ICONS;
  protected readonly steps = Array.from({ length: MAX_LEVEL }, (_, i) => i + 1);

  private readonly bank = this.placementService.bank();
  private readonly bands = bandsOf(this.bank);
  private stair = startStaircase(this.bands);
  private readonly used = new Set<string>();
  private readonly words: WordAnswer[] = [];
  private readonly person: Record<string, Swipe> = {};
  private personIndex = 0;
  private sincePerson = 0;
  private shownAt = performance.now();

  protected readonly card = signal<Card>(START_CARD);
  /** Kortet som en lista — ett nytt kort blir ett nytt element, som börjar orört. */
  protected readonly deck = computed(() => [this.card()]);
  protected readonly started = signal(false);
  /** Välkomstsidan före korten — bara för den som inte har läst något än. */
  protected readonly welcome = signal(this.leggi.reads() === 0);
  /** Vad Trappan är, under den första texten. */
  protected readonly trappan = computed(() => {
    const texts = this.leggi.texts();
    return trappanAbout(texts.length, Math.max(1, ...texts.map((t) => t.level ?? 1)));
  });
  protected readonly wordCount = signal(0);
  protected readonly result = signal<Placement | null>(null);
  /** Om förklaringen under personkortet är utfälld. */
  protected readonly why = signal(false);

  protected readonly progress = computed(() =>
    Math.min(100, Math.round((this.wordCount() / MAX_WORD_CARDS) * 100)),
  );

  /** Reglerna läsaren såg igenom, var och en med orden som visade det. */
  protected readonly rules = computed(() => {
    const p = this.result();
    if (!p) return [];
    return rulesUsed(p).map((rule) => ({
      rule,
      examples: [
        ...new Set(
          p.words.filter((w) => w.rule === rule && w.result === 'right').map((w) => w.form),
        ),
      ].slice(0, 3),
    }));
  });
  /** Det första att läsa efter högen. */
  protected readonly first = computed(() => (this.result() ? this.leggi.next() : null));
  /** «5 meningar · ungefär en minut» — hur lång den första texten är. */
  protected readonly firstMeta = computed(() => {
    const t = this.first();
    if (!t) return '';
    const n = t.sentences.length;
    const words = t.sentences.reduce((sum, s) => sum + s.it.split(/\s+/).length, 0);
    // En nybörjare läser ungefär 40 ord i minuten med uppslag.
    const min = Math.max(1, Math.round(words / 40));
    return `${n} ${n === 1 ? 'mening' : 'meningar'} · ungefär ${min === 1 ? 'en minut' : min + ' minuter'}`;
  });

  protected label(c: Card): string {
    return c.kind === 'word' ? `${c.word.form} = ${c.shown}` : c.text;
  }

  protected onSwipe(dir: Swipe): void {
    const c = this.card();
    const ms = Math.round(performance.now() - this.shownAt);
    if (c.kind === 'person') {
      this.person[c.id] = dir;
      if (c.id === START_CARD.id) this.started.set(true);
    } else {
      const result = resultOf(c, dir);
      this.words.push({
        form: c.word.form,
        band: c.word.band,
        ...(c.word.rule ? { rule: c.word.rule } : {}),
        shown: c.shown,
        truth: c.truth,
        swipe: dir,
        result,
        ms,
      });
      this.stair = stepStaircase(this.stair, result, this.bands);
      this.wordCount.update((n) => n + 1);
      this.sincePerson += 1;
      if (isDone(this.stair, this.wordCount())) return this.finish();
    }
    const next = this.nextCard(c);
    if (!next) return this.finish();
    this.card.set(next);
    this.why.set(false);
    this.shownAt = performance.now();
  }

  /** Stänger högen utan resultat — startsidan tar över. */
  protected close(): void {
    this.placementService.skip();
    void this.router.navigateByUrl('/');
  }

  private nextCard(prev: Card): Card | null {
    if (prev.kind === 'word' && this.sincePerson >= WORDS_PER_PERSON) {
      const person = PERSON_CARDS[this.personIndex];
      if (person) {
        this.personIndex += 1;
        this.sincePerson = 0;
        return person;
      }
    }
    const word = drawWordCard(this.bank, this.stair.band, this.used);
    if (word) this.used.add(word.word.form);
    return word;
  }

  private finish(): void {
    const p: Placement = {
      at: Date.now(),
      level: levelOf(this.stair),
      words: this.words,
      person: this.person,
    };
    this.placementService.save(p);
    this.result.set(p);
  }
}
