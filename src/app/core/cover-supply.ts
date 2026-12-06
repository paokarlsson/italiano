import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { StoryData } from '../models/leggi.models';
import { AiService } from './ai.service';
import { AiError } from './ai-text';
import { COVER_PROMPT_SYSTEM, coverBrief, coverPrompt } from './cover';
import { CoverStore } from './cover-store';
import { DriveService } from './drive.service';
import { GeminiError, GeminiService } from './gemini.service';
import { LibraryService } from './library.service';
import { StoryStore } from './story-store';

/**
 * Omslagen som ritas av sig själva. Med en Gemini-nyckel får varje bok som saknar omslag
 * ett, en i taget, medan appen är öppen. Bildprompten skrivs av Claude när det finns en
 * Claude-nyckel — en gång per bok, sedan sparas den — annars används bokens egen.
 *
 * Ett publicerat omslag ska hämtas, inte ritas om: finns ett bibliotek väntar den tills
 * biblioteket har lästs av och det nya är hämtat. Ett fel stoppar den tills läsaren ber den försöka igen
 * eller öppnar appen på nytt — den prövar inte om och om igen på ett konto som säger nej.
 */
@Injectable({ providedIn: 'root' })
export class CoverSupply {
  private readonly gemini = inject(GeminiService);
  private readonly ai = inject(AiService);
  private readonly covers = inject(CoverStore);
  private readonly stories = inject(StoryStore).stories;
  private readonly library = inject(LibraryService);
  private readonly drive = inject(DriveService);

  private readonly started = signal(false);
  private readonly stalled = signal(false);

  /** Boken som får omslag just nu, och vad som görs med den. */
  readonly working = signal<{ book: string; step: 'prompt' | 'image' } | null>(null);
  readonly error = signal('');

  /** Sant när omslag ritas av sig själva: påslaget, med nyckel, och inget har gått fel. */
  readonly active = computed(
    () => this.started() && this.gemini.canDraw() && this.gemini.auto() && !this.stalled(),
  );

  /** Nästa bok som saknar omslag — när biblioteket inte har något mer att komma med. */
  readonly next = computed<StoryData | null>(() => {
    if (!this.active()) return null;
    // Går mappen inte att läsa av alls — utan nät, eller med en nyckel som är låst till en
    // annan adress — ritas omslagen ändå; att vänta skulle betyda att de aldrig kommer.
    if (this.drive.canRead()) {
      const waiting =
        !this.library.tried() || this.library.working() || this.library.fresh().length > 0;
      if (waiting) return null;
    }
    const have = this.covers.covers();
    return this.stories().find((s) => !have[s.id]) ?? null;
  });

  constructor() {
    effect(() => {
      const story = this.next();
      if (!story || this.working()) return;
      untracked(() => void this.auto(story));
    });
  }

  /** Sätter i gång — anropas när allt är inläst, så att inget ritas i onödan. */
  start(): void {
    this.started.set(true);
  }

  retry(): void {
    this.error.set('');
    this.stalled.set(false);
  }

  /**
   * Ritar ett omslag till boken efter den prompt som gäller. Saknas en prompt från Claude
   * och finns en nyckel, skrivs den först.
   */
  async draw(story: StoryData): Promise<void> {
    if (this.working()) return;
    this.error.set('');
    const prompt = this.gemini.promptFor(story);
    const needsPrompt = prompt.from === 'book' && this.ai.hasKey();
    this.working.set({ book: story.id, step: needsPrompt ? 'prompt' : 'image' });
    try {
      const text = needsPrompt ? await this.compose(story) : prompt.text;
      this.working.set({ book: story.id, step: 'image' });
      const image = await this.gemini.generate(coverPrompt(this.gemini.template(), story, text));
      await this.covers.put({ book: story.id, ...image }, false);
    } finally {
      this.working.set(null);
    }
  }

  /** Låter Claude skriva en ny bildprompt till boken och sparar den — utan att rita. */
  async write(story: StoryData): Promise<void> {
    if (this.working()) return;
    this.error.set('');
    this.working.set({ book: story.id, step: 'prompt' });
    try {
      await this.compose(story);
    } finally {
      this.working.set(null);
    }
  }

  private async compose(story: StoryData): Promise<string> {
    const text = await this.ai.prose(
      COVER_PROMPT_SYSTEM,
      coverBrief(this.gemini.template(), story),
    );
    this.gemini.setWritten(story.id, text);
    return text;
  }

  private async auto(story: StoryData): Promise<void> {
    try {
      await this.draw(story);
    } catch (e) {
      this.stalled.set(true);
      this.error.set(
        e instanceof GeminiError || e instanceof AiError
          ? e.message
          : 'Omslaget gick inte att skapa.',
      );
    }
  }
}
