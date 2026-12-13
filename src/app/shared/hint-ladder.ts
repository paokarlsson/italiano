import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  signal,
  untracked,
} from '@angular/core';
import { escapeHtml, mdBold } from '../core/utils';

/**
 * Ledtrådar till en fråga, en i taget: först en svensk mening där formen står
 * (**fetstil**), sedan en italiensk mening där ordet är borta (`___`).
 * När frågan är besvarad står alla ledtrådar framme, och luckan är ifylld med svaret.
 */
@Component({
  selector: 'app-hint-ladder',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (hints().length) {
      <div class="hl">
        @for (h of shown(); track $index) {
          <p class="hl-line" [class.it]="isBlank(h)" [innerHTML]="render(h)"></p>
        }
        @if (!answered() && open() < hints().length) {
          <button class="hl-btn" type="button" (click)="more()">
            {{ open() === 0 ? 'Ledtråd' : 'En ledtråd till' }}
          </button>
        }
      </div>
    }
  `,
})
export class HintLadder {
  readonly hints = input<string[]>([]);
  readonly answer = input('');
  readonly answered = input(false);

  protected readonly open = signal(0);
  protected readonly shown = computed(() =>
    this.answered() ? this.hints() : this.hints().slice(0, this.open()),
  );

  constructor() {
    effect(() => {
      this.hints();
      untracked(() => this.open.set(0));
    });
  }

  protected more(): void {
    this.open.update((n) => n + 1);
  }

  protected isBlank(h: string): boolean {
    return h.includes('___');
  }

  protected render(h: string): string {
    const html = mdBold(escapeHtml(h));
    if (!this.answered() || !this.answer())
      return html.replace(/_{3,}/g, '<span class="hl-gap">___</span>');
    return html.replace(/_{3,}/g, `<b>${escapeHtml(this.answer())}</b>`);
  }
}
