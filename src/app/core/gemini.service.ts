import { computed, inject, Injectable, signal } from '@angular/core';
import { BUDGET_ERROR, GEMINI_URL } from './backend';
import {
  DEFAULT_IMAGE_MODEL,
  DEFAULT_TEMPLATE,
  IMAGE_MODELS,
  imageFrom,
  imageRequest,
} from './cover';
import { StorageService } from './storage.service';

const GEMINI_KEY = 'it_companion_gemini_v1';
const API = 'https://generativelanguage.googleapis.com/v1beta';

interface GeminiSettings {
  apiKey: string;
  model: string;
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
  apiKey: '',
  model: '',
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
 * anropen via appens server när ingen egen nyckel är inlagd (`backend.ts`). Med en egen
 * nyckel, som ligger i webbläsarens lagring, går de direkt till Google.
 */
@Injectable({ providedIn: 'root' })
export class GeminiService {
  private readonly storage = inject(StorageService);
  private readonly settings = signal<GeminiSettings>(EMPTY);

  /** Sant när en egen nyckel är inlagd. Den behövs för att rita om och publicera omslag. */
  readonly hasKey = computed(() => !!this.settings().apiKey);
  /** Sant när ett omslag går att rita: med egen nyckel, eller via appens server. */
  readonly canDraw = computed(() => this.hasKey() || !!GEMINI_URL);
  readonly model = computed(() => this.settings().model || DEFAULT_IMAGE_MODEL);
  readonly images = computed(() => this.settings().images);
  /** Mallen som gäller: läsarens egen, eller standardmallen. */
  readonly template = computed(() => this.settings().template || DEFAULT_TEMPLATE);
  readonly customTemplate = computed(() => !!this.settings().template);
  readonly auto = computed(() => this.settings().auto);
  readonly models = IMAGE_MODELS;

  async load(): Promise<void> {
    try {
      const raw = await this.storage.get(GEMINI_KEY);
      if (raw) this.settings.set({ ...EMPTY, ...(JSON.parse(raw) as Partial<GeminiSettings>) });
    } catch {
      /* trasig data ignoreras */
    }
  }

  /** Prövar nyckeln mot Google och sparar den om den godkänns. */
  async saveKey(key: string): Promise<void> {
    const apiKey = key.trim();
    if (!apiKey) throw new GeminiError('Klistra in nyckeln först.');
    const res = await this.call(`${API}/models?pageSize=1`, apiKey);
    if (!res.ok) throw await this.failure(res);
    this.update({ apiKey });
  }

  clearKey(): void {
    this.update({ apiKey: '' });
  }

  setModel(model: string): void {
    this.update({ model });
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
    const { apiKey } = this.settings();
    if (!this.canDraw()) throw new GeminiError('Ingen Gemini-nyckel är inlagd.');
    // Utan egen nyckel: samma anrop, men till appens server, som lägger på sin nyckel.
    const res = await this.call(
      `${apiKey ? API : GEMINI_URL}/models/${encodeURIComponent(this.model())}:generateContent`,
      apiKey,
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

  private async call(url: string, apiKey: string, body?: unknown): Promise<Response> {
    try {
      return await fetch(url, {
        method: body ? 'POST' : 'GET',
        headers: {
          ...(apiKey ? { 'x-goog-api-key': apiKey } : {}),
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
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
      return new GeminiError('Google godkänner inte nyckeln.');
    }
    if (res.status === 401 || res.status === 403) {
      return new GeminiError(`Nyckeln får inte använda Gemini API${said ? `: ${said}` : '.'}`);
    }
    if (res.status === 404) {
      return new GeminiError(`Modellen ${this.model()} finns inte för nyckeln. Välj en annan.`);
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
