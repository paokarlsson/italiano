import { TestBed } from '@angular/core/testing';
import Anthropic from '@anthropic-ai/sdk';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AiService, clientOptions, describe as describeError } from './ai.service';
import { AudioStore } from './audio-store';
import { BUDGET_ERROR, CLAUDE_URL, FILES_URL, GEMINI_URL, VIA_BACKEND, VOICE_URL } from './backend';
import { CoverStore } from './cover-store';
import { ServerUploadService } from './server-upload.service';
import { StorageService } from './storage.service';
import { GeminiError, GeminiService } from './gemini.service';
import { VoiceError, VoiceService } from './voice.service';

/** Vart anropen går: alltid till appens server, som håller nycklarna. */
describe('appens server', () => {
  let calls: { url: string; method: string; headers: Record<string, string>; body: unknown }[];
  let answer: (url: string) => Response;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    calls = [];
    answer = () => Response.json({});
    vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
      calls.push({
        url,
        method: init.method ?? 'GET',
        headers: (init.headers ?? {}) as Record<string, string>,
        body: typeof init.body === 'string' ? JSON.parse(init.body) : (init.body ?? null),
      });
      return answer(url);
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('har en adress per tjänst, med appens namn i', () => {
    expect(CLAUDE_URL).toMatch(/^https:\/\/[^/]+\/claude\/italiano$/);
    expect(VOICE_URL).toMatch(/^https:\/\/[^/]+\/tts\/italiano$/);
    expect(GEMINI_URL).toMatch(/^https:\/\/[^/]+\/gemini\/italiano\/v1beta$/);
    expect(FILES_URL).toMatch(/^https:\/\/[^/]+\/files\/italiano$/);
  });

  describe('Claude', () => {
    it('skriver via servern, utan någon nyckel i webbläsaren', () => {
      const ai = TestBed.inject(AiService);
      expect(ai.hasKey()).toBe(true);
      // Ingen riktig nyckel lämnar webbläsaren: bara märket som workern byter ut.
      expect(clientOptions()).toEqual({
        apiKey: VIA_BACKEND,
        baseURL: CLAUDE_URL,
        dangerouslyAllowBrowser: true,
      });
    });

    it('glömmer en egen nyckel och en vald modell från förr', async () => {
      const storage = TestBed.inject(StorageService);
      await storage.init();
      await storage.set(
        'it_companion_ai_v1',
        JSON.stringify({ apiKey: 'sk-ant-egen', model: 'claude-haiku-5-5', auto: false }),
      );
      const ai = TestBed.inject(AiService);
      await ai.load();
      expect(ai.model()).toBe('claude-opus-5-5');
      expect(ai.auto()).toBe(false);
      const saved = await storage.get('it_companion_ai_v1');
      expect(saved).not.toContain('sk-ant-egen');
      expect(saved).not.toContain('haiku');
    });

    it('skiljer serverns slutna dagsbudget från för många anrop', async () => {
      const error = (type: string) =>
        Anthropic.APIError.generate(
          429,
          { type: 'error', error: { type, message: 'nej' } },
          'nej',
          new Headers(),
        );
      const spent = await describeError(error(BUDGET_ERROR));
      expect(spent.problem).toBe('rate-limit');
      expect(spent.message).toContain('dagsbudget');
      expect((await describeError(error('rate_limit_error'))).message).toContain('För många anrop');
    });
  });

  describe('ElevenLabs', () => {
    const lists = (url: string) =>
      url.endsWith('/v1/voices')
        ? Response.json({
            voices: [
              { voice_id: 'd1', name: 'Daniele' },
              { voice_id: 's1', name: 'Samanta' },
            ],
          })
        : Response.json([
            {
              model_id: 'eleven_v4',
              name: 'Eleven v4',
              can_do_text_to_speech: true,
              languages: [{ language_id: 'it' }],
            },
          ]);

    it('väljer röster och modell via servern vid starten, utan nyckel och utan att visa kontot', async () => {
      answer = lists;
      const voice = TestBed.inject(VoiceService);
      await voice.load();
      await vi.waitFor(() => expect(voice.ready()).toBe(true));

      expect(voice.viaBackend()).toBe(true);
      expect([voice.voiceId('f'), voice.voiceId('m'), voice.tag('f')]).toEqual([
        's1',
        'd1',
        'f:s1/eleven_v4',
      ]);
      expect(calls.map((c) => c.url).sort()).toEqual([
        `${VOICE_URL}/v1/models`,
        `${VOICE_URL}/v1/voices`,
      ]);
      expect(calls.every((c) => !('xi-api-key' in c.headers))).toBe(true);
      // Att kontots förbrukning inte går att läsa är inget som saknas hos läsaren.
      expect(voice.missing()).toEqual([]);
    });

    it('läser in via servern, med samma anrop som till ElevenLabs', async () => {
      answer = lists;
      const voice = TestBed.inject(VoiceService);
      await voice.refresh();
      calls = [];
      answer = () => new Response(new Uint8Array([1, 2, 3]));

      expect(await voice.speak('Ciao!', 'f')).toEqual({
        bytes: new Uint8Array([1, 2, 3]),
        tag: 'f:s1/eleven_v4',
      });
      expect(calls).toEqual([
        {
          url: `${VOICE_URL}/v1/text-to-speech/s1?output_format=mp3_44100_64`,
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: { text: 'Ciao!', model_id: 'eleven_v4', language_code: 'it' },
        },
      ]);
    });

    it('säger som det är när dagsbudgeten är slut', async () => {
      answer = lists;
      const voice = TestBed.inject(VoiceService);
      await voice.refresh();
      answer = () =>
        Response.json({ detail: { status: BUDGET_ERROR, message: 'used up' } }, { status: 429 });
      const error = await voice.speak('Ciao!', 'f').catch((e: unknown) => e);
      expect(error).toBeInstanceOf(VoiceError);
      expect((error as VoiceError).message).toContain('dagsbudget');
    });

    it('skickar ett klipp till serverns lager, under rösten och modellen i etiketten', async () => {
      const voice = TestBed.inject(VoiceService);
      answer = () => Response.json({ stored: true }, { status: 201 });
      expect(await voice.upload('f:s1/eleven_v3', 'Ciao a tutti!', new Uint8Array([1, 2]))).toBe(
        'sent',
      );
      expect(calls[0].url).toBe(
        `${VOICE_URL}/v1/clips/s1?model_id=eleven_v3&output_format=mp3_44100_64`,
      );
      expect(calls[0].method).toBe('PUT');
      expect(calls[0].headers['X-Clip-Text']).toBe('Ciao%20a%20tutti!');
      expect('xi-api-key' in calls[0].headers).toBe(false);

      answer = () => Response.json({ stored: false });
      expect(await voice.upload('m:d1/eleven_v3', 'Ciao', new Uint8Array([1]))).toBe('kept');
      await expect(voice.upload('trasig', 'Ciao', new Uint8Array([1]))).rejects.toThrow(VoiceError);
    });
  });

  describe('Gemini', () => {
    const image = () =>
      Response.json({
        candidates: [
          { content: { parts: [{ inlineData: { mimeType: 'image/png', data: 'AAAA' } }] } },
        ],
      });

    it('ritar ett omslag via servern', async () => {
      answer = image;
      const gemini = TestBed.inject(GeminiService);
      expect(gemini.canDraw()).toBe(true);

      const drawn = await gemini.generate('Una valigia blu');
      expect(drawn.mime).toBe('image/png');
      expect(calls).toHaveLength(1);
      expect(calls[0].url).toBe(`${GEMINI_URL}/models/${gemini.model()}:generateContent`);
      expect('x-goog-api-key' in calls[0].headers).toBe(false);
    });

    it('säger som det är när dagsbudgeten är slut', async () => {
      answer = () =>
        Response.json(
          { error: { code: 429, status: BUDGET_ERROR, message: 'used up' } },
          { status: 429 },
        );
      const error = await TestBed.inject(GeminiService)
        .generate('Una valigia blu')
        .catch((e: unknown) => e);
      expect(error).toBeInstanceOf(GeminiError);
      expect((error as GeminiError).message).toContain('dagsbudget');
    });
  });

  describe('uppskickning', () => {
    it('skickar ljudet och omslagen i webbläsaren till servern, och slutar när den säger stopp', async () => {
      const store = TestBed.inject(AudioStore);
      const covers = TestBed.inject(CoverStore);
      await store.put('f:s1/eleven_v3', [{ text: 'Ciao', bytes: new Uint8Array([1]) }], false);
      await store.put('m:d1/eleven_v3', [{ text: 'Grazie', bytes: new Uint8Array([2]) }], true);
      await covers.put({ book: 'ai-abc', mime: 'image/png', bytes: new Uint8Array([3]) }, false);
      const up = TestBed.inject(ServerUploadService);
      expect(up.possible()).toBe(true);

      answer = (url) =>
        url.includes('/d1?')
          ? Response.json({ stored: false })
          : Response.json({ stored: true }, { status: 201 });
      expect(await up.upload()).toEqual({ sent: 2, kept: 1, failed: 0 });
      const cover = calls.find((c) => c.url.startsWith(FILES_URL));
      expect(cover?.url).toBe(`${FILES_URL}/covers/ai-abc`);
      expect(cover?.method).toBe('PUT');
      expect(cover?.headers['Content-Type']).toBe('image/png');
      expect(up.progress()).toBeNull();

      calls = [];
      answer = () =>
        Response.json({ detail: { status: 'proxy', message: 'slow down' } }, { status: 429 });
      const stopped = await up.upload();
      expect(stopped.sent + stopped.kept).toBe(0);
      expect(stopped.failed).toBe(3);
    });
  });
});
