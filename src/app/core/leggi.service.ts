import { computed, inject, Injectable, signal } from '@angular/core';
import {
  Lettura,
  LettureData,
  LexEntry,
  LeggiProgress,
  OpenWord,
  PillarId,
  ReadingProfile,
  ReadState,
  VocabWord,
  ReadSummary,
  StoryData,
  StoryItem,
  StorySong,
  Token,
  UserText,
  WordState,
} from '../models/leggi.models';
import { levelShift, MAX_LEVEL, MIN_LEVEL, TREND_WINDOW, trendShift } from './levels';
import { answered, lookedUp, lookupFade, phase, urgency } from './repeat';
import { DEFAULT_NARRATOR, parts } from './speech';
import { StorageService } from './storage.service';
import { startLevel, storyItems, storyLexicon } from './story';
import { StoryStore } from './story-store';
import { tokenize } from './tokenize';

const LEGGI_KEY = 'it_companion_leggi_v1';
const TEXTS_KEY = 'it_companion_texts_v1';

const EMPTY: LeggiProgress = { texts: {}, words: {} };

/** Så många texter i rad som får vara för tunga innan grundkursen vilar. */
export const PAUSE_AFTER = 2;

/** Det som står på tur: en text att läsa, eller en låt i följetongen. */
export type Step = { kind: 'text'; text: Lettura } | { kind: 'song'; song: StorySong };

/**
 * Läsningen: texterna, ordlistan och vad som hänt med varje ord.
 *
 * Ett uppslag är inget fel — det är bara det enda appen behöver veta. Ett ord som slogs upp
 * är «öppet» tills det står i en text och läses utan hjälp, eller sitter i en repetition.
 */
@Injectable({ providedIn: 'root' })
export class LeggiService {
  private readonly storage = inject(StorageService);
  private readonly storyStore = inject(StoryStore);

  private readonly _texts = signal<Lettura[]>([]);
  private readonly _userTexts = signal<UserText[]>([]);
  private readonly _progress = signal<LeggiProgress>(EMPTY);
  private _lexicon: Record<string, LexEntry> = {};
  /** Flyttas fram när ordlistan byts, så att det som räknas ur den räknas om. */
  private readonly lexiconVersion = signal(0);

  /**
   * Grundformerna i appens egna ordlistor, form för form. En text från Claude från före
   * grundformerna saknar dem i sin ordlista — då lånas de härifrån.
   */
  private readonly knownBases = computed(() => {
    this.lexiconVersion();
    const bases = new Map<string, string>();
    const meanings = new Map<string, string>();
    const add = (lexicon: Readonly<Record<string, LexEntry>>) => {
      for (const [key, e] of Object.entries(lexicon)) {
        if (e.base && !bases.has(key)) bases.set(key, e.base);
        if (!meanings.has(key)) meanings.set(key, e.sv);
      }
    };
    add(this._lexicon);
    for (const story of this.storyStore.stories()) add(story.lexicon);
    return { bases, meanings };
  });

  /** Grundformen för en form: ur dess egen post, annars ur appens ordlistor, annars formen. */
  baseOfKey(key: string, entry: LexEntry | null | undefined): string {
    return entry?.base ?? this.knownBases().bases.get(key) ?? key;
  }

  /**
   * Alla ord i texterna du har läst, per grundform och i bokstavsordning: formerna du har
   * mött, vad ordet betyder, och hur många gånger du har läst och slagit upp det.
   */
  readonly vocabulary = computed((): VocabWord[] => {
    const state = this._progress();
    const byBase = new Map<string, VocabWord>();
    const counted = new Set<string>();
    for (const id of Object.keys(state.texts)) {
      for (const t of this.tokens(id).flat()) {
        if (!t.key || !t.entry) continue;
        const base = this.baseOfKey(t.key, t.entry);
        let word = byBase.get(base);
        if (!word) {
          word = { base, sv: t.entry.sv, svOf: t.key, forms: [], seen: 0, looked: 0 };
          byBase.set(base, word);
        }
        // Grundformens egen betydelse går före en böjd forms.
        if (t.key === base) {
          word.sv = t.entry.sv;
          delete word.svOf;
        }
        if (!word.forms.includes(t.key)) word.forms.push(t.key);
        if (!counted.has(t.key)) {
          counted.add(t.key);
          word.seen += state.words[t.key]?.seen ?? 0;
          word.looked += state.words[t.key]?.looked ?? 0;
        }
      }
    }
    const it = (a: string, b: string) => a.localeCompare(b, 'it');
    const { meanings } = this.knownBases();
    return [...byBase.values()]
      .map((w) => {
        // Grundformen har inte stått i en läst text: ta dess betydelse ur appens ordlistor.
        const own = w.svOf !== undefined ? meanings.get(w.base) : undefined;
        const { svOf, ...rest } = w;
        const meaning = own ? { sv: own } : svOf !== undefined ? { sv: w.sv, svOf } : {};
        return { ...rest, ...meaning, forms: [...w.forms].sort(it) };
      })
      .sort((a, b) => it(a.base, b.base));
  });
  private names: string[] = [];
  /** Texten som delades och bitarna den gav — en ny text med samma id ger nya bitar. */
  private readonly tokenCache = new Map<string, { text: Lettura; tokens: Token[][] }>();

