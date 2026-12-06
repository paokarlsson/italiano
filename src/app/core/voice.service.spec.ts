import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VoiceService } from './voice.service';

/** ElevenLabs bakom appens server, i minnet: rösterna, modellerna och inläsningen. */
function fakeApi(
  opts: { voices?: string[]; subscription?: number; only?: 'tts'; invalid?: boolean } = {},
) {
  const calls: { url: string; body?: unknown }[] = [];
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit = {}) => {
      calls.push({ url, body: init.body ? JSON.parse(String(init.body)) : undefined });
      const path = new URL(url).pathname.replace(/^\/tts\/italiano/, '');
      if (opts.invalid) {
        return json({ detail: { status: 'invalid_api_key', message: 'Invalid API key' } }, 401);
      }
      const need = {
        '/v1/voices': 'voices_read',
        '/v1/models': 'models_read',
        '/v1/user/subscription': 'user_read',
      }[path];
      if (opts.only === 'tts' && need) {
        return json(
          {
            detail: {
              status: 'missing_permissions',
              message: `The API key you used is missing the permission ${need} to execute this operation.`,
            },
          },
          401,
        );
      }
      if (path === '/v1/voices') {
        return json({
          voices: (opts.voices ?? ['Rachel', 'Samanta – Italian', 'Daniele']).map((name, i) => ({
            voice_id: `v${i}`,
            name,
          })),
        });
      }
      if (path === '/v1/models') {
        return json([
          {
            model_id: 'eleven_v4',
            name: 'Flash',
            can_do_text_to_speech: true,
            languages: [{ language_id: 'it' }],
            model_rates: { character_cost_multiplier: 0.5 },
          },
          { model_id: 'en', name: 'English', can_do_text_to_speech: true, languages: [] },
        ]);
      }
      if (path === '/v1/user/subscription') {
        return opts.subscription === undefined
          ? json({ detail: 'missing permission' }, 401)
          : json({
              character_count: opts.subscription,
              character_limit: 100000,
              next_character_count_reset_unix: 1_800_000_000,
            });
      }
      if (path.startsWith('/v1/text-to-speech/')) return new Response(new Uint8Array([1, 2, 3]));
      return json({}, 404);
    }),
  );
  return calls;
}

describe('VoiceService', () => {
  let voice: VoiceService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    voice = TestBed.inject(VoiceService);
  });

  afterEach(() => vi.unstubAllGlobals());

  it('väljer Samanta och Daniele om de finns, och bara modeller som kan italienska', async () => {
    fakeApi({ subscription: 1200 });
    await voice.refresh();
    expect(voice.voiceId('f')).toBe('v1');
    expect(voice.voiceId('m')).toBe('v2');
    expect(voice.models().map((m) => [m.id, m.rate])).toEqual([['eleven_v4', 0.5]]);
    expect(voice.ready()).toBe(true);
    expect(voice.tag('m')).toBe('m:v2/eleven_v4');
  });

  it('väljer två olika röster när de önskade saknas', async () => {
    fakeApi({ voices: ['Rachel', 'Adam'] });
    await voice.refresh();
    expect([voice.voiceId('f'), voice.voiceId('m')].sort()).toEqual(['v0', 'v1']);
  });

  it('läser in med rätt röst och räknar krediterna med modellens pris', async () => {
    const calls = fakeApi();
    await voice.refresh();
    await voice.speak('Ciao!', 'm');
    await voice.speak('Buongiorno.', 'f');

    const tts = calls.filter((c) => c.url.includes('/text-to-speech/'));
    expect(tts.map((c) => new URL(c.url).pathname)).toEqual([
      '/tts/italiano/v1/text-to-speech/v2',
      '/tts/italiano/v1/text-to-speech/v1',
    ]);
    expect(tts[0].body).toEqual({
      text: 'Ciao!',
      model_id: 'eleven_v4',
      language_code: 'it',
    });
    expect(voice.characters()).toBe(16);
    expect(voice.credits()).toBe(8);
    expect(voice.guessed()).toBe(false);
  });

  it('klarar en servernyckel som bara får läsa in tal, och säger vad den inte får läsa', async () => {
    const calls = fakeApi({ only: 'tts' });
    await voice.refresh();
    expect(voice.missing()).toEqual(['voices_read', 'models_read']);
    // Utan röstlista väljs rösterna för hand; modellen är alltid densamma.
    expect(voice.voices()).toEqual([]);
    expect(voice.ready()).toBe(false);
    voice.setVoice('f', 'samanta-id');
    voice.setVoice('m', 'daniele-id');
    expect(voice.ready()).toBe(true);

    await voice.speak('Ciao!', 'f');
    const tts = calls.filter((c) => c.url.includes('/text-to-speech/'));
    expect(tts[0].body).toEqual({ text: 'Ciao!', model_id: 'eleven_v4', language_code: 'it' });
    expect(voice.guessed()).toBe(true);
  });

  it('säger varför när servern inte släpps in hos ElevenLabs', async () => {
    fakeApi({ invalid: true });
    await expect(voice.refresh()).rejects.toThrow(
      'Appens server fick inte läsa in ljudet. ElevenLabs säger: «Invalid API key»',
    );
  });

  it('går alltid via servern, utan nyckel i anropen', async () => {
    const calls = fakeApi();
    await voice.refresh();
    expect(calls.every((c) => c.url.includes('/tts/italiano/'))).toBe(true);
  });

  it('tar ett klipp som servern har från v3, under v3, och räknar det inte som inläst', async () => {
    fakeApi();
    await voice.refresh();
    vi.stubGlobal(
      'fetch',
      async () =>
        new Response(new Uint8Array([7]), {
          headers: { 'X-Source': 'cache', 'X-Clip-Model': 'eleven_v3' },
        }),
    );
    expect(await voice.speak('Ciao!', 'f')).toEqual({
      bytes: new Uint8Array([7]),
      tag: 'f:v1/eleven_v3',
    });
    expect(voice.characters()).toBe(0);
    expect(voice.tags('f')).toEqual(['f:v1/eleven_v4', 'f:v1/eleven_v3']);
  });

  it('räknar en kredit per tecken, och säger det, när priset inte är känt', async () => {
    fakeApi();
    await voice.refresh();
    voice.models.set([]);
    await voice.speak('Ciao!', 'f');
    expect(voice.credits()).toBe(5);
    expect(voice.guessed()).toBe(true);
  });
});
