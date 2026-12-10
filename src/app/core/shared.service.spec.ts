import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LettureData, StoryData, UserText } from '../models/leggi.models';
import { FILES_URL } from './backend';
import { CoverStore } from './cover-store';
import { LeggiService } from './leggi.service';
import { SharedService } from './shared.service';
import { StorageService } from './storage.service';
import { StoryStore } from './story-store';

const data: LettureData = {
  names: [],
  lexicon: { ciao: { p: 'D4', sv: 'hej' } },
  texts: [
    {
      id: 'uno',
      title: 'uno',
      sv: '',
      nota: '',
      level: 1,
      sentences: [{ it: 'Ciao.', sv: '' }],
      question: { sv: '?', options: ['a', 'b'], answer: 0 },
    },
  ],
};

const text = (id: string, extra: Partial<UserText> = {}): UserText => ({
  ...data.texts[0],
  id,
  title: id,
  level: 2,
  source: 'ai',
  createdAt: 1,
  lexicon: { ciao: { p: 'D4', sv: 'hej' } },
  ...extra,
});

const book = (id: string, planned = 1): StoryData => ({
  id,
  title: id,
  sv: '',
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
          ...data.texts[0],
          id: `${id}-01-1`,
          chapter: 1,
          part: 1,
          level: 1,
          narrator: 'f',
          scene: 'Scen.',
          lexicon: { ciao: { p: 'D4', sv: 'hej' } },
        },
      ],
    },
  ],
  own: {
    topic: '',
    level: 3,
    createdAt: 1,
    cast: '',
    plan: [
      {
        n: 1,
        title: 'Uno',
        sv: '',
        pages: Array.from({ length: planned }, (_, i) => ({
          title: `p${i}`,
          sv: '',
          scene: 'Scen.',
          narrator: 'f' as const,
        })),
      },
    ],
  },
});

/** Appens server i minnet: det delade skrivs en gång och listas, som i workern. */
class FakeServer {
  files = new Map<string, { body: string | Uint8Array; type: string }>();
  calls: { method: string; path: string }[] = [];
  down = false;
  /** Sorterna servern tar emot — en äldre worker känner inte till texter och böcker. */
  kinds = ['covers', 'texts', 'books'];
  /** Med granskning väntar det som publiceras tills det godkänns. */
  review = false;
  pending = new Set<string>();
  /** Id som ägaren har tagit bort, som listan nämner under `removed`. */
  removed: string[] = [];
  reports: { path: string; reason: string }[] = [];

  handle = async (url: string, init: RequestInit = {}): Promise<Response> => {
    const method = init.method ?? 'GET';
    const path = url.slice(FILES_URL.length);
    this.calls.push({ method, path });
    if (this.down) throw new TypeError('offline');
    if (method === 'POST' && path.startsWith('/report/')) {
      const target = path.slice('/report'.length);
      if (!this.files.has(target) || this.pending.has(target)) {
        return Response.json({ error: { message: 'not found' } }, { status: 404 });
      }
      this.reports.push({ path: target, reason: JSON.parse(String(init.body)).reason });
      return Response.json({ reported: true }, { status: 201 });
    }
    if (method === 'PUT') {
      if (!this.kinds.includes(path.split('/')[1])) {
        return Response.json({ error: { message: 'not found' } }, { status: 404 });
      }
      if (this.files.has(path)) return Response.json({ stored: false });
      const body = init.body instanceof ArrayBuffer ? new Uint8Array(init.body) : String(init.body);
      this.files.set(path, {
        body,
        type: (init.headers as Record<string, string>)['Content-Type'],
      });
      const shared = !path.startsWith('/covers/');
      if (shared && this.review) this.pending.add(path);
      return Response.json(
        shared ? { stored: true, status: this.review ? 'pending' : 'published' } : { stored: true },
        { status: 201 },
      );
    }
    const list = /^\/(texts|books)$/.exec(path);
    if (list) {
      const items = [...this.files.keys()]
        .filter((k) => k.startsWith(`/${list[1]}/`) && !this.pending.has(k))
        .map((k) => ({ id: k.split('/')[2], level: 1, title: '', createdAt: '' }));
      return Response.json({ items, removed: this.removed });
    }
    const file = this.pending.has(path) ? undefined : this.files.get(path);
    if (!file) return Response.json({ error: { message: 'not found' } }, { status: 404 });
    return new Response(typeof file.body === 'string' ? file.body : file.body.slice(), {
      headers: { 'Content-Type': file.type },
    });
  };