  /** De inbyggda texterna, i läsordning. */
  readonly texts = this._texts.asReadonly();
  /** Texter som Claude skrivit eller läsaren klistrat in, nyast först. */
  readonly userTexts = this._userTexts.asReadonly();
  readonly progress = this._progress.asReadonly();

  /** Steget där Trappan börjar för läsaren — steg 1 för den som inte har placerats högre. */
  readonly start = computed(() => this._progress().start ?? MIN_LEVEL);

  /** Läsarens Trappa: momenten från startsteget och uppåt. Stegen under är överhoppade. */
  readonly course = computed(() => {
    const start = this.start();
    return this._texts().filter((t) => (t.level ?? MIN_LEVEL) >= start);
  });

  /** Antal lästa moment i läsarens Trappa. */
  readonly readCount = computed(
    () => this.course().filter((t) => this._progress().texts[t.id]).length,
  );

  /** Andel av alla lästa ord som lästes utan uppslag, 0–100 — eller null innan något är läst. */
  readonly own = computed(() => {
    let words = 0;
    let looked = 0;
    for (const r of Object.values(this._progress().texts)) {
      words += r.words;
      looked += r.looked;
    }
    return words ? Math.round((1 - looked / words) * 100) : null;
  });

  /**
   * Lästa texter och ord, omläsningar inte inräknade. `words` räknar per grundform och text,
   * `forms` varje böjform för sig.
   */
  readonly reading = computed(() => {
    let words = 0;
    let forms = 0;
    const read = Object.entries(this._progress().texts);
    for (const [id, r] of read) {
      forms += r.words;
      words += this.baseOf(id, r);
    }
    return { texts: read.length, words, forms };
  });

  /** Flyttas fram av `tick()`: säger åt repetitionen att räkna om från klockan nu. */
  private readonly clock = signal(0);

  /** Låter repetitionen räkna om — med tiden blir ord dags, och andra glöms. Se app.ts. */
  tick(): void {
    this.clock.set(Date.now());
  }

  /** Ord som slogs upp senast de stod i en text, och inte har suttit i repetitionen än. */
  readonly openWords = computed(() =>
    Object.entries(this._progress().words)
      .filter(([, w]) => w.open)
      .map(([key]) => key),
  );

  /**
   * De öppna orden efter var de står i repetitionen — se core/repeat.ts. `due` är det som är
   * dags att repetera, det som håller på att glömmas först; `faded` det som troligen är
   * glömt och väntar på att läggas in igen; `next` när nästa ord som väntar blir dags.
   * Räknas om när framstegen ändras och vid `tick()`.
   */
  readonly repetition = computed(() => {
    this.clock();
    const now = Date.now();
    const words = Object.entries(this._progress().words);
    const of = (p: 'waiting' | 'due' | 'faded') => words.filter(([, w]) => phase(w, now) === p);
    const byLooked = (a: [string, WordState], b: [string, WordState]) => b[1].looked - a[1].looked;
    const due = of('due').sort((a, b) => urgency(b[1], now) - urgency(a[1], now) || byLooked(a, b));
    const waiting = of('waiting');
    const faded = of('faded').sort(byLooked);
    return {
      due: due.map(([key]) => key),
      waiting: waiting.sort(byLooked).map(([key]) => key),
      faded: faded.map(([key]) => key),
      next: waiting.length ? Math.min(...waiting.map(([, w]) => w.due!)) : null,
    };
  });

  /** Det som är dags att repetera, det som håller på att glömmas först. */
  readonly dueWords = computed(() => this.repetition().due);

  /**
   * Nivån nästa skrivna text ska ligga på — följer hur de senaste texterna gick.
   * Innan någon läsning har flyttat den: nivån på den svåraste inbyggda text som lästs.
   * Det är inte steget som visas: se `standing`.
   */
  readonly level = computed(() => this.levelOf(this._progress()));

  /** Trappans första olästa moment, från startsteget räknat — null när Trappan är läst. */
  readonly courseNext = computed<Lettura | null>(
    () => this.nextIn(this._progress().texts, this.start()) ?? null,
  );

  /** Sant när Trappan är läst: inget moment från startsteget och uppåt är oläst. */
  readonly courseDone = computed(() => this.course().length > 0 && !this.courseNext());

