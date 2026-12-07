import { TestBed } from '@angular/core/testing';
import Anthropic from '@anthropic-ai/sdk';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AiService, clientOptions, describe as describeError } from './ai.service';
import {
  BUDGET_ERROR,
  budgetMessage,
  CLAUDE_URL,
  GEMINI_URL,
  VIA_BACKEND,
  VOICE_URL,
} from './backend';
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
      expect(ai.model()).toBe('claude-sonnet-5-5');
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
});

describe('budgetMessage', () => {
  it('skiljer besökarens del av budgeten från appens hela dagsbudget', () => {
    expect(budgetMessage('your share of the daily budget for this app is used up')).toContain(
      'Din del av dagens budget',
    );
    expect(budgetMessage('the daily budget for this app is used up', ' för ljud')).toBe(
      'Appens dagsbudget för ljud är slut. Den öppnar igen vid midnatt (UTC).',
    );
  });
});
