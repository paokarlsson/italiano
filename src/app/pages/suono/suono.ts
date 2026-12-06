import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AudioService } from '../../core/audio.service';
import { AudioStore } from '../../core/audio-store';
import { CLOUD } from '../../core/cloud.config';
import { coverPrompt } from '../../core/cover';
import { CoverStore } from '../../core/cover-store';
import { AiError } from '../../core/ai-text';
import { AiService } from '../../core/ai.service';
import { CoverSupply } from '../../core/cover-supply';
import { GeminiError, GeminiService } from '../../core/gemini.service';
import { StoryStore } from '../../core/story-store';
import { StoryData } from '../../models/leggi.models';
import { DriveError, DriveService } from '../../core/drive.service';
import { LibraryService } from '../../core/library.service';
import { ToastService } from '../../core/toast.service';
import { megabytes } from '../../core/utils';
import { VoiceService } from '../../core/voice.service';
import { Topbar } from '../../shared/topbar';

/**
 * Bibliotek — ljud, omslag och det som delas: hämta det som delas ut, läs in med egen röst, rita bokomslag med
 * Gemini, publicera.
 */
@Component({
  selector: 'app-suono',
  imports: [RouterLink, Topbar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './suono.html',
})
export class Suono {
  private readonly toast = inject(ToastService);
  protected readonly audio = inject(AudioService);
  protected readonly store = inject(AudioStore);
  protected readonly voice = inject(VoiceService);
  protected readonly drive = inject(DriveService);
  protected readonly library = inject(LibraryService);
  protected readonly gemini = inject(GeminiService);
  protected readonly covers = inject(CoverStore);
  protected readonly coverSupply = inject(CoverSupply);
  protected readonly ai = inject(AiService);
  protected readonly stories = inject(StoryStore).stories;

  protected readonly megabytes = megabytes;
  protected readonly hasApiKey = !!CLOUD.apiKey;

  protected readonly busy = signal(false);
  protected readonly error = signal('');

  /** Ungefär vad det kostar att läsa in allt som saknas, i krediter. */
  protected readonly estimate = computed(() =>
    Math.round(this.audio.missingChars() * (this.voice.rate() ?? 1)).toLocaleString('sv-SE'),
  );
  /** Sant när det finns något att publicera. */
  protected readonly hasPending = computed(
    () =>
      this.library.pendingClips() > 0 ||
      this.library.pendingTexts().length > 0 ||
      this.library.pendingCovers() > 0,
  );

  /** Var bokens bildprompt kommer ifrån, som det sägs under rutan. */
  protected readonly from = { own: 'Din egen', claude: 'Skriven av Claude', book: 'Bokens egen' };

  /** Bokens bildprompt som den står i rutan, och var den kommer ifrån. */
  protected promptOf(story: StoryData) {
    return this.gemini.promptFor(story);
  }

  /** Hela prompten som skickas: mallen, titeln och bokens bildprompt. */
  protected fullPrompt(story: StoryData): string {
    return coverPrompt(this.gemini.template(), story, this.gemini.promptFor(story).text);
  }

  /** Sparar det som skrivs i rutan som en egen prompt — om det skiljer sig från Claudes eller bokens. */
  protected savePrompt(story: StoryData, event: Event): void {
    const underneath = this.gemini.written(story.id) || story.cover || '';
    this.gemini.setPrompt(story.id, this.valueOf(event), underneath);
  }

  protected resetPrompt(story: StoryData): void {
    this.gemini.setPrompt(story.id, '');
  }

  protected async draw(story: StoryData): Promise<void> {
    await this.cover(() => this.coverSupply.draw(story));
    if (!this.coverSupply.error()) this.toast.show(`Omslaget till ${story.title} är klart`);
  }

  protected rewrite(story: StoryData): Promise<void> {
    return this.cover(() => this.coverSupply.write(story));
  }

  private async cover(task: () => Promise<void>): Promise<void> {
    try {
      await task();
    } catch (e) {
      this.coverSupply.error.set(
        e instanceof GeminiError || e instanceof AiError ? e.message : 'Något gick fel.',
      );
    }
  }

  protected valueOf(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement).value;
  }

  protected createFolder(): Promise<void> {
    return this.run(async () => {
      await this.drive.createFolder();
      await this.library.check();
      this.toast.show('Mappen är skapad');
    });
  }

  protected async publish(): Promise<void> {
    const n = await this.library.publish();
    if (n) this.toast.show(n === 1 ? 'Ett paket publicerat' : `${n} paket publicerade`);
  }

  protected async copyFolderId(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.drive.folderId());
      this.toast.show('Mappens id är kopierat');
    } catch {
      this.toast.show('Kunde inte kopiera — markera id:t för hand');
    }
  }

  private async run(task: () => Promise<void>): Promise<void> {
    this.error.set('');
    this.busy.set(true);
    try {
      await task();
    } catch (e) {
      this.error.set(e instanceof DriveError ? e.message : 'Något gick fel. Försök igen.');
    } finally {
      this.busy.set(false);
    }
  }
}
