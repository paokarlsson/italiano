import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { LeggiService } from '../../core/leggi.service';
import { Topbar } from '../../shared/topbar';

/**
 * Dina ord: allt du har läst, ett ord per grundform. Varje ord räknas en gång här, hur många
 * texter det än stod i — till skillnad från «ord lästa» på Jag, som räknar text för text.
 */
type Sort = 'az' | 'looked' | 'seen';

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
  /** Bara ord du har slagit upp. */
  protected readonly onlyLooked = signal(false);
  protected readonly sort = signal<Sort>('az');
  protected readonly sorts: readonly { id: Sort; label: string }[] = [
    { id: 'az', label: 'A–Ö' },
    { id: 'looked', label: 'Mest uppslagna' },
    { id: 'seen', label: 'Vanligast' },
  ];
  protected readonly lookedCount = computed(() => this.words().filter((w) => w.looked).length);

  /**
   * Orden att visa: bara uppslagna om det är valt, de som matchar sökningen — på grundform,
   * form eller svensk betydelse — och i vald ordning. Lika många uppslag eller läsningar
   * ligger i bokstavsordning.
   */
  protected readonly shown = computed(() => {
    const q = this.query().trim().toLocaleLowerCase('sv');
    let words = this.words();
    if (this.onlyLooked()) words = words.filter((w) => w.looked);
    if (q) {
      words = words.filter(
        (w) =>
          w.base.includes(q) ||
          w.forms.some((f) => f.includes(q)) ||
          w.sv.toLocaleLowerCase('sv').includes(q),
      );
    }
    const by = this.sort();
    if (by === 'az') return words;
    // Orden kommer redan i bokstavsordning, och sort() är stabil.
    return [...words].sort((a, b) => b[by] - a[by]);
  });

  /** De andra formerna än grundformen. */
  protected others(base: string, forms: readonly string[]): string[] {
    return forms.filter((f) => f !== base);
  }
}