  /**
   * Steget läsaren står på, så som det visas: nivån, men aldrig under platsen i Trappan.
   * Tunga texter sänker nivån nya texter skrivs på — inte steget man har klivit upp till.
   */
  readonly standing = computed(() => Math.max(this.level(), this.courseNext()?.level ?? MIN_LEVEL));

  /**
   * Sant när grundkursen vilar: två texter i rad var för tunga, och nästa text i kursen
   * ligger över läsarens nivå. Då väljs texter och böcker på läsarens nivå i stället, tills
   * nivån har hunnit ikapp — eller läsaren väljer att fortsätta ändå.
   */
  readonly coursePaused = computed(() => {
    const next = this.courseNext();
    return !!this._progress().paused && !!next && (next.level ?? 1) > this.level();
  });

  /**
   * Var uppslagen hopar sig: per pelare hur ofta dess ord lästs och slagits upp, och vilka
   * mazzin de uppslagna formerna hör till. Underlaget till nästa beställda text.
   */
  readonly profile = computed<ReadingProfile>(() => {
    this._texts();
    const own = this._userTexts();
    const stories = this.storyStore.stories();
    const load: Record<PillarId, { seen: number; looked: number }> = {
      D1: { seen: 0, looked: 0 },
      D2: { seen: 0, looked: 0 },
      D3: { seen: 0, looked: 0 },
      D4: { seen: 0, looked: 0 },
    };
    const decks = new Map<string, { looked: number; recent: number }>();
    const now = Date.now();
    for (const [key, word] of Object.entries(this._progress().words)) {
      // Den inbyggda ordlistan först; annars den egna text där formen står.
      const entry = Object.hasOwn(this._lexicon, key)
        ? this._lexicon[key]
        : [...stories, ...own].find((t) => Object.hasOwn(t.lexicon, key))?.lexicon[key];
      if (!entry || !load[entry.p]) continue;
      load[entry.p].seen += word.seen;
      load[entry.p].looked += word.looked;
      if (entry.deck && word.looked) {
        const d = decks.get(entry.deck) ?? { looked: 0, recent: 0 };
        decks.set(entry.deck, {
          looked: d.looked + word.looked,
          recent: d.recent + word.looked * lookupFade(word.lookedAt, now),
        });
      }
    }
    return {
      pillars: (Object.keys(load) as PillarId[]).map((p) => ({ p, ...load[p] })),
      decks: [...decks]
        .map(([deckId, d]) => ({ deckId, ...d }))
        .sort((a, b) => b.looked - a.looked),
    };
  });

  /**
   * Lagret: olästa texter på läsarens nivå, skrivna av Claude åt läsaren eller delade av
   * andra. Läsarens egna först, sedan i den ordning de kom. Påfyllningen håller minst två
   * här — se core/supply.service.ts.
   */
  readonly stock = computed(() => {
    const read = this._progress().texts;
    const level = this.level();
    const unread = this._userTexts()
      .filter((t) => t.source !== 'paste' && !read[t.id] && t.level === level)
      .reverse();
    return [...unread.filter((t) => t.source === 'ai'), ...unread.filter((t) => t.source !== 'ai')];
  });

  /** Dina texter att läsa: inklistrade texter som inte är lästa, och hela lagret. */
  readonly yours = computed(() => {
    const read = this._progress().texts;
    const pasted = this._userTexts().filter((t) => t.source === 'paste' && !read[t.id]);
    return [...pasted, ...this.stock()];
  });

  /**
   * Den senaste berättelsen: delarna i den ordning de kom, från den senaste del 1 och
   * framåt. Texter från Claude och delade texter är delar; inklistrade texter är det inte.
   * En text som saknar delnummer — skriven innan delarna räknades — hör till den berättelse
   * den kom i.
   */
  readonly story = computed(() => {
    const parts = this._userTexts()
      .filter((t) => t.source !== 'paste')
      .reverse();
    let start = 0;
    parts.forEach((t, i) => {
      if (t.part === 1) start = i;
    });
    return parts.slice(start);
  });

  /** Så många texter som lästs sammanlagt, omläsningar inräknade. */
  readonly reads = computed(() =>
    Object.values(this._progress().texts).reduce((n, r) => n + r.times, 0),
  );

  /**
   * Boken läsaren håller på med: påbörjad men inte läst till slut. Har flera påbörjats är
   * det den som lästes i senast.
   */
  readonly openBook = computed<StoryData | null>(() => {
    const read = this._progress().texts;
    let best: StoryData | null = null;
    let bestAt = -1;
    for (const story of this.storyStore.stories()) {
      const items = this.storyStore.itemsOf(story);
      const at = Math.max(-1, ...items.map((i) => read[i.id]?.at ?? -1));
      if (at < 0 || items.every((i) => read[i.id])) continue;
      if (at > bestAt) {
        best = story;
        bestAt = at;
      }
    }
    return best;
  });

