import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StoryData } from '../models/leggi.models';
import { AiService } from './ai.service';
import { CoverStore } from './cover-store';
import { CoverSupply } from './cover-supply';
import { GeminiService } from './gemini.service';
import { SharedService } from './shared.service';
import { StoryStore } from './story-store';

const book = (id: string, cover?: string): StoryData => ({
  id,
  title: id.toUpperCase(),
  sv: `Om ${id}.`,
  cover,
  names: [],
  lexicon: {},
  chapters: [
    {
      n: 1,
      title: 'Uno',
      sv: '',
      songs: [],
      pages: [
        {
          id: `${id}-01-1`,
          chapter: 1,
          part: 1,
          title: 'Inizio',
          sv: '',
          nota: '',
          level: 1,
          narrator: 'f',
          scene: `Scenen i ${id}.`,
          sentences: [],
          question: { sv: '', options: [], answer: 0 },
        },
      ],
    },
  ],
});

class FakeAi {
  readonly hasKey = signal(true);
  briefs: string[] = [];
  async prose(_system: string, brief: string): Promise<string> {
    this.briefs.push(brief);
    return `Claudes motiv nr ${this.briefs.length}.`;
  }
}

const settle = async () => {
  for (let i = 0; i < 30; i++) {
    TestBed.tick();
    await new Promise((r) => setTimeout(r, 0));
  }
};

describe('omslagen som ritas av sig själva', () => {
  let ai: FakeAi;
  let gemini: GeminiService;
  let covers: CoverStore;
  let supply: CoverSupply;
  let shared: {
    canShare: boolean;
    tried: ReturnType<typeof signal<boolean>>;
    syncing: ReturnType<typeof signal<boolean>>;
    shareCover: ReturnType<typeof vi.fn>;
  };
  let prompts: string[];
  let fail = false;

  beforeEach(async () => {
    prompts = [];
    fail = false;
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (!init?.body) return new Response(JSON.stringify({ models: [] }));
      if (fail)
        return new Response(JSON.stringify({ error: { message: 'Quota.' } }), { status: 429 });
      const body = JSON.parse(String(init.body));
      prompts.push(body.contents[0].parts[0].text);
      return new Response(
        JSON.stringify({
          candidates: [
            { content: { parts: [{ inlineData: { mimeType: 'image/png', data: btoa('png') } }] } },
          ],
        }),
      );
    });
    shared = {
      canShare: true,
      tried: signal(true),
      syncing: signal(false),
      shareCover: vi.fn(async () => undefined),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: AiService, useFactory: () => new FakeAi() },
        { provide: SharedService, useValue: shared },
      ],
    });
    ai = TestBed.inject(AiService) as unknown as FakeAi;
    gemini = TestBed.inject(GeminiService);
    covers = TestBed.inject(CoverStore);
    TestBed.inject(StoryStore).hydrate([book('a', 'Bokens motiv.'), book('b')]);
    supply = TestBed.inject(CoverSupply);
  });

  afterEach(() => vi.unstubAllGlobals());

  it('ritar varje bok som saknar omslag, med en prompt som Claude skriver en gång', async () => {
    await settle();
    expect(Object.keys(covers.covers())).toEqual([]);

    supply.start();
    await settle();
    expect(Object.keys(covers.covers()).sort()).toEqual(['a', 'b']);
    expect(ai.briefs.length).toBe(2);
    expect(ai.briefs[0]).toContain('Scenen i a.');
    expect(ai.briefs[0]).toContain(gemini.template());
    // Mallen först, sedan titeln och Claudes motiv.
    expect(prompts[0].startsWith(gemini.template())).toBe(true);
    expect(prompts[0]).toContain('Titeln: «A»');
    expect(prompts[0]).toContain('Framsidan: Claudes motiv nr 1.');
    expect(gemini.promptFor({ id: 'a', sv: '' })).toEqual({
      text: 'Claudes motiv nr 1.',
      from: 'claude',
    });

    // Ett nytt omslag ritas med den sparade prompten — Claude tillfrågas inte igen.
    await supply.draw(TestBed.inject(StoryStore).stories()[0]);
    expect(ai.briefs.length).toBe(2);
    expect(prompts.at(-1)).toContain('Claudes motiv nr 1.');
  });

  it('använder bokens egen prompt utan Claude-nyckel', async () => {
    ai.hasKey.set(false);
    supply.start();
    await settle();
    expect(ai.briefs).toEqual([]);
    expect(prompts[0]).toContain('Framsidan: Bokens motiv.');
    expect(prompts[1]).toContain('Framsidan: Om b.');
  });

  it('väntar in servern, så att ett delat omslag hämtas i stället, och delar det den ritar', async () => {
    shared.tried.set(false);
    supply.start();
    await settle();
    expect(prompts).toEqual([]);

    shared.tried.set(true);
    shared.syncing.set(true);
    await settle();
    expect(prompts).toEqual([]);

    // Servern hade ett omslag till a — bara b behöver ritas, och det delas sedan.
    await covers.put({ book: 'a', mime: 'image/png', bytes: new Uint8Array([1]) }, true);
    shared.syncing.set(false);
    await settle();
    expect(prompts.length).toBe(1);
    expect(prompts[0]).toContain('Titeln: «B»');
    expect(shared.shareCover).toHaveBeenCalledWith('b');
  });

  it('ritar ändå när det inte finns någon server att vänta på', async () => {
    shared.canShare = false;
    shared.tried.set(false);
    supply.start();
    await settle();
    expect(prompts.length).toBe(2);
  });

  it('står still efter ett fel tills någon ber den försöka igen, och kan stängas av', async () => {
    fail = true;
    supply.start();
    await settle();
    expect(supply.error()).toMatch(/Kvoten/);
    expect(Object.keys(covers.covers())).toEqual([]);

    fail = false;
    gemini.setAuto(false);
    supply.retry();
    await settle();
    expect(Object.keys(covers.covers())).toEqual([]);

    gemini.setAuto(true);
    await settle();
    expect(Object.keys(covers.covers()).length).toBe(2);
  });
});
