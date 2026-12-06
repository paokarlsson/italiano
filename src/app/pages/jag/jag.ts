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
import { DriveService } from '../../core/drive.service';
import { GeminiService } from '../../core/gemini.service';
import { LeggiService } from '../../core/leggi.service';
import { level, LEVELS } from '../../core/levels';
import { RIPASSO_MAX } from '../../core/ripasso';
import { VoiceService } from '../../core/voice.service';
import { StatsService } from '../../core/stats.service';
import { StorageService } from '../../core/storage.service';
import { ToastService } from '../../core/toast.service';
import { relTime, trendStr } from '../../core/utils';
import { StatRow } from '../../models/quiz.models';

const WEAK = 0.6;
const STRONG = 0.85;

/**
 * Jag — det appen vet om läsaren: nivån, hur mycket som läses på egen hand, och det som
 * skaver, med en väg till rätt övning. Härifrån nås inställningarna och biblioteket.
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
  private readonly drive = inject(DriveService);

  protected readonly levelCount = LEVELS.length;
  protected readonly steps = Array.from({ length: LEVELS.length }, (_, i) => i + 1);
  protected readonly level = computed(() => level(this.leggi.level()));
  protected readonly own = this.leggi.own;

  /** Lästa texter och ord, omläsningar inte inräknade. */
  protected readonly reading = computed(() => {
    const read = Object.values(this.leggi.progress().texts);
    return { texts: read.length, words: read.reduce((n, r) => n + r.words, 0) };
  });

  /** De öppna orden, och hur många frågor en repetition skulle få. */
  protected readonly open = computed(() => {
    const words = this.leggi.openWords();
    return {
      words: words.slice(0, 6),
      count: words.length,
      ripasso: Math.min(
        RIPASSO_MAX,
        words.length + Math.min(2, this.statsService.weakTags().length),
      ),
    };
  });

  /** Vad som går att göra i biblioteket, med servern och den inloggning som finns. */
  protected readonly library = computed(() => {
    const can = [
      this.voice.viaBackend() && 'läs in ljud',
      this.gemini.canDraw() && 'rita omslag',
      this.drive.connected() && 'publicera',
    ].filter((x): x is string => !!x);
    if (!can.length) return 'Ljud och böcker som andra har publicerat';
    return can.length > 1 ? `${can.slice(0, -1).join(', ')} och ${can.at(-1)}` : can[0];
  });

  private readonly statsService = inject(StatsService);
  private readonly storage = inject(StorageService);
  private readonly toast = inject(ToastService);
  private readonly exportBox = viewChild<ElementRef<HTMLTextAreaElement>>('exportBox');

  protected readonly rows = computed<StatRow[]>(() => {
    this.statsService.stats();
    return this.statsService.rows();
  });

  protected readonly sections = computed(() => {
    const rows = this.rows();
    return [
      { title: 'Behöver jobb', rows: rows.filter((r) => r.acc < WEAK) },
      { title: 'På gång', rows: rows.filter((r) => r.acc >= WEAK && r.acc < STRONG) },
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