  /** Det första olästa i boken läsaren håller på med — en sida eller en låt. */
  readonly storyNext = computed<StoryItem | null>(() => {
    const book = this.openBook();
    if (!book) return null;
    const read = this._progress().texts;
    return this.storyStore.itemsOf(book).find((i) => !read[i.id]) ?? null;
  });

  /**
   * Det i kursen som går att klara, utöver gymmet: Trappans texter, sidorna i böckerna som
   * följer med appen, och orden i dem per steg — se core/kurs.ts. Egna texter och böcker
   * står utanför.
   */
  readonly courseUnits = computed(() => {
    this.lexiconVersion();
    const pages = this.storyStore
      .builtIn()
      .flatMap(storyItems)
      .flatMap((item) => (item.kind === 'page' ? [{ id: item.id, level: item.page.level }] : []));
    const texts = this._texts();
    const stepWords = Array.from({ length: MAX_LEVEL }, () => new Set<string>());
    for (const unit of [...texts, ...pages]) {
      const step = Math.min(MAX_LEVEL, Math.max(MIN_LEVEL, unit.level ?? MIN_LEVEL));
      for (const key of this.keys(unit.id)) stepWords[step - 1].add(key);
    }
    return { texts, pages, stepWords: stepWords.map((set) => [...set]) };
  });

  /** Antal lästa sidor och hörda låtar i följetongerna. */
  readonly storyRead = computed(() => {
    const read = this._progress().texts;
    return this.storyStore.items().filter((item) => read[item.id]).length;
  });

  /**
   * En bok att föreslå när en text är läst: ingen bok är påbörjad, och grundkursens texter
   * upp till bokens nivå är lästa — en bok på nivå 1 föreslås när nivå 1 är läst. Böckerna som är skrivna för grundkursens första nivåer kommer först. En egen
   * bok föreslås inte; den har läsaren redan valt. När grundkursen vilar räcker det att
   * boken börjar på läsarens nivå eller lägre.
   */
  readonly suggestedBook = computed<StoryData | null>(() => {
    if (this.openBook()) return null;
    const read = this._progress().texts;
    const paused = this.coursePaused();
    const at = this.level();
    // Överhoppade steg räknas som lästa: den som börjar på steg 4 väntar inte på steg 1.
    const ready = (start: number) =>
      (paused && start <= at) || this.course().every((t) => (t.level ?? 1) > start || read[t.id]);
    const fresh = this.storyStore.stories().filter((s) => {
      const items = this.storyStore.itemsOf(s);
      return (
        items.length > 0 &&
        !items.some((i) => read[i.id]) &&
        !(s.own && !s.own.shared) &&
        ready(startLevel(s))
      );
    });
    return fresh.find((s) => s.course) ?? fresh[0] ?? null;
  });

  /**
   * Nästa lösa text: den första olästa i grundkursen, sedan den äldsta olästa i lagret. När
   * allt är läst — den inbyggda med flest öppna ord, och vid lika den som lästes för längst
   * sedan. Böckerna står utanför: de väljs. När grundkursen vilar hoppas den över: då är det
   * lagret eller ingenting, så att det som läses ligger på läsarens nivå.
   */
  readonly next = computed<Lettura | null>(() => {
    const texts = this._texts();
    const read = this._progress().texts;
    if (this.coursePaused()) return this.stock()[0] ?? null;
    const unread = this.courseNext() ?? this.stock()[0];
    if (unread) return unread;
    const open = new Set(this.openWords());
    let best: Lettura | null = null;
    let bestOpen = -1;
    for (const t of texts.filter((t) => read[t.id])) {
      const n = this.keys(t.id).filter((k) => open.has(k)).length;
      if (n > bestOpen || (n === bestOpen && best && read[t.id].at < read[best.id].at)) {
        best = t;
        bestOpen = n;
      }
    }
    return best;
  });

  /**
   * Det som står på tur: boken läsaren håller på med, om det senast lästa var en sida i
   * den — annars nästa lösa text. När grundkursen vilar och lagret är tomt: boken, också
   * om det senast lästa var något annat.
   */
  readonly step = computed<Step | null>(() => {
    const read = this._progress().texts;
    const book = this.openBook();
    const item = this.storyNext();
    const text = this.next();
    if (book && item) {
      const inBook = new Set(this.storyStore.itemsOf(book).map((i) => i.id));
      const at = (ids: string[]) => Math.max(-1, ...ids.map((id) => read[id]?.at ?? -1));
      const ids = Object.keys(read);
      const latest =
        at(ids.filter((id) => inBook.has(id))) >= at(ids.filter((id) => !inBook.has(id)));
      if (latest || (!text && this.coursePaused())) {
        return item.kind === 'song'
          ? { kind: 'song', song: item.song }
          : { kind: 'text', text: this.text(item.id) ?? item.page };
      }
    }
    return text ? { kind: 'text', text } : null;
  });

