import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { BOOK_TOPIC_MAX, pagesLeft, plannedCount, sequelOf } from '../../core/ai-book';
import { AiResult, AiService, BookResult } from '../../core/ai.service';
import { CoverStore } from '../../core/cover-store';
import { CoverSupply } from '../../core/cover-supply';
import { GeminiService } from '../../core/gemini.service';
import { StoryStore } from '../../core/story-store';
import { AiError, PASTE_MAX_CHARS } from '../../core/ai-text';
import { LeggiService } from '../../core/leggi.service';
import { SharedService } from '../../core/shared.service';
import { level, LEVELS } from '../../core/levels';
import { PILLAR_NAMES } from '../../core/profile';
import { ToastService } from '../../core/toast.service';
import { StoryData, UserText } from '../../models/leggi.models';
import { Topbar } from '../../shared/topbar';

/** Fler texter: beställ en ny text eller gör en egen läsbar. Nyckeln läggs in under Inställningar. */
@Component({
  selector: 'app-testi',
  imports: [RouterLink, Topbar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './testi.html',
})
export class Testi {
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  protected readonly ai = inject(AiService);
  protected readonly leggi = inject(LeggiService);
  protected readonly saga = inject(StoryStore);
  private readonly gemini = inject(GeminiService);
  private readonly covers = inject(CoverStore);
  private readonly coverSupply = inject(CoverSupply);
  protected readonly shared = inject(SharedService);

  protected readonly levelCount = LEVELS.length;
  protected readonly pasteMax = PASTE_MAX_CHARS;

  protected readonly topic = signal('');
  protected readonly pasted = signal('');
  protected readonly error = signal('');
  /** Om nästa text ska fortsätta på den senaste — förvalt, så länge det finns en. */
  protected readonly follow = signal(true);
  /** Hur många texter som skrivs på en gång. */
  protected readonly counts = [1, 3, 5] as const;
  protected readonly count = signal<number>(3);
  /** Knappens text: en eller flera, ny berättelse eller nästa del. */
  protected readonly writeLabel = computed(() => {
    const n = this.count();
    const next = !!this.ai.lastPart() && this.follow();
    if (n === 1) return next ? 'Skriv nästa del →' : 'Skriv en text åt mig →';
    return next ? `Skriv nästa ${n} delar →` : `Skriv ${n} texter åt mig →`;
  });

  protected readonly level = computed(() => level(this.leggi.level()));
  protected readonly openCount = computed(() => this.leggi.openWords().length);
  /** Pelaren nästa text görs tät på, som den heter i appen. */
  protected readonly focus = computed(() => {
    const focus = this.ai.focus();
    return focus && PILLAR_NAMES[focus.p];
  });
  /** En egen bok: beställningen, nivån och hur många sidor. */
  protected readonly bookTopic = signal('');
  protected readonly bookTopicMax = BOOK_TOPIC_MAX;
  protected readonly levels = LEVELS;
  /**
   * Nivån boken skrivs på: den läsaren väljer, annars originalbokens vid en uppföljare,
   * annars läsarens egen.
   */
  private readonly chosenLevel = signal<number | null>(null);
  protected readonly bookLevel = computed(() =>
    level(this.chosenLevel() ?? this.afterBook()?.level ?? this.leggi.level()),
  );
  protected readonly bookSizes = [4, 6, 8, 10] as const;
  protected readonly bookPages = signal<number>(6);
  /** Boken den nya ska vara en uppföljare till — tom för en fristående bok. */
  protected readonly after = signal('');
  /** Från länken «Skriv en uppföljare» på en boks baksida: ?uppfoljare=<bok-id>. */
  readonly uppfoljare = input<string>();
  /**
   * Böckerna det går att skriva en uppföljare till: alla med minst en skriven sida, utom de
   * som redan har en.
   */
  protected readonly sequelOptions = computed(() =>
    this.saga
      .stories()
      .filter((s) => this.saga.itemsOf(s).length && !this.saga.sequel(s.id))
      .map((s) => ({
        id: s.id,
        title: s.title,
        note: s.own ? (s.own.shared ? 'delad av någon' : 'egen') : 'i appen',
        level: Math.max(...s.chapters.flatMap((c) => c.pages.map((p) => p.level))),
      })),
  );
  protected readonly afterBook = computed(
    () => this.sequelOptions().find((o) => o.id === this.after()) ?? null,
  );
  /** Sant när Gemini ritar omslaget till en ny bok av sig själv. */
  protected readonly drawsCover = this.gemini.canDraw;

  /** De egna böckerna, med hur långt de har kommit. */
  protected readonly books = computed(() =>
    this.saga.books().map((book) => {
      const items = this.saga.itemsOf(book);
      return {
        book,
        first: items[0]?.id ?? null,
        written: items.length,
        planned: book.own ? plannedCount(book.own) : items.length,
        left: pagesLeft(book).length,
        read: items.filter((i) => this.leggi.isRead(i.id)).length,
        level: book.own?.level ?? 1,
        shared: !!book.own?.shared,
        published: this.shared.isPublished(book.id),
        publishable: this.shared.pendingBooks().includes(book),
        sequelTo: book.own?.sequel?.title ?? null,
        hasSequel: !!this.saga.sequel(book.id),
        stars: this.saga.review(book.id)?.stars ?? 0,
      };
    }),
  );

  constructor() {
    effect(() => {
      const id = this.uppfoljare();
      if (id) untracked(() => this.chooseSequel(id));
    });
  }

  /** Den tidigare boken i korthet, när en uppföljare beställs. */
  private sequelSource() {
    const story = this.saga.stories().find((s) => s.id === this.after());
    return story ? sequelOf(story, this.saga.review(story.id)) : null;
  }

  /** Väljer en bok att skriva en uppföljare till, och visar beställningen. */
  protected sequelTo(book: StoryData): void {
    this.chooseSequel(book.id);
    document.getElementById('ny-bok')?.scrollIntoView({ behavior: 'smooth' });
  }

  /** Väljer förlagan till en uppföljare — nivån följer med den tills läsaren väljer en annan. */
  protected chooseSequel(id: string): void {
    // En bok som redan har en uppföljare får ingen till.
    if (id && this.saga.sequel(id)) id = '';
    this.after.set(id);
    this.chosenLevel.set(null);
  }

  protected setLevel(n: number): void {
    this.chosenLevel.set(n);
  }

  protected readonly tooLong = computed(() => this.pasted().trim().length > PASTE_MAX_CHARS);

  protected valueOf(event: Event): string {
    return (event.target as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement).value;
  }

  protected write(): Promise<void> {
    return this.run(async () => {
      const { results, error } = await this.ai.writeSeries(
        this.topic(),
        this.follow(),
        this.count(),
      );
      if (results.length === 1 && !error) return this.open(results[0]);
      // Flera texter: öppna den första, och säg vad hela serien kostade.
      const cost = results.reduce((n, r) => n + r.cost, 0);
      const missing = results.reduce((n, r) => n + r.missing.length, 0);
      const notes = [`ca $${cost.toFixed(2)}`];
      if (missing) notes.push(`${missing} ord utan uppslag`);
      this.toast.show(`${results.length} texter klara · ${notes.join(' · ')}`);
      if (error) {
        this.error.set(
          `${results.length} av ${this.count()} texter skrevs. Nästa gick inte: ${error.message}`,
        );
        return;
      }
      void this.router.navigate(['/leggi', results[0].text.id]);
    });
  }

  protected gloss(): Promise<void> {
    return this.run(async () => this.open(await this.ai.gloss(this.pasted())));
  }

  protected writeBook(): Promise<void> {
    return this.run(async () => {
      const result = await this.ai.writeBook({
        topic: this.bookTopic(),
        level: this.bookLevel().n,
        pages: this.bookPages(),
        sequel: this.sequelSource(),
      });
      this.bookTopic.set('');
      this.after.set('');
      this.bookDone(result);
    });
  }

  protected continueBook(book: StoryData): Promise<void> {
    return this.run(async () => this.bookDone(await this.ai.continueBook(book.id)));
  }

  /** Publicerar en bok åt alla, efter en fråga — det som är publicerat går inte att ta tillbaka. */
  protected async publishBook(book: StoryData): Promise<void> {
    const ok = confirm(
      `Publicera «${book.title}» åt alla? Den granskas först. Sedan får alla som använder appen boken, och du kan inte ta tillbaka den själv.`,
    );
    if (!ok) return;
    this.error.set('');
    if (await this.shared.publishBook(book.id)) {
      this.toast.show(this.shared.sentMessage(book.id, book.title));
    } else if (this.shared.error()) {
      this.error.set(this.shared.error());
    }
  }

  /** Publicerar en egen text åt alla, efter samma fråga. */
  protected async publishText(text: UserText): Promise<void> {
    const ok = confirm(
      `Publicera «${text.title}» åt alla? Den granskas först. Sedan får alla som använder appen texten på nivå ${text.level}, och du kan inte ta tillbaka den själv.`,
    );
    if (!ok) return;
    this.error.set('');
    if (await this.shared.publishText(text.id)) {
      this.toast.show(this.shared.sentMessage(text.id, text.title));
    } else if (this.shared.error()) {
      this.error.set(this.shared.error());
    }
  }

  /** Anmäler en text som någon annan har delat. Den tas bort här, och granskas på servern. */
  protected async reportText(text: UserText): Promise<void> {
    const reason = prompt(
      `Vad är fel med «${text.title}»? Skriv gärna en rad (frivilligt). Texten tas bort här och granskas.`,
      '',
    );
    if (reason === null) return;
    this.error.set('');
    if (await this.shared.report('texts', text.id, reason)) {
      this.toast.show('Tack. Texten är anmäld och borttagen här.');
    } else if (this.shared.error()) {
      this.error.set(this.shared.error());
    }
  }

  protected deleteBook(book: StoryData): void {
    if (confirm(`Ta bort boken «${book.title}»?`)) this.saga.removeBook(book.id);
  }

  /** Säger hur det gick, ritar omslaget om det går, och öppnar bokens första sida. */
  private bookDone(result: BookResult): void {
    const book = this.saga.book(result.id);
    if (!book) return;
    const notes = [`ca $${result.cost.toFixed(2)}`];
    if (result.missing) notes.push(`${result.missing} ord utan uppslag`);
    if (result.error) {
      this.error.set(
        `${result.written} av ${result.planned} sidor i «${book.title}» skrevs. Nästa gick inte: ${result.error.message} Tryck på «Skriv klart» för att fortsätta.`,
      );
      this.toast.show(`«${book.title}» · ${result.written} sidor · ${notes.join(' · ')}`);
    } else {
      this.toast.show(`«${book.title}» är klar · ${notes.join(' · ')}`);
    }
    void this.drawCover(book);
    // En ny bok öppnas på sin framsida.
    if (this.saga.itemsOf(book).length && !result.error)
      void this.router.navigate(['/fine', book.id]);
  }

  /** Gemini ritar ett omslag till en ny bok, om det går och boken inte har något än. */
  private async drawCover(book: StoryData): Promise<void> {
    if (!this.gemini.canDraw() || this.covers.url(book.id)) return;
    try {
      // Samma väg som omslagen som ritas av sig själva: Claude skriver prompten, och ritas
      // ett annat omslag just nu tar den boken efter det.
      await this.coverSupply.draw(book);
    } catch {
      // Omslaget är ett tillägg — det går att rita det under Omslag i stället.
    }
  }

  protected remove(text: UserText): void {
    if (confirm(`Ta bort «${text.title}»?`)) this.leggi.removeUserText(text.id);
  }

  protected sourceLabel(text: UserText): string {
    if (text.source === 'paste') return 'din text';
    const from =
      text.source === 'shared' ? 'av Claude · delad av någon' : 'skriven av Claude åt dig';
    const published =
      text.source === 'ai' && this.shared.isPublished(text.id)
        ? this.shared.isWaiting(text.id)
          ? ' · väntar på granskning'
          : ' · publicerad'
        : '';
    return `${from} · nivå ${text.level}${text.part && text.part > 1 ? ` · del ${text.part}` : ''}${published}`;
  }

  /** Öppnar den nya texten och säger det som är värt att veta om den. */
  private open(result: AiResult): void {
    const notes = [`ca $${result.cost.toFixed(2)}`];
    if (!result.faithful) notes.push('italienskan kan ha ändrats');
    if (result.missing.length) notes.push(`${result.missing.length} ord utan uppslag`);
    this.toast.show(`Klar · ${notes.join(' · ')}`);
    void this.router.navigate(['/leggi', result.text.id]);
  }

  private async run(task: () => Promise<void>): Promise<void> {
    this.error.set('');
    try {
      await task();
    } catch (e) {
      this.error.set(e instanceof AiError ? e.message : 'Något gick fel. Försök igen.');
    }
  }
}
