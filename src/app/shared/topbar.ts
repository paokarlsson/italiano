import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { Location } from '@angular/common';
import { Router } from '@angular/router';

/**
 * Sidor som inte går att gå tillbaka till: korten, en runda och dess resultat. Ett steg
 * bakåt dit hamnar på startsidan i stället.
 */
const NO_RETURN = /^\/(ciao|deck\/[^/]+\/(quiz|result))(\?|#|$)/;

/**
 * Rubrikraden: tillbaka-knapp, pelare · mazzo, och poäng under en runda. Tillbaka går ett
 * steg bakåt i appen, eller till `back` när sidan anger var tillbaka är.
 */
@Component({
  selector: 'app-topbar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'topbar' },
  template: `
    <button class="back" type="button" aria-label="Tillbaka" (click)="goBack()">←</button>
    <div class="top-meta">
      <div class="top-step">{{ step() }}</div>
      <div class="top-title">{{ title() }}</div>
    </div>
    @if (score() !== null) {
      <div class="score-pill">{{ score() }}</div>
    }
  `,
})
export class Topbar {
  readonly step = input.required<string>();
  readonly title = input.required<string>();
  /** Visas till höger, t.ex. «3 av 8» under en runda. */
  readonly score = input<string | null>(null);
  /** Vart tillbaka leder. Utan den går knappen ett steg bakåt. */
  readonly back = input<string | null>(null);

  private readonly router = inject(Router);
  private readonly location = inject(Location);

  protected goBack(): void {
    const target = this.back();
    if (target) {
      void this.router.navigateByUrl(target);
      return;
    }
    const prev = this.router.lastSuccessfulNavigation()?.previousNavigation?.finalUrl;
    if (prev && !NO_RETURN.test(this.router.serializeUrl(prev))) {
      this.location.back();
    } else {
      void this.router.navigateByUrl('/');
    }
  }
}