  async load(): Promise<void> {
    const res = await fetch('data/letture.json');
    if (!res.ok) throw new Error(`Kunde inte läsa letture.json (${res.status})`);
    this.hydrate((await res.json()) as LettureData);

    const [progress, texts] = await Promise.all([
      this.storage.get(LEGGI_KEY),
      this.storage.get(TEXTS_KEY),
    ]);
    try {
      if (progress) {
        const parsed = JSON.parse(progress) as Partial<LeggiProgress>;
        const read = parsed.texts ?? {};
        this._progress.set({
          texts: read,
          words: parsed.words ?? {},
          level: parsed.level,
          start: parsed.start ?? this.reachedStep(read, parsed.level),
          ...(parsed.recent?.length ? { recent: parsed.recent } : {}),
          ...(parsed.hard ? { hard: parsed.hard } : {}),
          ...(parsed.paused ? { paused: true } : {}),
        });
      }
      if (texts) this._userTexts.set(JSON.parse(texts) as UserText[]);
    } catch {
      /* trasig data ignoreras */
    }
  }

  /** Lägger in texter och ordlista. Anropas av load() — och direkt av tester. */
  hydrate(data: LettureData): void {
    this._lexicon = data.lexicon;
    this.lexiconVersion.update((n) => n + 1);
    this.names = data.names;
    this.tokenCache.clear();
    this._texts.set(data.texts);
  }

  /** Den inbyggda ordlistan. */
  lexicon(): Readonly<Record<string, LexEntry>> {
    return this._lexicon;
  }

  /** Egennamn i de inbyggda texterna. */
  knownNames(): readonly string[] {
    return this.names;
  }

  /** En text — inbyggd, en sida i följetongen, eller egen. */
  text(id: string): Lettura | undefined {
    return (
      this._texts().find((t) => t.id === id) ??
      this.storyStore.page(id) ??
      this._userTexts().find((t) => t.id === id)
    );
  }

  /** Textens plats bland de inbyggda, från 1 — eller 0 för en egen text. */
  number(id: string): number {
    return this._texts().findIndex((t) => t.id === id) + 1;
  }

  /**
   * Var en text står i Trappan: steget, och vilket moment på steget den är — «steg 2,
   * moment 1 av 3». Null för en text som inte hör till Trappan.
   */
  moment(id: string): { step: number; n: number; of: number } | null {
    const texts = this._texts();
    const text = texts.find((t) => t.id === id);
    if (!text) return null;
    const step = text.level ?? MIN_LEVEL;
    const onStep = texts.filter((t) => (t.level ?? MIN_LEVEL) === step);
    return { step, n: onStep.indexOf(text) + 1, of: onStep.length };
  }

  isRead(id: string): boolean {
    return !!this._progress().texts[id];
  }

  /** Sant för ett oläst moment under startsteget: överhoppat, men öppet att läsa. */
  isSkipped(id: string): boolean {
    const text = this._texts().find((t) => t.id === id);
    return !!text && !this.isRead(id) && (text.level ?? MIN_LEVEL) < this.start();
  }

  /** Texten delad i meningar och uppslagbara bitar. */
  tokens(id: string): Token[][] {
    const text = this.text(id);
    if (!text) return [];
    const cached = this.tokenCache.get(id);
    if (cached?.text === text) return cached.tokens;
    const lexicon = this.lexiconFor(id);
    const tokens = text.sentences.map((s) => tokenize(s.it, lexicon));
    this.tokenCache.set(id, { text, tokens });
    return tokens;
  }

