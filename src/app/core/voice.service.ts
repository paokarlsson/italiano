import { computed, inject, Injectable, signal } from '@angular/core';
import { Voice } from '../models/leggi.models';
import { voiceTag } from './audio-pack';
import { BUDGET_ERROR, VOICE_URL } from './backend';
import { StorageService } from './storage.service';

const VOICE_KEY = 'it_companion_voice_v1';
/** MP3 i 64 kbit/s — ungefär 8 kB per sekund tal. */
const FORMAT = 'mp3_44100_64';
const LANGUAGE = 'it';
/** Rösterna som väljs om de finns på kontot och inget annat är valt. */
const PREFERRED: Record<Voice, string> = { f: 'samanta', m: 'daniele' };

/**
 * Modellen allt läses in med — samma som serverns egna repliker. Den väljs inte i appen:
 * ljud med en annan modell är en annan inläsning och skulle inte återanvändas.
 */
export const VOICE_MODEL = 'eleven_v4';
/**
 * Äldre modeller vars klipp behålls och används i stället för att läsas in igen. Servern
 * lämnar ut ett sådant klipp när det inte finns något med `VOICE_MODEL`.
 */
export const OLDER_MODELS: readonly string[] = ['eleven_v3'];

/** Behörigheterna appen läser med, utöver inläsningen själv. */
export type Permission = 'voices_read' | 'models_read' | 'user_read';

export interface VoiceOption {
  id: string;
  name: string;
}

export interface ModelOption extends VoiceOption {
  /** Krediter per tecken — null när ElevenLabs inte säger det. */
  rate: number | null;
}

/** Ett inläst klipp och etiketten det sparas under — med modellen det faktiskt är läst med. */
export interface Spoken {
  bytes: Uint8Array;
  tag: string;
}

/** Hur det gick att skicka upp ett klipp: nytt på servern, eller redan där. */
export type Upload = 'sent' | 'kept';

interface VoiceSettings {
  /** Rösten för kvinnor och för männen, på ElevenLabs. */
  f: string;
  m: string;
  /** Antal tecken som skickats för inläsning härifrån. */
  characters: number;
  /** Krediterna de har kostat, räknat på modellens pris per tecken. */
  credits: number;
  /** Sant om någon inläsning räknades med ett gissat pris. */
  guessed: boolean;
}

const EMPTY: VoiceSettings = {
  f: '',
  m: '',
  characters: 0,
  credits: 0,
  guessed: false,
};

/** Ett fel med en förklaring som går att visa. */
export class VoiceError extends Error {
  constructor(
    message: string,
    /** «permission» om serverns nyckel saknar en behörighet, «stop» när servern säger stopp. */
    readonly kind: 'permission' | 'stop' | 'other' = 'other',
  ) {
    super(message);
  }
}

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('it');

/**
 * Kopplingen till ElevenLabs, som läser in italienskan med två röster: en kvinnlig och en
 * manlig. Som med Claude går anropen via appens server (`backend.ts`), som håller nyckeln;
 * appen har ingen egen. Servern sparar varje inläst klipp, så att samma text i samma röst
 * bara läses in en gång, vem som än ber om den. Klipp som bara finns i webbläsaren kan
 * skickas upp dit med `upload()`.
 *
 * Modellen är alltid `VOICE_MODEL`. Rösterna väljs en gång och hålls fast — klipp med en
 * annan röst är en annan inläsning och återanvänds inte.
 */
@Injectable({ providedIn: 'root' })
export class VoiceService {
  private readonly storage = inject(StorageService);
  private readonly settings = signal<VoiceSettings>(EMPTY);

  /** Sant när uppläsningen går, via appens server. Falskt bara när servern är avstängd. */
  readonly viaBackend = signal(!!VOICE_URL).asReadonly();
  readonly characters = computed(() => this.settings().characters);
  readonly credits = computed(() => this.settings().credits);
  readonly guessed = computed(() => this.settings().guessed);
  /** Sant när det går att läsa in: servern finns, och båda rösterna är valda. */
  readonly ready = computed(() => {
    const s = this.settings();
    return !!(this.viaBackend() && s.f && s.m);
  });

  /** Rösterna på kontot, och modellerna som kan italienska (för priset) — från `refresh()`. */
  readonly voices = signal<VoiceOption[]>([]);
  readonly models = signal<ModelOption[]>([]);
  /** Behörigheter serverns nyckel saknar — det som hör till dem går inte att läsa. */
  readonly missing = signal<Permission[]>([]);

