import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { FullscreenService } from './core/fullscreen.service';
import { LeggiService } from './core/leggi.service';
import { ToastService } from './core/toast.service';

/** Översiktssidorna — där flikraden syns. Under läsning, runda och korten är den borta. */
const TABBED = /^\/(ova|jag)?(\?|#|$)/;

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="app" [class.with-tabs]="tabs()">
      <router-outlet />
    </div>
    @if (tabs()) {
      <nav class="tabbar" aria-label="Huvudmeny">
        <a
          routerLink="/"
          routerLinkActive="on"
          [routerLinkActiveOptions]="{ exact: true }"
          ariaCurrentWhenActive="page"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M4 5h6a2 2 0 0 1 2 2v12a2 2 0 0 0-2-2H4zM20 5h-6a2 2 0 0 0-2 2v12a2 2 0 0 1 2-2h6z"
            />
          </svg>
          Läs
        </a>
        <a routerLink="/ova" routerLinkActive="on" ariaCurrentWhenActive="page">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 7v10M18 7v10M3 9.5v5M21 9.5v5M6 12h12" />
          </svg>
          Öva
        </a>
        <a routerLink="/jag" routerLinkActive="on" ariaCurrentWhenActive="page">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="8" r="4" />
            <path d="M4 20c1-4 4.5-6 8-6s7 2 8 6" />
          </svg>
          Jag
        </a>
      </nav>
    }
    <div class="copy-toast" [class.show]="toast.visible()">{{ toast.message() }}</div>
  `,
})
export class App {
  protected readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  protected readonly tabs = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map((e) => TABBED.test((e as NavigationEnd).urlAfterRedirects)),
    ),
    { initialValue: false },
  );

  constructor() {
    // Tänd tidigt, så att ett sparat helskärmsval tar fäste vid första trycket.
    inject(FullscreenService);
    // Repetitionen räknar från klockan: vid varje sidbyte syns det som hunnit bli dags.
    const leggi = inject(LeggiService);
    this.router.events
      .pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => leggi.tick());
  }
}
