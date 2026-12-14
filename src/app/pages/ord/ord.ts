import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { LeggiService } from '../../core/leggi.service';
import { Topbar } from '../../shared/topbar';

/**
 * Dina ord: allt du har läst, ett ord per grundform. Varje ord räknas en gång här, hur många
 * texter det än stod i — till skillnad från «ord lästa» på Jag, som räknar text för text.
 */
@Component({
  selector: 'app-ord',
  imports: [Topbar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './ord.html',
})
export class Ord {
  private readonly leggi = inject(LeggiService);

  protected readonly words = this.leggi.vocabulary;
  protected readonly forms = computed(() => this.words().reduce((n, w) => n + w.forms.length, 0));
  protected readonly query = signal('');

  /** Orden som matchar sökningen — på grundform, form eller svensk betydelse. */
  protected readonly shown = computed(() => {
    const q = this.query().trim().toLocaleLowerCase('sv');
    if (!q) return this.words();
    return this.words().filter(
      (w) =>
        w.base.includes(q) ||
        w.forms.some((f) => f.includes(q)) ||
        w.sv.toLocaleLowerCase('sv').includes(q),
    );
  });

  /** De andra formerna än grundformen. */
  protected others(base: string, forms: readonly string[]): string[] {
    return forms.filter((f) => f !== base);
  }
}
