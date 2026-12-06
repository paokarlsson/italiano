import { computed, inject, Injectable, signal } from '@angular/core';
import { BUDGET_ERROR, GEMINI_URL } from './backend';
import { DEFAULT_IMAGE_MODEL, DEFAULT_TEMPLATE, imageFrom, imageRequest } from './cover';
import { StorageService } from './storage.service';

const GEMINI_KEY = 'it_companion_gemini_v1';

interface GeminiSettings {
  /** Mallen som läggs före varje boks prompt — tom betyder standardmallen. */
  template: string;
  /** Läsarens egna bildprompter per bok, där de skiljer sig från bokens. */
  prompts: Record<string, string>;
  /** Bildprompterna som Claude har skrivit, per bok. */
  written: Record<string, string>;
  /** Sant när omslag som saknas ritas av sig själva. */
  auto: boolean;
  /** Antal bilder som skapats härifrån. */
  images: number;
}

const EMPTY: GeminiSettings = {
  template: '',
  prompts: {},
  written: {},
  auto: true,
  images: 0,
};

/** Ett fel med en förklaring som går att visa. */
export class GeminiError extends Error {}

/**
 * Kopplingen till Googles Gemini API, som ritar omslagen. Som med Claude och ElevenLabs går
 * anropen via appens server (`backend.ts`), som håller nyckeln; appen har ingen egen.
 */
@Injectable({ providedIn: 'root' })
export class GeminiService {
  private readonly storage = inject(StorageService);
  private readonly settings = signal<GeminiSettings>(EMPTY);

  /** Sant när ett omslag går att rita, via appens server. Falskt bara när den är avstängd. */
  readonly canDraw = signal(!!GEMINI_URL).asReadonly();
  /** Modellen som ritar. Den väljs inte i appen. */
  readonly model = signal(DEFAULT_IMAGE_MODEL).asReadonly();
  readonly images = computed(() => this.settings().images);
  /** Mallen som gäller: läsarens egen, eller standardmallen. */
  readonly template = computed(() => this.settings().template || DEFAULT_TEMPLATE);
  readonly customTemplate = computed(() => !!this.settings().template);
  readonly auto = computed(() => this.settings().auto);

  async load(): Promise<void> {
    try {
      const raw = await this.storage.get(GEMINI_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<GeminiSettings> & {
        apiKey?: unknown;
        model?: unknown;
      };
      // En egen nyckel från när appen tog sådana, och en modell från när den gick att välja,
      // används inte längre och skrivs bort.
      if ('apiKey' in parsed || 'model' in parsed) {
        delete parsed.apiKey;
        delete parsed.model;
        void this.storage.set(GEMINI_KEY, JSON.stringify(parsed));
      }
      this.settings.set({ ...EMPTY, ...parsed });
    } catch {
      /* trasig data ignoreras */
    }
  }

  /** Sparar mallen. Samma text som standardmallen, eller tom, betyder standardmallen. */
  setTemplate(text: string): void {
    const t = text.trim();
    this.update({ template: t === DEFAULT_TEMPLATE.trim() ? '' : t });
  }

  resetTemplate(): void {
    this.update({ template: '' });
  }

  setAuto(auto: boolean): void {
    this.update({ auto });
  }

  /** Bildprompten Claude skrev för en bok — tom om ingen är skriven. */
  written(bookId: string): string {
    return this.settings().written[bookId] ?? '';
  }

  setWritten(bookId: string, text: string): void {
    this.update({ written: { ...this.settings().written, [bookId]: text.trim() } });
  }

  /**
   * Bildprompten som gäller för en bok och var den kommer ifrån: läsarens egen, Claudes,
   * eller bokens egen ur berättelsens fil.
   */
  promptFor(story: { id: string; cover?: string; sv: string }): {
    text: string;
    from: 'own' | 'claude' | 'book';
  } {
    const own = this.prompt(story.id);
    if (own) return { text: own, from: 'own' };
    const written = this.written(story.id);
    if (written) return { text: written, from: 'claude' };
    return { text: story.cover?.trim() || story.sv, from: 'book' };
  }

  /** Läsarens egen bildprompt för en bok — tom om bokens egen gäller. */
  prompt(bookId: string): string {
    return this.settings().prompts[bookId] ?? '';
  }

  /** Sparar en egen bildprompt för en bok. Tom, eller samma som bokens, tar bort den. */
  setPrompt(bookId: string, text: string, original = ''): void {
    const prompts = { ...this.settings().prompts };
    const t = text.trim();
    if (!t || t === original.trim()) delete prompts[bookId];
    else prompts[bookId] = t;
    this.update({ prompts });
  }

  /** Ritar en bild efter prompten. */
  async generate(prompt: string): Promise<{ mime: string; bytes: Uint8Array }> {
    if (!this.canDraw())
      throw new GeminiError('Appens server är avstängd, så omslag går inte att rita.');
    // Samma anrop som till Google, men till appens server, som lägger på sin nyckel.
    const res = await this.call(
      `${GEMINI_URL}/models/${encodeURIComponent(this.model())}:generateContent`,
      imageRequest(prompt),
    );
    if (!res.ok) throw await this.failure(res);
    try {
      const image = imageFrom(await res.json());
      this.update({ images: this.settings().images + 1 });
      return image;
    } catch (e) {
      throw new GeminiError(e instanceof Error ? e.message : 'Svaret gick inte att läsa.');
    }
  }

  private async call(url: string, body: unknown): Promise<Response> {
    try {
      return await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    } catch {
      throw new GeminiError('Kunde inte nå Google. Kontrollera anslutningen.');
    }
  }

  /** Ett misslyckat svar som ett fel att visa, med Googles egen förklaring när den finns. */
  private async failure(res: Response): Promise<GeminiError> {
    let said = '';
    let status = '';
    try {
      const error = ((await res.json()) as { error?: { message?: string; status?: string } }).error;
      said = error?.message ?? '';
      status = error?.status ?? '';
    } catch {
      /* inget att läsa */
    }
    if (status === BUDGET_ERROR) {
      return new GeminiError('Appens dagsbudget är slut. Den öppnar igen vid midnatt (UTC).');
    }
    if (res.status === 400 && /api key/i.test(said)) {
      return new GeminiError('Google godkänner inte serverns nyckel.');
    }
    if (res.status === 401 || res.status === 403) {
      return new GeminiError(`Servern får inte använda Gemini API${said ? `: ${said}` : '.'}`);
    }
    if (res.status === 404) {
      return new GeminiError(`Modellen ${this.model()} går inte att använda.`);
    }
    if (res.status === 429) {
      return new GeminiError(`Kvoten är slut för stunden${said ? `: ${said}` : '.'}`);
    }
    return new GeminiError(`Gemini svarade ${res.status}${said ? `: ${said}` : '.'}`);
  }

  private update(patch: Partial<GeminiSettings>): void {
    this.settings.update((s) => ({ ...s, ...patch }));
    void this.storage.set(GEMINI_KEY, JSON.stringify(this.settings()));
  }
}
