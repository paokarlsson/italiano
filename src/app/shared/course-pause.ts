import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AiService } from '../core/ai.service';
import { DataService } from '../core/data.service';
import { LeggiService } from '../core/leggi.service';
import { spanLabel } from '../core/levels';
import { recommend } from '../core/recommend';
import { StatsService } from '../core/stats.service';
import { levelSpan } from '../core/story';
import { SupplyService } from '../core/supply.service';

/**
 * «Grundkursen vilar» — syns när två texter i rad var för tunga och nästa text i kursen
 * ligger över läsarens nivå. Säger varför, och vad som går att läsa och öva på i stället
 * tills kursen tar vid av sig själv. Med `full` visas också boken och texten på läsarens
 * nivå — när inget kort ovanför redan visar dem.
 */
@Component({
  selector: 'app-course-pause',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (pause(); as p) {
      <div class="course-pause" role="status">
        <div class="eyebrow">Grundkursen vilar</div>
        @if (full()) {
          <h2>Läs på steg {{ p.level }} en stund</h2>
        }
        <p>
          Två texter i rad var tunga. Nästa text i grundkursen,
          <i lang="it">{{ p.next }}</i
          >, ligger på steg {{ p.nextLevel }}, och du är på steg {{ p.level }}. Kursen tar vid av
          sig själv när en text på din nivå går lätt.
        </p>
        <div class="course-pause-ways">
          @if (full()) {
            @if (p.book; as b) {
              <a [routerLink]="b.link">
                <span
                  >Bok på din nivå: <i lang="it">{{ b.title }}</i></span
                >
                <span class="course-pause-meta">{{ b.span }}</span>
              </a>
            }
            @if (supply.textComing()) {
              <span class="course-pause-busy">En text på steg {{ p.level }} skrivs just nu…</span>
            } @else if (ai.hasKey()) {
              <a routerLink="/testi"
                ><span>Ny text på steg {{ p.level }}</span></a
              >
            }
          }
          @if (p.practice; as pr) {
            <a [routerLink]="pr.link"
              ><span>{{ pr.label }}</span></a
            >
          }
        </div>
        <button class="cta ghost" type="button" (click)="leggi.resumeCourse()">
          Fortsätt grundkursen ändå
        </button>
      </div>
    }
  `,
})
export class CoursePause {
  /** Visa också boken och texten på läsarens nivå. */
  readonly full = input(false);

  protected readonly leggi = inject(LeggiService);
  protected readonly ai = inject(AiService);
  protected readonly supply = inject(SupplyService);
  private readonly data = inject(DataService);
  private readonly stats = inject(StatsService);

  protected readonly pause = computed(() => {
    const next = this.leggi.courseNext();
    if (!this.leggi.coursePaused() || !next) return null;
    const book = this.leggi.suggestedBook();
    return {
      level: this.leggi.level(),
      next: next.title,
      nextLevel: next.level ?? 1,
      book: book
        ? { title: book.title, span: spanLabel(levelSpan(book)), link: ['/fine', book.id] }
        : null,
      practice: this.practice(),
    };
  });

  /** Att öva på det som skaver: repetitionen, annars mazzot uppslagen pekar mot mest. */
  private readonly practice = computed(() => {
    if (this.leggi.openWords().length)
      return { label: 'Repetera orden du slog upp', link: ['/ripasso'] };
    const [top] = recommend(
      {
        pillars: this.data.pillars(),
        lookups: this.leggi.profile().decks,
        stats: this.stats.stats(),
      },
      1,
    );
    return top ? { label: `Öva: ${top.title}`, link: ['/deck', top.deckId] } : null;
  });
}