  /**
   * Bokför en läst text: vilka ord som stod i den och vilka av dem som slogs upp. `tokens`
   * är texten som den lästes — en sida i följetongen kan ha skrivits om sedan dess.
   * `understood` är om frågan efter texten besvarades rätt: utan förståelse flyttas nivån
   * aldrig uppåt, hur få ord som än slogs upp.
   */
  complete(
    id: string,
    looked: ReadonlySet<string>,
    tokens?: Token[][],
    understood = true,
  ): ReadSummary {
    const read = tokens ?? this.tokens(id);
    const distinct = [...new Set(keysOf(read))];
    // Ord räknas per grundform: «bello» och «bella» är två former men ett ord.
    const bases = baseCount(read, (t) => this.baseOfKey(t.key!, t.entry));
    const before = this._progress();
    const text = this.text(id);

    const lookedKeys = distinct.filter((k) => looked.has(k));
    const settledKeys = distinct.filter((k) => before.words[k]?.open && !looked.has(k));
    // Ett ord räknas en gång, hur många gånger det än står: ett tryck på «è» i en text där
    // det står fyra gånger är ett uppslag, inte fyra.
    const lookedCount = lookedKeys.length;
    const own = distinct.length ? Math.round((1 - lookedCount / distinct.length) * 100) : 100;

    // Bara första läsningen flyttar nivån — en omläsning går alltid lättare. Och den flyttas
    // på snittet av de senaste läsningarna, inte på en enda text: en lätt eller tung text
    // för sig säger lite.
    const steers = !!text?.level && !before.texts[id];
    const recent = steers
      ? [...(before.recent ?? []), own].slice(-TREND_WINDOW)
      : (before.recent ?? []);
    const trend = trendShift(recent);
    const heavy = levelShift(own) === -1;
    const shift = steers ? (understood ? trend : (Math.min(0, trend) as -1 | 0)) : null;
    // Nivån flyttar sig från läsarens, inte från textens: en text under nivån kan hålla
    // läsaren kvar eller, om den var tung, sänka den ett steg — men drar den inte ned till
    // textens nivå. En tung text på eller över nivån sätter den ett steg under textens.
    const at = this.levelOf(before);
    const start = before.start ?? MIN_LEVEL;
    const textLevel = text?.level ?? MIN_LEVEL;
    let to = at;
    if (shift === -1) {
      to = textLevel >= at ? textLevel - 1 : at - 1;
    } else if (this._texts().some((t) => t.id === id)) {
      // I Trappan kliver man upp när stegets moment är lästa, inte för att en text gick
      // lätt: nivån följer med till steget där nästa olästa moment ligger. Utan förståelse
      // står den kvar på textens steg. Ett moment under nivån — ett överhoppat, till
      // exempel — flyttar den inte.
      // En text som var för tung för sig följer inte heller med, även om snittet håller.
      const after = this.nextIn(before.texts, start, id);
      if (textLevel >= at) {
        to = Math.max(textLevel, understood && !heavy ? (after?.level ?? textLevel) : textLevel);
      }
    } else {
      // En bok eller en skriven text: lätt läst är ett steg över textens nivå. En text över
      // nivån som var för tung för sig drar inte upp nivån till sin, även om snittet håller.
      to = textLevel >= at ? (shift === 0 && heavy ? at : textLevel + (shift ?? 0)) : at;
    }
    const level = steers ? Math.min(MAX_LEVEL, Math.max(MIN_LEVEL, to)) : before.level;
    // Tunga texter i rad: två får grundkursen att vila, en som inte var tung bryter raden.
    // Här räknas varje text för sig.
    const hard = steers ? (heavy ? (before.hard ?? 0) + 1 : 0) : (before.hard ?? 0);
    // När snittet har sagt sitt börjar det om: samma läsningar ska inte flytta nivån en gång
    // till. Att nivån följer med i Trappan eller till en svårare text gör det inte.
    const trail = shift ? [] : recent;

    // Ett uppslaget ord börjar om i repetitionen; ett ord som lästes utan hjälp sitter.
    const now = Date.now();
    const words = { ...before.words };
    for (const k of distinct) {
      const w = words[k] ?? { seen: 0, looked: 0, open: false };
      const hit = looked.has(k);
      const next = { seen: w.seen + 1, looked: w.looked + (hit ? 1 : 0), open: false };
      words[k] = hit ? lookedUp(next, now) : next;
    }
    const texts = {
      ...before.texts,
      [id]: {
        at: now,
        words: distinct.length,
        looked: lookedCount,
        base: bases,
        times: (before.texts[id]?.times ?? 0) + 1,
        ...this.edition(id),
        // Rätt en gång räcker: en text som har förståtts är klar, även om en omläsning missar.
        ...(understood || (before.texts[id] && before.texts[id].right !== false)
          ? {}
          : { right: false as const }),
      },
    };
    // Vilan håller så länge kursens nästa text ligger över nivån; sedan är den över.
    const courseNext = this.nextIn(texts, start);
    const paused =
      (hard >= PAUSE_AFTER || !!before.paused) &&
      !!courseNext &&
      (courseNext.level ?? 1) > this.levelOf({ texts, words, level });
    const pausedNow = paused && !before.paused;
    this.saveProgress({
      texts,
      words,
      level,
      ...(before.start ? { start: before.start } : {}),
      ...(trail.length ? { recent: trail } : {}),
      ...(hard ? { hard } : {}),
      ...(paused ? { paused } : {}),
    });

    return {
      words: bases,
      forms: distinct.length,
      looked: lookedCount,
      own,
      lookedKeys,
      settledKeys,
      levelShift: shift,
      pausedCourse: pausedNow,
    };
  }

