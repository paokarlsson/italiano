import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { answerPrompt } from '../../core/ai-explain';
import { AudioService } from '../../core/audio.service';
import { DataService } from '../../core/data.service';
import { LeggiService } from '../../core/leggi.service';
import { buildRipasso, RipassoItem } from '../../core/ripasso';
import { listenParts } from '../../core/speech';
import { StatsService } from '../../core/stats.service';
import { mdBold } from '../../core/utils';
import { McQuestion, TfQuestion } from '../../models/quiz.models';
import { HintLadder } from '../../shared/hint-ladder';
import { Perche } from '../../shared/perche';
import { Topbar } from '../../shared/topbar';
import { McQuestionComponent } from '../quiz/mc-question';
import { TfQuestionComponent } from '../quiz/tf-question';

/** En kort repetition, vald efter det som slagits upp och det som går trögt i gymmet. */
@Component({
  selector: 'app-ripasso',
  imports: [RouterLink, Topbar, Perche, HintLadder, McQuestionComponent, TfQuestionComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './ripasso.html',
})
export class Ripasso {
  private readonly data = inject(DataService);
  private readonly leggi = inject(LeggiService);
  private readonly stats = inject(StatsService);
  protected readonly audio = inject(AudioService);

  /** Rundan väljs en gång — den ska inte bytas ut när ett ord stängs mitt i. */
  protected readonly items: RipassoItem[] = buildRipasso({
    // Bara det som är dags, det som håller på att glömmas först — se core/repeat.ts.
    open: this.leggi.wordDetails(this.leggi.dueWords()),
    pillars: this.data.pillars(),
    lexicon: this.leggi.lexicon(),
    weak: this.stats.weakTags(),
    level: this.leggi.level(),
  });

  protected readonly pos = signal(0);
  protected readonly answered = signal<boolean | null>(null);
  /** Frågan till Claude om läsaren vill veta varför. */
  protected readonly why = signal<string | null>(null);
  /** Alternativet som valdes på den aktuella flervalsfrågan. */
  private picked: string | null = null;
  protected readonly results = signal<boolean[]>([]);

  protected readonly current = computed<RipassoItem | null>(() => this.items[this.pos()] ?? null);
  protected readonly done = computed(() => this.pos() >= this.items.length);
  protected readonly correct = computed(() => this.results().filter(Boolean).length);
  protected readonly isLast = computed(() => this.pos() === this.items.length - 1);
  /** Orden som inte satt — de kommer tillbaka om en stund. */
  protected readonly stillOpen = computed(() =>
    this.items.flatMap((item, i) =>
      item.wordKey && this.results()[i] === false ? [item.wordKey] : [],
    ),
  );
  protected readonly nextText = this.leggi.next;

  /** Ordet och exempelmeningen att lyssna på, när frågan kommer ur gymmets ordfrågor. */
  protected readonly listen = computed(() => {
    const q = this.current()?.question;
    return q?.type === 'mc' ? listenParts(q) : null;
  });

  /** Meningen i frågan att lyssna på — bara om hela den finns inläst eller går att läsa in. */
  protected readonly sound = computed(() => {
    const sound = this.current()?.sound;
    return sound?.length && sound.every((p) => this.audio.can(p)) ? sound : null;
  });
  /** Sant medan meningen hämtas eller spelas. */
  protected readonly speaking = computed(
    () => this.audio.loading() || this.audio.playing()?.mark === 'ripasso',
  );

  protected readonly bold = mdBold;
  protected asMc = (item: RipassoItem) => item.question as McQuestion;
  protected asTf = (item: RipassoItem) => item.question as TfQuestion;

  constructor() {
    // Inget att repetera (t.ex. direktlänk hit) — tillbaka till startsidan.
    if (!this.items.length) void inject(Router).navigate(['/'], { replaceUrl: true });
    inject(DestroyRef).onDestroy(() => this.audio.stop());
  }

  /** Spelar meningen i frågan, eller tystar den om den redan hörs. */
  protected toggleSound(): void {
    const sound = this.sound();
    if (!sound) return;
    if (this.speaking()) {
      this.audio.stop();
      return;
    }
    void this.audio.play(sound.map((p) => ({ ...p, mark: 'ripasso' })));
  }

  protected onAnswer(isCorrect: boolean): void {
    const item = this.current();
    if (!item || this.answered() !== null) return;
    const deck = this.data.deck(item.question.statKey.split('::')[0]);
    this.why.set(
      answerPrompt({ question: item.question, picked: this.picked, correct: isCorrect, deck }),
    );
    this.answered.set(isCorrect);
    this.results.update((r) => [...r, isCorrect]);
    if (item.question.statKey) this.stats.recordAnswer(item.question.statKey, isCorrect);
    if (item.wordKey) this.leggi.answer(item.wordKey, isCorrect);
  }

  protected onPicked(option: string): void {
    this.picked = option;
  }

  protected next(): void {
    this.audio.stop();
    this.picked = null;
    this.why.set(null);
    this.answered.set(null);
    this.pos.update((p) => p + 1);
  }
}