  /** Krediter per tecken med modellen — null om det inte är känt. */
  readonly rate = computed(() => this.models().find((m) => m.id === VOICE_MODEL)?.rate ?? null);

  async load(): Promise<void> {
    const raw = await this.storage.get(VOICE_KEY);
    try {
      const parsed = JSON.parse(raw || '{}') as Partial<VoiceSettings> & {
        apiKey?: unknown;
        modelId?: unknown;
      };
      // En egen nyckel från när appen tog sådana, och en modell från när den gick att välja,
      // används inte längre och skrivs bort.
      if ('apiKey' in parsed || 'modelId' in parsed) {
        delete parsed.apiKey;
        delete parsed.modelId;
        void this.storage.set(VOICE_KEY, JSON.stringify(parsed));
      }
      this.settings.set({
        f: parsed.f ?? '',
        m: parsed.m ?? '',
        characters: Number(parsed.characters) || 0,
        credits: Number(parsed.credits) || 0,
        guessed: !!parsed.guessed,
      });
    } catch {
      /* trasig data ignoreras */
    }
    // Rösterna väljs här, en gång, i bakgrunden. Går det inte finns ljudet som andra har
    // publicerat kvar.
    if (this.viaBackend() && !this.ready()) void this.refresh().catch(() => undefined);
  }

  /** Den valda rösten av en sort. */
  voiceId(voice: Voice): string {
    return this.settings()[voice];
  }

  /** Etiketten som de egna klippen med en röst sparas under. */
  tag(voice: Voice): string {
    const s = this.settings();
    return voiceTag(voice, s[voice], VOICE_MODEL);
  }

  /** Etiketterna för en röst med modellen och de äldre modellerna vars klipp används. */
  tags(voice: Voice): string[] {
    const id = this.settings()[voice];
    return [VOICE_MODEL, ...OLDER_MODELS].map((model) => voiceTag(voice, id, model));
  }

  setVoice(voice: Voice, voiceId: string): void {
    this.update({ [voice]: voiceId });
  }

  /**
   * Hämtar kontots röster och modellerna som kan italienska, via servern. Är en röst inte
   * vald tas Samanta respektive Daniele om de finns på kontot.
   */
  async refresh(): Promise<void> {
    if (!this.viaBackend()) return;
    const missing: Permission[] = [];
    // En lista som nyckeln inte får läsa är inget fel: det som hör till den väljs för hand.
    const tolerant = async <T>(permission: Permission, call: Promise<T>): Promise<T | null> => {
      try {
        return await call;
      } catch (e) {
        if (e instanceof VoiceError && e.kind === 'permission') {
          missing.push(permission);
          return null;
        }
        throw e;
      }
    };
    const [voices, models] = await Promise.all([
      tolerant(
        'voices_read',
        this.get<{ voices?: { voice_id: string; name?: string }[] }>('/v1/voices'),
      ),
      tolerant(
        'models_read',
        this.get<
          {
            model_id: string;
            name?: string;
            can_do_text_to_speech?: boolean;
            languages?: { language_id: string }[];
            model_rates?: { character_cost_multiplier?: number };
          }[]
        >('/v1/models'),
      ),
    ]);
    this.voices.set(
      (voices?.voices ?? []).map((v) => ({ id: v.voice_id, name: v.name ?? v.voice_id })),
    );
    this.models.set(
      (Array.isArray(models) ? models : [])
        .filter(
          (m) => m.can_do_text_to_speech && m.languages?.some((l) => l.language_id === LANGUAGE),
        )
        .map((m) => ({
          id: m.model_id,
          name: m.name ?? m.model_id,
          rate: m.model_rates?.character_cost_multiplier ?? null,
        })),
    );
    const s = this.settings();
    // En i taget, så att den andra inte får samma röst.
    const f = s.f || this.pick('f', s.m);
    const m = s.m || this.pick('m', f);
    this.update({ f, m });
    this.missing.set(missing);
  }

