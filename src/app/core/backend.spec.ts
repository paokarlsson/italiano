import { TestBed } from '@angular/core/testing';
import Anthropic from '@anthropic-ai/sdk';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AiService, clientOptions, describe as describeError } from './ai.service';
import { BUDGET_ERROR, CLAUDE_URL, GEMINI_URL, VIA_BACKEND, VOICE_URL } from './backend';
import { GeminiError, GeminiService } from './gemini.service';
import { VoiceError, VoiceService } from './voice.service';

/**
 * Vart anropen går: till appens server när ingen egen nyckel är inlagd, och direkt till
 * Anthropic, ElevenLabs och Google när en är det.
 */
describe('appens server', () => {
  let calls: { url: string; headers: Record<string, string>; body: unknown }[];
  let answer: (url: string) => Response;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    calls = [];
    answer = () => Response.json({});
    vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
      calls.push({
        url,
        headers: (init.headers ?? {}) as Record<string, string>,
        body: init.body ? JSON.parse(init.body as string) : null,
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
  });

  describe('Claude', () => {
    it('kan skriva utan egen nyckel, och då via servern', () => {
      const ai = TestBed.inject(AiService);
      expect(ai.hasOwnKey()).toBe(false);
      expect(ai.hasKey()).toBe(true);
      // Ingen riktig nyckel lämnar webbläsaren: bara märket som workern byter ut.
      expect(clientOptions('')).toEqual({
        apiKey: VIA_BACKEND,
        baseURL: CLAUDE_URL,
        dangerouslyAllowBrowser: true,
      });
    });

    it('går direkt till Anthropic med en egen nyckel', () => {
      const ai = TestBed.inject(AiService);
      ai.applySharedKey('sk-ant-egen');
      expect(ai.hasOwnKey()).toBe(true);
      expect(clientOptions(ai.key())).toEqual({
        apiKey: 'sk-ant-egen',
        dangerouslyAllowBrowser: true,
      });
      ai.clearKey();
      expect(ai.hasOwnKey()).toBe(false);
      expect(ai.hasKey()).toBe(true);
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
              model_id: 'eleven_multilingual_v2',
              name: 'Multilingual v2',
              can_do_text_to_speech: true,
              languages: [{ language_id: 'it' }],
            },
          ]);

    it('väljer röster och modell via servern vid starten, utan nyckel och utan att visa kontot', async () => {
      answer = lists;
      const voice = TestBed.inject(VoiceService);
      await voice.load();
      await vi.waitFor(() => expect(voice.ready()).toBe(true));

      expect(voice.hasKey()).toBe(false);
      expect(voice.viaBackend()).toBe(true);
      expect([voice.voiceId('f'), voice.voiceId('m'), voice.modelId()]).toEqual([
        's1',
        'd1',
        'eleven_multilingual_v2',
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

      expect(await voice.speak('Ciao!', 'f')).toEqual(new Uint8Array([1, 2, 3]));
      expect(calls).toEqual([
        {
          url: `${VOICE_URL}/v1/text-to-speech/s1?output_format=mp3_44100_64`,
          headers: { 'Content-Type': 'application/json' },
          body: { text: 'Ciao!', model_id: 'eleven_multilingual_v2' },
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

    it('går direkt till ElevenLabs med en egen nyckel', async () => {
      answer = lists;
      const voice = TestBed.inject(VoiceService);
      await voice.saveKey('sk_egen');
      expect(voice.viaBackend()).toBe(false);
      expect(calls.every((c) => c.url.startsWith('https://api.elevenlabs.io/'))).toBe(true);
      expect(calls.every((c) => c.headers['xi-api-key'] === 'sk_egen')).toBe(true);
    });
  });

  describe('Gemini', () => {
    const image = () =>
      Response.json({
        candidates: [
          { content: { parts: [{ inlineData: { mimeType: 'image/png', data: 'AAAA' } }] } },
        ],
      });

    it('ritar ett omslag via servern utan egen nyckel', async () => {
      answer = image;
      const gemini = TestBed.inject(GeminiService);
      expect(gemini.hasKey()).toBe(false);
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
});