  /** Bokför en låt i följetongen som hörd — den har inga ord att räkna. */
  markHeard(id: string): void {
    const before = this._progress();
    const prev = before.texts[id];
    const texts = {
      ...before.texts,
      [id]: {
        at: Date.now(),
        words: 0,
        looked: 0,
        times: (prev?.times ?? 0) + 1,
        ...this.edition(id),
      },
    };
    this.saveProgress({ ...before, texts });
  }

  /**
   * Tar bort det som lästes och hördes i en äldre utgåva av en bok som följer med appen —
   * också sidor som inte finns kvar. Anropas vid uppstarten, när böckerna är inlästa.
   */
  forgetOldEditions(): void {
    const before = this._progress();
    const texts = { ...before.texts };
    let changed = false;
    for (const story of this.storyStore.stories()) {
      if (!story.edition || story.own) continue;
      for (const [id, state] of Object.entries(texts)) {
        if (id.startsWith(`${story.id}-`) && (state.edition ?? 1) < story.edition) {
          delete texts[id];
          changed = true;
        }
      }
    }
    if (changed) this.saveProgress({ ...before, texts });
  }

  /** Utgåvan att bokföra en läsning i, om texten hör till en bok med utgåva. */
  private edition(id: string): { edition?: number } {
    const item = this.storyStore.item(id);
    return item?.story.edition ? { edition: item.story.edition } : {};
  }

  /**
   * Orden med uppslag och sammanhang, i den ordning de ges. Ett ord som inte står i någon
   * läst text längre hoppas över.
   */
  wordDetails(keys: readonly string[]): OpenWord[] {
    const state = this._progress();
    const out: OpenWord[] = [];
    // Senast lästa texten först — där är ordet färskast.
    const ids = Object.entries(state.texts)
      .sort(([, a], [, b]) => b.at - a.at)
      .map(([id]) => id);
    for (const key of keys) {
      for (const id of ids) {
        const tokens = this.tokens(id);
        const i = tokens.findIndex((s) => s.some((t) => t.key === key));
        const sentence = tokens[i];
        const entry = sentence?.find((t) => t.key === key)?.entry;
        if (sentence && entry) {
          const text = this.text(id);
          const questions = text?.questions?.filter((q) => q.form === key);
          const said = text?.sentences[i];
          out.push({
            key,
            entry,
            looked: state.words[key].looked,
            sentence,
            ...(text && said ? { sound: parts(said, text.narrator ?? DEFAULT_NARRATOR) } : {}),
            ...(questions?.length ? { questions } : {}),
          });
          break;
        }
      }
    }
    return out;
  }

  /**
   * Orden att väva in i nästa text som Claude skriver: först de som troligen är glömda — så
   * läggs de in igen — sedan de som är dags, sedan de som väntar. Mest uppslagna först.
   */
  readonly weaveWords = computed(() => {
    const { faded, due, waiting } = this.repetition();
    const words = this._progress().words;
    const byLooked = (a: string, b: string) => words[b].looked - words[a].looked;
    return [...faded, ...[...due].sort(byLooked), ...waiting];
  });

  /**
   * Bokför ett svar i repetitionen: rätt flyttar ordet en ruta upp, eller låter det sitta
   * efter den sista; fel lägger det i ruta 0 — se core/repeat.ts.
   */
  answer(key: string, right: boolean): void {
    const prev = this._progress();
    const word = prev.words[key];
    if (!word?.open) return;
    const next = answered(word, right, Date.now());
    this.saveProgress({ ...prev, words: { ...prev.words, [key]: next } });
  }

  /**
   * Ger öppna ord från tiden före repetitionen en tid: de blev dags när de senast slogs upp,
   * räknat från den senast lästa texten där de står. Ett ord som slogs upp för länge sedan
   * räknas då som troligen glömt och står inte i listan. Anropas vid uppstarten, när böckerna
   * är inlästa.
   */
  dateOpenWords(): void {
    const before = this._progress();
    const undated = Object.entries(before.words).filter(([, w]) => w.open && w.due === undefined);
    if (!undated.length) return;
    const wanted = new Set(undated.map(([key]) => key));
    const when = new Map<string, number>();
    for (const [id, state] of Object.entries(before.texts)) {
      for (const key of this.keys(id)) {
        if (wanted.has(key) && state.at > (when.get(key) ?? -1)) when.set(key, state.at);
      }
    }
    const words = { ...before.words };
    let changed = false;
    for (const [key, w] of undated) {
      const at = when.get(key);
      if (at === undefined) continue;
      words[key] = { ...w, box: 0, due: at };
      changed = true;
    }
    if (changed) this.saveProgress({ ...before, words });
  }

