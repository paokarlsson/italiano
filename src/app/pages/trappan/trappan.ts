import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LeggiService } from '../../core/leggi.service';
import { level, trappanAbout } from '../../core/levels';
import { CoursePause } from '../../shared/course-pause';
import { Topbar } from '../../shared/topbar';

/**
 * Trappan som en egen sida, som en bok har sin: vad Trappan är, en knapp till nästa moment,
 * och stegen med sina tre moment, var och en med titel och om den är läst.
 */
@Component({
  selector: 'app-trappan',
  imports: [RouterLink, Topbar, CoursePause],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './trappan.html',
})
export class Trappan {
  protected readonly leggi = inject(LeggiService);

  /** Vad Trappan är. */
  protected readonly about = computed(() =>
    trappanAbout(this.leggi.texts().map((t) => t.level ?? 1)),
  );

  /** Nästa moment och var det står — null när Trappan är läst eller vilar. */
  protected readonly next = computed(() => {
    if (this.leggi.coursePaused()) return null;
    const text = this.leggi.courseNext();
    const at = text && this.leggi.moment(text.id);
    return text && at ? { id: text.id, ...at } : null;
  });

  /** Trappans steg, lägst först, med stegets moment. */
  protected readonly stairs = computed(() => {
    const texts = this.leggi.texts();
    const next = this.leggi.courseNext()?.id;
    // Steget läsaren står på — se LeggiService.standing. Ingen markering när allt är läst.
    const here = this.leggi.courseDone() ? null : this.leggi.standing();
    const steps = [...new Set(texts.map((t) => t.level ?? 1))].sort((a, b) => a - b);
    return steps.map((step) => ({
      step,
      label: level(step).label,
      here: step === here,
      moments: texts
        .filter((t) => (t.level ?? 1) === step)
        .map((t, i) => {
          const read = this.leggi.isRead(t.id);
          const skipped = this.leggi.isSkipped(t.id);
          const isNext = t.id === next;
          return {
            id: t.id,
            n: i + 1,
            title: t.title,
            read,
            skipped,
            next: isNext,
            state: read ? 'läst' : isNext ? 'nästa' : '',
          };
        }),
    }));
  });
}
