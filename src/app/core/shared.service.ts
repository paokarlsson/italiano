import { computed, inject, Injectable, signal } from '@angular/core';
import { StoryData, UserText } from '../models/leggi.models';
import { pagesLeft } from './ai-book';
import { FILES_URL } from './backend';
import { CoverStore } from './cover-store';
import { LeggiService } from './leggi.service';
import { readable, readableBook } from './shared-check';
import { StorageService } from './storage.service';
import { StoryStore } from './story-store';

const SHARED_KEY = 'it_companion_shared_v1';
/** Det gamla bibliotekets bokföring: det som publicerades där räknas som publicerat. */
const OLD_LIBRARY_KEY = 'it_companion_library_v1';
/** Så länge sidan ska ha legat i bakgrunden innan det delade läses av igen. */
const RESYNC_MS = 10 * 60 * 1000;

interface SharedState {
  /** Id för texterna och böckerna som är publicerade härifrån. */
  published: string[];
  /** Id för det som redan är hämtat — en hämtad text som läsaren tar bort kommer inte tillbaka. */
  fetched: string[];
}

/** En rad i serverns lista över det som är publicerat. */
interface Listed {
  id: string;
  level: number | null;
  title: string;
  createdAt: string;
}

/** Ett fel med en förklaring som går att visa. */
export class SharedError extends Error {}

/** Sant om texten kan publiceras: skriven av Claude, med en nivå. Inklistrat publiceras aldrig. */
export function publishableText(text: UserText): boolean {
  return (
    text.source === 'ai' && Number.isInteger(text.level) && text.level! >= 1 && text.level! <= 7
  );
}

/**
 * Det som läsarna delar med varandra, på appens server: texter och böcker som någon har
 * publicerat, och omslagen. Vem som helst kan publicera, utan inloggning. Det som ligger på
 * servern skrivs bara en gång — ingen kan skriva över någon annans text, bok eller omslag.
 *
 * Det delade hämtas av sig självt när appen öppnas och när den kommer tillbaka efter en
 * stund. Ljudet behöver inte delas ut här: uppläsningen går genom servern, som har varje
 * klipp som någon redan har läst in.
 */
@Injectable({ providedIn: 'root' })
export class SharedService {
  private readonly storage = inject(StorageService);
  private readonly leggi = inject(LeggiService);
  private readonly stories = inject(StoryStore);
  private readonly covers = inject(CoverStore);

  private readonly state = signal<SharedState>({ published: [], fetched: [] });
  /** Böcker utan omslag på servern, i den här sessionen — de frågas inte efter igen. */
  private readonly noCover = new Set<string>();
  private lastSync = 0;

  /** Sant när det finns en server att dela genom. */
  readonly canShare = !!FILES_URL;
  /** Sant när ett försök att läsa av servern är avslutat — lyckat eller inte. */
  readonly tried = signal(false);
  readonly syncing = signal(false);
  /** Texten eller boken som publiceras just nu. */
  readonly publishing = signal<string | null>(null);
  readonly error = signal('');

  /** Hur mycket som är hämtat från andra. */
  readonly sharedTexts = computed(
    () => this.leggi.userTexts().filter((t) => t.source === 'shared').length,
  );
  readonly sharedBooks = computed(() => this.stories.books().filter((b) => b.own?.shared).length);

  /**
   * Egna böcker som är skrivna klart men inte publicerade, äldst först. En bok som hämtats
   * från någon annan publiceras inte igen. En bok får bara en delad uppföljare: har någon
   * annan redan publicerat en till samma bok, publiceras inte den egna.
   */
  readonly pendingBooks = computed(() => {
    const published = new Set(this.state().published);
    const sharedSequels = new Set(
      this.stories
        .books()
        .filter((b) => b.own?.shared && b.own.sequel)
        .map((b) => b.own!.sequel!.id),
    );
    return this.stories
      .books()
      .filter(
        (b) =>
          b.own &&
          !b.own.shared &&
          !published.has(b.id) &&
          !(b.own.sequel && sharedSequels.has(b.own.sequel.id)) &&
          b.chapters.length > 0 &&
          !pagesLeft(b).length,
      )
      .sort((a, b) => a.own!.createdAt - b.own!.createdAt);
  });