  /**
   * Läser in en text med en röst och ger tillbaka ljudet som MP3, med etiketten det hör
   * till. Finns texten redan på servern med en äldre modell kommer det klippet, och
   * etiketten säger den modellen — det läses inte in igen.
   */
  async speak(text: string, voice: Voice): Promise<Spoken> {
    const s = this.settings();
    const voiceId = s[voice];
    if (!this.viaBackend() || !voiceId) {
      throw new VoiceError('Rösterna är inte valda.');
    }
    // Språket låses: ett ensamt «come» eller «a» ska läsas på italienska.
    const body = { text, model_id: VOICE_MODEL, language_code: LANGUAGE };

    const res = await this.send(
      `/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=${FORMAT}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
    );
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (!bytes.byteLength) throw new VoiceError('ElevenLabs svarade utan ljud.');
    const said = res.headers.get('X-Clip-Model') ?? '';
    const model = OLDER_MODELS.includes(said) ? said : VOICE_MODEL;
    const tag = voiceTag(voice, voiceId, model);
    // Det som kom ur serverns lager har redan betalats.
    if (res.headers.get('X-Source') === 'cache') return { bytes, tag };
    const rate = this.rate();
    const now = this.settings();
    this.update({
      characters: now.characters + text.length,
      credits: now.credits + text.length * (rate ?? 1),
      guessed: now.guessed || rate === null,
    });
    return { bytes, tag };
  }

  /** Den önskade rösten om den finns på kontot, annars den första som inte är `taken`. */
  private pick(voice: Voice, taken: string): string {
    const voices = this.voices();
    const wanted = voices.find((v) => plain(v.name).includes(PREFERRED[voice]));
    if (wanted) return wanted.id;
    const other = PREFERRED[voice === 'f' ? 'm' : 'f'];
    const free = voices.filter((v) => v.id !== taken && !plain(v.name).includes(other));
    return (free[0] ?? voices.find((v) => v.id !== taken) ?? voices[0])?.id ?? '';
  }

  /**
   * Skickar ett klipp som bara finns i webbläsaren till appens server, under rösten och
   * modellen i etiketten (`voiceTag()`). Där blir det en del av serverns lager: nästa gång
   * någon ber om samma text med samma röst kommer det därifrån. Ett klipp som redan finns
   * på servern ersätts inte.
   */
  async upload(tag: string, text: string, bytes: Uint8Array): Promise<Upload> {
    const m = /^[fm]:([A-Za-z0-9]+)\/([a-z0-9_.-]+)$/.exec(tag);
    if (!m) throw new VoiceError('Klippet har ingen röst som servern känner igen.');
    const res = await this.send(
      `/v1/clips/${m[1]}?model_id=${encodeURIComponent(m[2])}&output_format=${FORMAT}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'audio/mpeg', 'X-Clip-Text': encodeURIComponent(text) },
        body: bytes.slice().buffer,
      },
    );
    return res.status === 201 ? 'sent' : 'kept';
  }

  private async get<T>(path: string): Promise<T> {
    return (await (await this.send(path)).json()) as T;
  }

  /** Ett anrop till ElevenLabs via appens server, som lägger på sin nyckel. */
  private async send(path: string, init: RequestInit = {}): Promise<Response> {
    let res: Response;
    try {
      res = await fetch(VOICE_URL + path, init);
    } catch {
      throw new VoiceError('Kom inte fram till ElevenLabs. Kontrollera uppkopplingen.');
    }
    if (res.ok) return res;
    // Felsvaret brukar säga vad som är fel — ta med det, det är utvecklaren som läser.
    let status = '';
    let detail = '';
    try {
      const json = (await res.json()) as {
        detail?: { status?: string; message?: string } | string;
      };
      if (typeof json.detail === 'string') detail = json.detail;
      else {
        status = json.detail?.status ?? '';
        detail = json.detail?.message ?? '';
      }
    } catch {
      /* inget läsbart svar */
    }
    if (status === BUDGET_ERROR) {
      throw new VoiceError(
        'Appens dagsbudget för ljud är slut. Den öppnar igen vid midnatt (UTC).',
      );
    }
    const said = detail ? ` ElevenLabs säger: «${detail}»` : '';
    if (/permission/i.test(status + ' ' + detail)) {
      const permission = /\b([a-z_]+_(?:read|write)|text_to_speech)\b/.exec(detail)?.[1];
      throw new VoiceError(
        permission
          ? `Serverns nyckel saknar behörigheten ${permission}.`
          : `Serverns nyckel saknar en behörighet.${said}`,
        'permission',
      );
    }
    if (res.status === 401) throw new VoiceError(`Appens server fick inte läsa in ljudet.${said}`);
    if (res.status === 429) {
      throw new VoiceError(
        'Servern säger stopp: för många anrop just nu. Försök igen senare.',
        'stop',
      );
    }
    throw new VoiceError(`ElevenLabs svarade med ett fel (${res.status}).${said}`);
  }

  private update(patch: Partial<VoiceSettings>): void {
    this.settings.update((s) => ({ ...s, ...patch }));
    void this.storage.set(VOICE_KEY, JSON.stringify(this.settings()));
  }
}
