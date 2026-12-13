import { Injectable, signal } from '@angular/core';

const KEY = 'italiano.fullscreen';

/**
 * Helskärm: döljer webbläsarens adressrad och systemets knappar, så att hela skärmen blir
 * appen. Webbläsaren släpper helskärmen vid omladdning och får bara gå in i den efter ett
 * tryck, så valet sparas och nästa tryck var som helst i appen går in i den igen.
 */
@Injectable({ providedIn: 'root' })
export class FullscreenService {
  /** Om webbläsaren kan visa en sida i helskärm (inte Safari på iPhone). */
  readonly supported =
    typeof document !== 'undefined' &&
    !!document.fullscreenEnabled &&
    typeof document.documentElement.requestFullscreen === 'function';

  /** Om appen visas i helskärm just nu. */
  readonly active = signal(typeof document !== 'undefined' && !!document.fullscreenElement);

  constructor() {
    if (!this.supported) return;
    document.addEventListener('fullscreenchange', () =>
      this.active.set(!!document.fullscreenElement),
    );
    if (this.wanted()) this.resumeOnTap();
  }

  async toggle(): Promise<void> {
    if (!this.supported) return;
    if (document.fullscreenElement) {
      this.remember(false);
      await document.exitFullscreen().catch(() => undefined);
    } else {
      this.remember(true);
      await this.enter();
    }
  }

  private async enter(): Promise<void> {
    try {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    } catch {
      /* Webbläsaren sa nej — då blir det vanlig vy. */
    }
  }

  /** Efter en omladdning: första trycket går in i helskärm igen. */
  private resumeOnTap(): void {
    const resume = () => {
      if (this.wanted() && !document.fullscreenElement) void this.enter();
    };
    document.addEventListener('pointerup', resume, { once: true, capture: true });
  }

  private wanted(): boolean {
    try {
      return localStorage.getItem(KEY) === '1';
    } catch {
      return false;
    }
  }

  private remember(on: boolean): void {
    try {
      if (on) localStorage.setItem(KEY, '1');
      else localStorage.removeItem(KEY);
    } catch {
      /* Utan lagring gäller valet bara tills sidan laddas om. */
    }
  }
}
