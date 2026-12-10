import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AiService } from '../../core/ai.service';
import { LeggiService } from '../../core/leggi.service';
import { SharedService } from '../../core/shared.service';
import { ToastService } from '../../core/toast.service';
import { UserText } from '../../models/leggi.models';
import { Topbar } from '../../shared/topbar';

/**
 * Dina texter som en egen sida, som en bok har sin: texterna Claude har skrivit och de
 * inklistrade. Överst det som står på tur på ditt steg; texterna på andra steg och de lästa
 * ligger hopfällda under. Nya texter beställs under Fler texter.
 */
@Component({
  selector: 'app-dina-texter',
  imports: [RouterLink, NgTemplateOutlet, Topbar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './dina-texter.html',
})
export class DinaTexter {
  protected readonly leggi = inject(LeggiService);
  protected readonly shared = inject(SharedService);
  protected readonly ai = inject(AiService);
  private readonly toast = inject(ToastService);

  protected readonly error = signal('');

  /** Olästa på ditt steg, inklistrade först — samma som bokhyllan räknar. */
  protected readonly unread = this.leggi.yours;

  /** Olästa texter från Claude som är skrivna på ett annat steg än ditt. */
  protected readonly elsewhere = computed(() => {
    const at = this.leggi.level();
    return this.leggi
      .userTexts()
      .filter((t) => t.source !== 'paste' && !this.leggi.isRead(t.id) && t.level !== at);
  });

  /** De lästa, senast skrivna först. */
  protected readonly read = computed(() =>
    this.leggi.userTexts().filter((t) => this.leggi.isRead(t.id)),
  );

  protected sourceLabel(text: UserText): string {
    if (text.source === 'paste') return 'din text';
    const from =
      text.source === 'shared' ? 'av Claude · delad av någon' : 'skriven av Claude åt dig';
    return `${from} · steg ${text.level}`;
  }

  /** Anmäler en text som någon annan har delat. Den tas bort här, och granskas på servern. */
  protected async report(text: UserText): Promise<void> {
    const reason = prompt(
      `Vad är fel med «${text.title}»? Skriv gärna en rad (frivilligt). Texten tas bort här och granskas.`,
      '',
    );
    if (reason === null) return;
    this.error.set('');
    if (await this.shared.report('texts', text.id, reason)) {
      this.toast.show('Tack. Texten är anmäld och borttagen här.');
    } else if (this.shared.error()) {
      this.error.set(this.shared.error());
    }
  }

  protected remove(text: UserText): void {
    if (confirm(`Ta bort «${text.title}»?`)) this.leggi.removeUserText(text.id);
  }
}