  addUserText(text: UserText): void {
    this._userTexts.update((list) => [text, ...list.filter((t) => t.id !== text.id)]);
    this.tokenCache.delete(text.id);
    this.saveUserTexts();
  }

  removeUserText(id: string): void {
    this._userTexts.update((list) => list.filter((t) => t.id !== id));
    this.tokenCache.delete(id);
    this.saveUserTexts();
    const prev = this._progress();
    if (prev.texts[id]) {
      const texts = { ...prev.texts };
      delete texts[id];
      this.saveProgress({ ...prev, texts });
    }
  }

  /** Låter grundkursen gå vidare fast nästa text ligger över nivån. */
  resumeCourse(): void {
    const { texts, words, level, start } = this._progress();
    this.saveProgress({ texts, words, level, ...(start ? { start } : {}) });
  }

  /**
   * Placeringen: steget korten gav. Där börjar Trappan, och på den nivån skrivs nästa text.
   * Momenten på stegen under hoppas över — de går att läsa, men står inte på tur.
   */
  setLevel(n: number): void {
    const level = Math.min(MAX_LEVEL, Math.max(MIN_LEVEL, Math.round(n)));
    // En ny placering börjar snittet om.
    const rest = { ...this._progress() };
    delete rest.recent;
    this.saveProgress({ ...rest, level, start: level });
  }

  /** Nollställer läsningen. Egna texter ligger kvar — de är innehåll, inte framsteg. */
  reset(): void {
    this.saveProgress(EMPTY);
  }

  /**
   * Ordlistan som gäller för en text. En egen text läses bara med sin egen: där är varje
   * ord förklarat i sitt sammanhang, och «l'» kan vara ett pronomen i stället för en artikel.
   */
  private lexiconFor(id: string): Record<string, LexEntry> {
    const own = this._userTexts().find((t) => t.id === id);
    if (own) return own.lexicon;
    const item = this.storyStore.item(id);
    return item?.kind === 'page'
      ? storyLexicon(this._lexicon, item.story, item.page)
      : this._lexicon;
  }

  /** Det första olästa momentet från ett startsteg och uppåt — `skip` räknas som läst. */
  private nextIn(read: LeggiProgress['texts'], start: number, skip?: string): Lettura | undefined {
    return this._texts().find(
      (t) => t.id !== skip && !read[t.id] && (t.level ?? MIN_LEVEL) >= start,
    );
  }

  /**
   * Startsteget för den som läste innan det sparades: steget hen har hunnit till i Trappan,
   * eller nivån från korten om inget moment är läst. Texter som har kommit till på stegen
   * under blir då inte nästa text.
   */
  private reachedStep(read: LeggiProgress['texts'], level?: number): number {
    const done = this._texts().filter((t) => read[t.id]);
    return done.at(-1)?.level ?? (done.length ? MIN_LEVEL : (level ?? MIN_LEVEL));
  }

  /** Nivån i ett läge: den sparade, annars den svåraste inbyggda text som lästs. */
  private levelOf({ level, texts }: LeggiProgress): number {
    if (level) return level;
    const read = this._texts().filter((t) => texts[t.id] && t.level);
    return Math.max(MIN_LEVEL, ...read.map((t) => t.level!));
  }

  /**
   * Olika ord per grundform i en läsning. En läsning från före grundformerna räknas om ur
   * texten, och med sina former om texten inte finns till hands.
   */
  baseOf(id: string, r: ReadState): number {
    if (r.base !== undefined || !r.words) return r.base ?? 0;
    const tokens = this.tokens(id);
    return tokens.length ? baseCount(tokens, (t) => this.baseOfKey(t.key!, t.entry)) : r.words;
  }

  /** Alla uppslagbara bitar i texten, i ordning och med upprepningar. */
  private keys(id: string): string[] {
    return keysOf(this.tokens(id));
  }

  private saveProgress(progress: LeggiProgress): void {
    this._progress.set(progress);
    void this.storage.set(LEGGI_KEY, JSON.stringify(progress));
  }

  private saveUserTexts(): void {
    void this.storage.set(TEXTS_KEY, JSON.stringify(this._userTexts()));
  }
}

/** Antal olika ord i texten räknat per grundform — böjformer av samma ord räknas en gång. */
export function baseCount(
  tokens: Token[][],
  baseOf: (t: Token) => string = (t) => t.entry?.base ?? t.key!,
): number {
  const bases = new Set<string>();
  for (const t of tokens.flat()) if (t.key) bases.add(baseOf(t));
  return bases.size;
}

/** Alla uppslagbara bitar, i ordning och med upprepningar. */
function keysOf(tokens: Token[][]): string[] {
  return tokens.flat().flatMap((t) => (t.key ? [t.key] : []));
}