  publish(kind: string, id: string, body: unknown): void {
    this.files.set(`/${kind}/${id}`, { body: JSON.stringify(body), type: 'application/json' });
  }
}

describe('SharedService', () => {
  let shared: SharedService;
  let server: FakeServer;
  let leggi: LeggiService;
  let stories: StoryStore;
  let covers: CoverStore;

  beforeEach(() => {
    server = new FakeServer();
    vi.stubGlobal('fetch', server.handle);
    leggi = TestBed.inject(LeggiService);
    leggi.hydrate(data);
    stories = TestBed.inject(StoryStore);
    covers = TestBed.inject(CoverStore);
    shared = TestBed.inject(SharedService);
  });

  afterEach(() => vi.unstubAllGlobals());

  it('hämtar det som andra har publicerat, en gång — det som tas bort kommer inte tillbaka', async () => {
    server.publish('texts', 'ai-a', text('ai-a', { title: 'Andras' }));
    server.publish('texts', 'ai-trasig', { ...text('ai-trasig'), sentences: [] });
    server.publish('books', 'bok-annan', book('bok-annan'));
    server.files.set('/covers/bok-annan', { body: new Uint8Array([7]), type: 'image/png' });

    await shared.sync();
    expect(shared.tried()).toBe(true);
    expect(shared.error()).toBe('');
    const got = leggi.userTexts().find((t) => t.id === 'ai-a');
    expect(got?.source).toBe('shared');
    expect(leggi.userTexts().some((t) => t.id === 'ai-trasig')).toBe(false);
    expect(stories.book('bok-annan')?.own?.shared).toBe(true);
    expect(covers.covers()['bok-annan']?.pub).toBe(true);
    expect(shared.sharedTexts()).toBe(1);
    expect(shared.sharedBooks()).toBe(1);

    leggi.removeUserText('ai-a');
    server.calls = [];
    await shared.sync();
    expect(leggi.userTexts().some((t) => t.id === 'ai-a')).toBe(false);
    expect(server.calls.filter((c) => c.path.startsWith('/texts/'))).toEqual([]);
  });

  it('rör inte en text som redan finns här', async () => {
    leggi.addUserText(text('ai-egen', { title: 'Min' }));
    server.publish('texts', 'ai-egen', text('ai-egen', { title: 'Ersatt' }));
    await shared.sync();
    expect(leggi.userTexts().find((t) => t.id === 'ai-egen')?.title).toBe('Min');
  });

  it('publicerar en egen text från Claude, men aldrig en inklistrad eller en hämtad', async () => {
    leggi.addUserText(text('ai-1'));
    leggi.addUserText(text('paste-1', { source: 'paste', level: null }));
    leggi.addUserText(text('ai-delad', { source: 'shared' }));
    const find = (id: string) => leggi.userTexts().find((t) => t.id === id)!;
    expect(shared.canPublishText(find('ai-1'))).toBe(true);
    expect(shared.canPublishText(find('paste-1'))).toBe(false);
    expect(shared.canPublishText(find('ai-delad'))).toBe(false);

    expect(await shared.publishText('paste-1')).toBe(false);
    expect(await shared.publishText('ai-1')).toBe(true);
    expect(JSON.parse(server.files.get('/texts/ai-1')!.body as string).id).toBe('ai-1');
    expect(shared.isPublished('ai-1')).toBe(true);
    expect(shared.canPublishText(find('ai-1'))).toBe(false);
    expect(shared.publishing()).toBeNull();
  });

  it('publicerar egna texter av sig självt, tyst, och prövar inte om ett fel i samma besök', async () => {
    const settle = async () => {
      for (let i = 0; i < 20; i++) {
        TestBed.tick();
        await Promise.resolve();
        await new Promise((r) => setTimeout(r));
      }
    };
    leggi.addUserText(text('ai-1'));
    leggi.addUserText(text('paste-1', { source: 'paste', level: null }));
    await settle();
    // Inget publiceras innan läget är inläst och bakgrunden har startat.
    expect(server.files.has('/texts/ai-1')).toBe(false);

    shared.startAuto();
    await settle();
    expect(server.files.has('/texts/ai-1')).toBe(true);
    expect(server.files.has('/texts/paste-1')).toBe(false);
    expect(shared.isPublished('ai-1')).toBe(true);

    server.down = true;
    leggi.addUserText(text('ai-2'));
    await settle();
    const tries = server.calls.filter((c) => c.path === '/texts/ai-2').length;
    expect(tries).toBe(1);
    expect(shared.isPublished('ai-2')).toBe(false);
    expect(shared.error()).toBe('');
  });

  it('publicerar en bok som är skriven klart, med omslaget — omslaget väntar på boken', async () => {
    stories.saveBook(book('bok-klar'));
    stories.saveBook(book('bok-halv', 2));
    await covers.put({ book: 'bok-klar', mime: 'image/png', bytes: new Uint8Array([1]) }, false);
    expect(shared.pendingBooks().map((b) => b.id)).toEqual(['bok-klar']);
    expect(await shared.publishBook('bok-halv')).toBe(false);

    // Ett nyritat omslag till en opublicerad egen bok delas inte än.
    await shared.shareCover('bok-klar');
    expect(server.files.has('/covers/bok-klar')).toBe(false);

    expect(await shared.publishBook('bok-klar')).toBe(true);
    expect(server.files.has('/books/bok-klar')).toBe(true);
    expect(server.files.get('/covers/bok-klar')?.type).toBe('image/png');
    expect(shared.pendingBooks()).toEqual([]);
  });

  it('publicerar en uppföljare utan läsarens omdöme om boken före', async () => {
    const base = book('bok-forts');
    const sequel = { id: 'bok-1', title: 'Ettan', sv: '', cast: '', scenes: [], ending: [] };
    stories.saveBook({ ...base, own: { ...base.own!, sequel: { ...sequel, review: 'Hemligt' } } });
    expect(await shared.publishBook('bok-forts')).toBe(true);
    const sent = JSON.parse(server.files.get('/books/bok-forts')!.body as string);
    expect(sent.own.sequel.title).toBe('Ettan');
    expect(sent.own.sequel.review).toBeUndefined();
    // Den egna boken behåller omdömet.
    expect(stories.book('bok-forts')?.own?.sequel?.review).toBe('Hemligt');
  });

  it('publicerar inte en egen uppföljare när någon annan redan har delat en till samma bok', async () => {
    const sequel = { id: 'bok-1', title: 'Ettan', sv: '', cast: '', scenes: [], ending: [] };
    const mine = book('bok-min');
    stories.saveBook({ ...mine, own: { ...mine.own!, sequel } });
    expect(shared.pendingBooks().map((b) => b.id)).toEqual(['bok-min']);

    const theirs = book('bok-deras');
    server.publish('books', 'bok-deras', { ...theirs, own: { ...theirs.own!, sequel } });
    await shared.sync();
    expect(shared.pendingBooks()).toEqual([]);
    expect(await shared.publishBook('bok-min')).toBe(false);
  });

  it('delar ett omslag till en bok som följer med appen direkt', async () => {
    stories.hydrate([{ ...book('valigia'), own: undefined }]);
    await covers.put({ book: 'valigia', mime: 'image/png', bytes: new Uint8Array([2]) }, false);
    await shared.shareCover('valigia');
    expect(server.files.has('/covers/valigia')).toBe(true);
  });

  it('säger vad som gick fel, och hämtar ändå inget halvt', async () => {
    server.down = true;
    await shared.sync();
    expect(shared.tried()).toBe(true);
    expect(shared.error()).toMatch(/uppkopplingen/);

    leggi.addUserText(text('ai-1'));
    expect(await shared.publishText('ai-1')).toBe(false);
    expect(shared.isPublished('ai-1')).toBe(false);
    expect(shared.error()).toMatch(/uppkopplingen/);
  });

  it('räknar inte en publicering som servern inte tog emot', async () => {
    server.kinds = ['covers'];
    leggi.addUserText(text('ai-1'));
    expect(await shared.publishText('ai-1')).toBe(false);
    expect(shared.isPublished('ai-1')).toBe(false);
    expect(shared.error()).toMatch(/tar inte emot/);

    stories.saveBook(book('bok-klar'));
    expect(await shared.publishBook('bok-klar')).toBe(false);
    expect(shared.pendingBooks().map((b) => b.id)).toEqual(['bok-klar']);
  });

  it('säger att det som publiceras väntar på granskning, tills det står i listan', async () => {
    server.review = true;
    leggi.addUserText(text('ai-1'));
    expect(await shared.publishText('ai-1')).toBe(true);
    expect(shared.isPublished('ai-1')).toBe(true);
    expect(shared.isWaiting('ai-1')).toBe(true);
    expect(shared.sentMessage('ai-1', 'Uno')).toContain('när den är godkänd');

    // Godkänd: den står i listan, och väntar inte längre.
    server.pending.clear();
    await shared.sync();
    expect(shared.isWaiting('ai-1')).toBe(false);
    expect(shared.sentMessage('ai-1', 'Uno')).toBe('«Uno» är publicerad');
  });

  it('tar bort hämtade texter och böcker som har tagits bort på servern, men inte egna', async () => {
    server.publish('texts', 'shared-1', text('shared-1'));
    server.publish('books', 'shared-b', book('shared-b'));
    await shared.sync();
    expect(leggi.userTexts().some((t) => t.id === 'shared-1')).toBe(true);
    expect(stories.books().some((b) => b.id === 'shared-b')).toBe(true);
    leggi.addUserText(text('own-1'));
    expect(await shared.publishText('own-1')).toBe(true);

    server.files.clear();
    server.removed = ['shared-1', 'shared-b', 'own-1'];
    await shared.sync();
    expect(leggi.userTexts().map((t) => t.id)).toEqual(['own-1']);
    expect(stories.books().some((b) => b.id === 'shared-b')).toBe(false);
  });

  it('anmäler en hämtad text och tar bort den här, och den kommer inte tillbaka', async () => {
    server.publish('texts', 'shared-1', text('shared-1'));
    await shared.sync();
    expect(await shared.report('texts', 'shared-1', 'Den är elak.')).toBe(true);
    expect(server.reports).toEqual([{ path: '/texts/shared-1', reason: 'Den är elak.' }]);
    expect(leggi.userTexts().some((t) => t.id === 'shared-1')).toBe(false);
    await shared.sync();
    expect(leggi.userTexts().some((t) => t.id === 'shared-1')).toBe(false);

    server.down = true;
    expect(await shared.report('texts', 'shared-2', '')).toBe(false);
    expect(shared.error()).toContain('Kom inte fram');
  });

  it('räknar det som publicerades i det gamla biblioteket som publicerat', async () => {
    const storage = TestBed.inject(StorageService);
    await storage.init();
    await storage.set('it_companion_library_v1', JSON.stringify({ published: ['ai-gammal'] }));
    await shared.load();
    expect(shared.isPublished('ai-gammal')).toBe(true);
  });
});
