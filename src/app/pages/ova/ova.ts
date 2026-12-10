import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DataService } from '../../core/data.service';
import { HintService } from '../../core/hint.service';
import { LeggiService } from '../../core/leggi.service';
import { PILLAR_ABOUT, PILLAR_NAMES } from '../../core/profile';
import { recommend } from '../../core/recommend';
import { StatsService } from '../../core/stats.service';
import { PillarId } from '../../models/leggi.models';

/** Öva — gymmet: en rekommendation, och de fyra områdena med sina mazzi. */
@Component({
  selector: 'app-ova',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './ova.html',
})
export class Ova {
  private readonly data = inject(DataService);
  private readonly leggi = inject(LeggiService);
  protected readonly stats = inject(StatsService);
  protected readonly hints = inject(HintService);

  /** Områdena, med svenskt namn, vad de är och hur många kortlekar som är klara. */
  protected readonly pillars = computed(() => {
    const done = this.stats.stats().deckDone;
    return this.data.pillars().map((p) => ({
      ...p,
      sv: PILLAR_NAMES[p.pillarId as PillarId] ?? '',
      about: PILLAR_ABOUT[p.pillarId as PillarId] ?? '',
      done: p.decks.filter((d) => done[d.deckId]).length,
    }));
  });

  /** Mazzin värda att satsa på, viktigast först. */
  protected readonly advice = computed(() =>
    recommend({
      pillars: this.data.pillars(),
      lookups: this.leggi.profile().decks,
      stats: this.stats.stats(),
    }),
  );
}
