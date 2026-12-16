import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { AudioService } from '../core/audio.service';
import { ListenParts, Part } from '../core/speech';
import { escapeHtml, mdBold } from '../core/utils';

/** Markeringen som ljudet från ledtrådarna spelas under — så att knappen vet att det är dess. */
const MARK = 'hint';

/**
 * Ledtrådar till en fråga, en i taget: först en svensk mening där formen står
 * (**fetstil**), sedan en italiensk mening där ordet är borta (`___`).
 *
 * En ordfråga (`listen`) går åt andra hållet: först en italiensk mening med ordet i
 * **fetstil**, sedan en annan mening på svenska där betydelsen är borta. Ordet går att
 * lyssna på hela tiden, och den italienska meningen så snart den syns.
 *
 * När frågan är besvarad fylls luckan i med svaret (eller med `gap`, när det är en annan
 * form av svaret som passar i meningen). Bara de ledtrådar som öppnades står framme: den
 * som klarade frågan utan dem får dem inte utvecklade, men kan öppna dem efteråt.
 */
@Component({
  selector: 'app-hint-ladder',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (hints().length) {
      <div class="hl">
        @if (word(); as w) {
          <button
            type="button"
            class="hl-say"
            [class.on]="isPlaying(w)"
            title="Uppläst med AI-röst"
            (click)="say(w)"
          >
            {{ isPlaying(w) ? '■ Tyst' : '▶ Lyssna på ordet' }}
          </button>
        }
        @for (h of shown(); track $index) {
          <p class="hl-line" [class.it]="isItalian($index, h)" [innerHTML]="render(h)"></p>
          @if ($index === 0 && sentence(); as s) {
            <button
              type="button"
              class="hl-say"
              [class.on]="isPlaying(s)"
              title="Uppläst med AI-röst"
              (click)="say(s)"
            >
              {{ isPlaying(s) ? '■ Tyst' : '▶ Lyssna på meningen' }}
            </button>
          }
        }
        @if (open() < hints().length) {
          <button class="hl-btn" type="button" (click)="more()">
            {{ open() === 0 ? 'Ledtråd' : 'En ledtråd till' }}
          </button>
        }
      </div>
    }
  `,
})
export class HintLadder {
  private readonly audio = inject(AudioService);

  readonly hints = input<string[]>([]);
  readonly answer = input('');
  readonly answered = input(false);
  /** Ordfrågornas uppläsning — då är första ledtråden italiensk och den andra svensk. */
  readonly listen = input<ListenParts | null>(null);
  /** Läsaren tog fram en ledtråd innan svaret — då räknas ett rätt svar inte som att frågan sitter. */
  readonly used = output<void>();

  protected readonly open = signal(0);
  protected readonly shown = computed(() => this.hints().slice(0, this.open()));

  /** Ordet att lyssna på — bara om klippet finns eller går att läsa in. */
  protected readonly word = computed(() => this.playable(this.listen()?.word));
  protected readonly sentence = computed(() => this.playable(this.listen()?.sentence));

  constructor() {
    effect(() => {
      this.hints();
      untracked(() => {
        this.open.set(0);
        if (this.audio.playing()?.mark === MARK) this.audio.stop();
      });
    });
    inject(DestroyRef).onDestroy(() => {
      if (this.audio.playing()?.mark === MARK || this.audio.loading()) this.audio.stop();
    });
  }

  protected more(): void {
    this.open.update((n) => n + 1);
    if (!this.answered()) this.used.emit();
  }

  protected isItalian(index: number, h: string): boolean {
    return this.listen() ? index === 0 : h.includes('___');
  }

  protected isPlaying(p: Part): boolean {
    const now = this.audio.playing();
    return now?.mark === MARK && now.text === p.text && now.voice === p.voice;
  }

  /** Spelar ordet eller meningen, eller tystar det om det redan hörs. */
  protected say(p: Part): void {
    if (this.isPlaying(p)) {
      this.audio.stop();
      return;
    }
    void this.audio.play([{ ...p, mark: MARK }]);
  }

  protected render(h: string): string {
    const html = mdBold(escapeHtml(h));
    if (!this.answered() || !this.answer())
      return html.replace(/_{3,}/g, '<span class="hl-gap">___</span>');
    return html.replace(/_{3,}/g, `<b>${escapeHtml(this.answer())}</b>`);
  }

  private playable(p: Part | null | undefined): Part | null {
    return p && this.audio.can(p) ? p : null;
  }
}