  async load(): Promise<void> {
    const read = async <T>(key: string): Promise<Partial<T>> => {
      try {
        return JSON.parse((await this.storage.get(key)) ?? '{}') as Partial<T>;
      } catch {
        return {};
      }
    };
    const own = await read<SharedState>(SHARED_KEY);
    const old = await read<{ published: string[] }>(OLD_LIBRARY_KEY);
    this.state.set({
      published: [...new Set([...(own.published ?? []), ...(old.published ?? [])])],
      fetched: own.fetched ?? [],
    });
  }

  /** Sant om texten eller boken är publicerad härifrån. */
  isPublished(id: string): boolean {
    return this.state().published.includes(id);
  }

  /** Sant om texten går att publicera och inte redan är det. */
  canPublishText(text: UserText): boolean {
    return this.canShare && publishableText(text) && !this.isPublished(text.id);
  }

  /**
   * Hämtar automatiskt: nu, och när sidan kommer tillbaka i förgrunden efter en stund — så
   * att det som publicerats sedan sist kommer in utan omladdning.
   */
  startAuto(): void {
    void this.sync();
    if (typeof document === 'undefined') return;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && Date.now() - this.lastSync > RESYNC_MS) {
        void this.sync();
      }
    });
  }

  /**
   * Läser av servern och hämtar det som är nytt: texterna, böckerna och omslagen till böcker
   * som saknar ett. Tyst om det inte går — det som redan är hämtat fungerar som vanligt.
   */
  async sync(): Promise<void> {
    if (!this.canShare || this.syncing()) return;
    this.syncing.set(true);
    this.lastSync = Date.now();
    try {
      const [texts, books] = await Promise.all([this.list('texts'), this.list('books')]);
      await this.addTexts(texts);
      await this.addBooks(books);
      await this.fetchCovers();
      this.error.set('');
    } catch (e) {
      this.error.set(explain(e, 'Det delade gick inte att hämta.'));
    } finally {
      this.tried.set(true);
      this.syncing.set(false);
    }
  }

  /** Publicerar en egen text från Claude. Returnerar sant när den ligger på servern. */
  async publishText(id: string): Promise<boolean> {
    const text = this.leggi.userTexts().find((t) => t.id === id);
    if (!text || !this.canPublishText(text) || this.publishing()) return false;
    return this.publish(id, () => this.put('texts', id, text));
  }

  /**
   * Publicerar en egen bok som är skriven klart, med sitt omslag om det finns ett. Returnerar
   * sant när boken ligger på servern.
   */
  async publishBook(id: string): Promise<boolean> {
    const book = this.pendingBooks().find((b) => b.id === id);
    if (!book || this.publishing()) return false;
    // Läsarens omdöme om boken före en uppföljare är läsarens eget och följer inte med.
    const sequel = book.own?.sequel;
    const body = sequel
      ? { ...book, own: { ...book.own!, sequel: { ...sequel, review: undefined } } }
      : book;
    return this.publish(id, async () => {
      await this.put('books', id, body);
      // Omslaget är en bonus: kommer det inte fram är boken ändå publicerad.
      await this.putCover(id).catch(() => undefined);
    });
  }

  /**
   * Delar ett omslag som just har ritats, så att ingen annan behöver rita det. Omslaget till
   * en egen bok som inte är publicerad väntar på boken. Tyst om det inte går.
   */
  async shareCover(book: string): Promise<void> {
    const story = this.stories.stories().find((s) => s.id === book);
    if (!this.canShare || !story) return;
    if (story.own && !story.own.shared && !this.isPublished(book)) return;
    await this.putCover(book).catch(() => undefined);
  }

  private async publish(id: string, task: () => Promise<void>): Promise<boolean> {
    this.publishing.set(id);
    this.error.set('');
    try {
      await task();
      this.remember({ published: [id] });
      return true;
    } catch (e) {
      this.error.set(explain(e, 'Publiceringen gick fel.'));
      return false;
    } finally {
      this.publishing.set(null);
    }
  }

  /** Lägger in de delade texterna som inte finns här. En text som redan finns rörs inte. */
  private async addTexts(items: readonly Listed[]): Promise<void> {
    const fetched = new Set(this.state().fetched);
    const have = new Set(this.leggi.userTexts().map((t) => t.id));
    for (const item of items) {
      if (fetched.has(item.id) || have.has(item.id) || this.leggi.text(item.id)) continue;
      const text = await this.get<UserText>('texts', item.id);
      if (text && text.id === item.id && readable(text)) {
        this.leggi.addUserText({ ...text, source: 'shared' });
      }
      this.remember({ fetched: [item.id] });
    }
  }

  /**
   * Lägger in de delade böckerna, märkta som hämtade. En bok som redan finns — eller har
   * samma id som en följetong i appen — rörs inte.
   */
  private async addBooks(items: readonly Listed[]): Promise<void> {
    const fetched = new Set(this.state().fetched);
    const have = new Set(this.stories.stories().map((s) => s.id));
    for (const item of items) {
      if (fetched.has(item.id) || have.has(item.id)) continue;
      const book = await this.get<StoryData>('books', item.id);
      if (book && book.id === item.id && readableBook(book)) {
        this.stories.saveBook({ ...book, own: { ...book.own!, shared: true } });
      }
      this.remember({ fetched: [item.id] });
    }
  }

  /** Hämtar omslagen som finns på servern till böcker som saknar ett här. */
  private async fetchCovers(): Promise<void> {
    const have = this.covers.covers();
    for (const story of this.stories.stories()) {
      if (have[story.id] || this.noCover.has(story.id)) continue;
      const res = await this.send(`${FILES_URL}/covers/${encodeURIComponent(story.id)}`);
      if (res.status === 404) {
        this.noCover.add(story.id);
        continue;
      }
      const mime = (res.headers.get('Content-Type') ?? '').split(';')[0];
      await this.covers.put(
        { book: story.id, mime, bytes: new Uint8Array(await res.arrayBuffer()) },
        true,
      );
    }
  }

  private async putCover(book: string): Promise<void> {
    const cover = this.covers.all().find((c) => c.book === book);
    if (!cover) return;
    await this.write(`${FILES_URL}/covers/${encodeURIComponent(book)}`, {
      method: 'PUT',
      headers: { 'Content-Type': cover.mime },
      body: cover.bytes.slice().buffer,
    });
  }

  private async list(kind: 'texts' | 'books'): Promise<Listed[]> {
    const res = await this.send(`${FILES_URL}/${kind}`);
    const { items } = (await res.json()) as { items?: Listed[] };
    return Array.isArray(items) ? items.filter((i) => typeof i?.id === 'string') : [];
  }

  /** En text eller bok, eller null om den inte finns (längre). */
  private async get<T>(kind: 'texts' | 'books', id: string): Promise<T | null> {
    const res = await this.send(`${FILES_URL}/${kind}/${encodeURIComponent(id)}`);
    if (res.status === 404) return null;
    try {
      return (await res.json()) as T;
    } catch {
      return null;
    }
  }

  private async put(kind: 'texts' | 'books', id: string, body: unknown): Promise<void> {
    await this.write(`${FILES_URL}/${kind}/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  }

  /**
   * Ett anrop som lägger något på servern. Bara 201 (nytt) och 200 (fanns redan) räknas som
   * att det ligger där — en 404 betyder att servern inte tar emot sorten, och då är det inte
   * publicerat.
   */
  private async write(url: string, init: RequestInit): Promise<void> {
    const res = await this.send(url, { ...init, method: 'PUT' });
    if (res.status !== 200 && res.status !== 201) {
      throw new SharedError('Servern tar inte emot det just nu. Försök igen senare.');
    }
  }

  /** Ett anrop till servern. 404 lämnas åt den som frågar; andra fel blir ett `SharedError`. */
  private async send(url: string, init: RequestInit = {}): Promise<Response> {
    let res: Response;
    try {
      res = await fetch(url, init);
    } catch {
      throw new SharedError('Kom inte fram till appens server. Kontrollera uppkopplingen.');
    }
    if (res.ok || res.status === 404) return res;
    if (res.status === 429) {
      throw new SharedError('Servern tar inte emot mer just nu. Försök igen om en stund.');
    }
    let detail = '';
    try {
      detail = ((await res.json()) as { error?: { message?: string } }).error?.message ?? '';
    } catch {
      /* inget läsbart svar */
    }
    throw new SharedError(
      `Servern sa nej (${res.status}${detail ? `: ${detail}` : ''}). Försök igen senare.`,
    );
  }

  private remember(patch: Partial<SharedState>): void {
    this.state.update((s) => ({
      published: [...new Set([...s.published, ...(patch.published ?? [])])],
      fetched: [...new Set([...s.fetched, ...(patch.fetched ?? [])])],
    }));
    void this.storage.set(SHARED_KEY, JSON.stringify(this.state()));
  }
}

function explain(error: unknown, fallback: string): string {
  return error instanceof SharedError ? error.message : fallback;
}
