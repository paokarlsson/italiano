import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { buildAIReport } from '../../core/ai-report';
import { DataService } from '../../core/data.service';
import { FullscreenService } from '../../core/fullscreen.service';
import { courseProgress, Part, StepProgress } from '../../core/kurs';
import { GeminiService } from '../../core/gemini.service';
import { LeggiService } from '../../core/leggi.service';
import { level, LEVELS, WORDS_FIRST } from '../../core/levels';
import { VoiceService } from '../../core/voice.service';
import { StatsService } from '../../core/stats.service';
import { StorageService } from '../../core/storage.service';
import { ToastService } from '../../core/toast.service';
import { relTime, trendStr } from '../../core/utils';
import { StatRow } from '../../models/quiz.models';

const WEAK = 0.6;
const STRONG = 0.85;

/**
 * Jag — det appen vet om läsaren: steget, hur mycket som läses på egen hand, och det som
 * är på väg att sitta, med en väg till rätt övning. Härifrån nås inställningarna och biblioteket.
 */
@Component({
  selector: 'app-jag',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './jag.html',
})
export class Jag {
  private readonly leggi = inject(LeggiService);
  private readonly voice = inject(VoiceService);
  private readonly gemini = inject(GeminiService);
  protected readonly fullscreen = inject(FullscreenService);

  protected readonly levelCount = LEVELS.length;
  protected readonly steps = Array.from({ length: LEVELS.length }, (_, i) => i + 1);
  protected readonly level = computed(() => level(this.leggi.standing()));
  protected readonly own = this.leggi.own;
  /**
   * På de första stegen leder sidan med hur mycket som är läst. Där är andelen på egen hand
   * låg för alla, och som stor siffra läses den som ett betyg.
   */
  protected readonly wordsFirst = computed(() => this.leggi.level() <= WORDS_FIRST);

  /** Lästa texter och ord, omläsningar inte inräknade. Se `LeggiService.reading`. */
  protected readonly reading = this.leggi.reading;
  /** Alla ord du har läst, varje ord en gång. Se sidan Dina ord. */
  protected readonly vocabulary = this.leggi.vocabulary;

  /**
   * Om läsaren har några uppslagna ord alls. Repetitionen själv nås från kortet på Läs —
   * här styr det bara om sidan ska visa sin tomma text.
   */
  protected readonly open = computed(() => {
    const r = this.leggi.repetition();
    return { any: r.due.length + r.waiting.length + r.faded.length > 0 };
  });

  /** Vad som går att göra i biblioteket, med servern som finns. */
  protected readonly library = computed(() => {
    const can = [
      this.voice.viaBackend() && 'läs in ljud',
      this.gemini.canDraw() && 'rita omslag',
    ].filter((x): x is string => !!x);
    if (!can.length) return 'Ljudet och omslagen i den här webbläsaren';
    return can.length > 1 ? `${can.slice(0, -1).join(', ')} och ${can.at(-1)}` : can[0];
  });

  private readonly data = inject(DataService);

  /**
   * Hur långt kursen är klarad: per steg och för hela — se core/kurs.ts. Egna texter och
   * böcker räknas inte; de är extra.
   */
  protected readonly course = computed(() => {
    const units = this.leggi.courseUnits();
    const progress = this.leggi.progress();
    return courseProgress({
      ...units,
      read: progress.texts,
      words: progress.words,
      decks: this.data.pillars().flatMap((p) => p.decks),
      items: this.statsService.stats().items ?? {},
      start: this.leggi.start(),
    });
  });
  protected readonly stepLabel = (n: number) => level(n).label;

  /**
   * Vad som är kvar att göra på ett steg, del för del, med en länk dit: nästa text att
   * läsa, nästa mazzo med frågor kvar, och orden som är dags att repetera. En klar del har
   * ingen länk.
   */
  protected readonly todo = computed(() => {
    const due = new Set(this.leggi.repetition().due);
    return new Map(
      this.course().steps.map((s: StepProgress) => {
        const text = s.nextRead ? this.leggi.text(s.nextRead) : null;
        const deck = s.nextDeck ? this.data.deck(s.nextDeck) : null;
        const dueHere = s.openWords.filter((k) => due.has(k)).length;
        const waiting = s.openWords.length - dueHere;
        return [
          s.step,
          {
            read: text ? { label: `Läs «${text.title}»`, link: ['/leggi', text.id] } : null,
            drill: deck ? { label: `Öva ${deck.title}`, link: ['/deck', deck.deckId] } : null,
            words: dueHere ? { label: `Repetera ${dueHere} ord`, link: ['/ripasso'] } : null,
            waiting: !dueHere && waiting ? `${waiting} ord väntar på repetition` : null,
          },
        ] as const;
      }),
    );
  });
  protected readonly part = (p: Part) => `${p.done} av ${p.of}`;

  private readonly statsService = inject(StatsService);
  private readonly storage = inject(StorageService);
  private readonly toast = inject(ToastService);
  private readonly exportBox = viewChild<ElementRef<HTMLTextAreaElement>>('exportBox');

  protected readonly rows = computed<StatRow[]>(() => {
    this.statsService.stats();
    return this.statsService.rows();
  });

  /**
   * På gång står före Behöver jobb: det som snart sitter är det som lönar sig att öva nu.
   * Inom varje grupp står det som är närmast att sitta först: några rätt till och det flyttar
   * upp. Vid lika andel går det med flest försök före — där är siffran säkrast. Ett enda fel
   * (0 av 1) hamnar då sist, där det hör hemma tills det finns mer att gå på.
   */
  protected readonly sections = computed(() => {
    const rows = [...this.rows()].sort((a, b) => b.acc - a.acc || b.attempts - a.attempts);
    return [
      { title: 'På gång', rows: rows.filter((r) => r.acc >= WEAK && r.acc < STRONG) },
      { title: 'Behöver jobb', rows: rows.filter((r) => r.acc < WEAK) },
    ].filter((s) => s.rows.length);
  });

  /** Det som sitter — hopfällt, för den som vill se det. */
  protected readonly settled = computed(() => this.rows().filter((r) => r.acc >= STRONG));

  protected readonly storageNote = computed(() => {
    switch (this.storage.currentMode()) {
      case 'claude':
        return null;
      case 'local':
        return null;
      default:
        return (
          'Sparas bara i minnet (försvinner vid omladdning) — ' +
          'använd exporten nedan för att spara en kopia.'
        );
    }
  });

  protected readonly exportText = signal<string | null>(null);

  protected readonly pct = (acc: number) => Math.round(acc * 100);
  protected readonly pctClass = (acc: number) =>
    acc < WEAK ? 'weak' : acc < STRONG ? 'mid' : 'strong';
  protected readonly barColor = (acc: number) =>
    acc < WEAK ? 'var(--brick)' : acc < STRONG ? 'var(--gold)' : 'var(--verde)';
  protected readonly trend = trendStr;
  protected readonly seen = relTime;

  protected async copyForAI(): Promise<void> {
    const text = buildAIReport(this.rows());
    this.exportText.set(text);
    try {
      await navigator.clipboard.writeText(text);
      this.toast.show('Kopierat — klistra in i valfri AI');
    } catch {
      this.exportBox()?.nativeElement.select();
      this.toast.show('Kunde inte kopiera automatiskt — markera texten nedan och kopiera själv');
    }
  }
}
