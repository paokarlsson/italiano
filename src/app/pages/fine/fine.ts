import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AiService } from '../../core/ai.service';
import { DataService } from '../../core/data.service';
import { recommend } from '../../core/recommend';
import { StatsService } from '../../core/stats.service';
import { CoverStore } from '../../core/cover-store';
import { LeggiService } from '../../core/leggi.service';
import { SharedService } from '../../core/shared.service';
import { fit, FIT_LABEL, spanLabel } from '../../core/levels';
import { bookSummary, chapterLabel, levelSpan, songCount } from '../../core/story';
import { StoryStore } from '../../core/story-store';
import { ToastService } from '../../core/toast.service';
import { Topbar } from '../../shared/topbar';

const DAY = 24 * 60 * 60 * 1000;

/**
 * Bokens fram- och baksida. Obörjad är den framsidan: omslaget, vad den handlar om, och
 * första sidan. Läst till slut är den baksidan — Fine: hur det gick, läsarens omdöme, och
 * tre vägar vidare: uppföljaren, att öva på det som skavde, eller startsidan.
 */
@Component({
  selector: 'app-fine',
  imports: [RouterLink, Topbar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './fine.html',
})
export class Fine {
  /** Från routens :storyId. */
  readonly storyId = input.required<string>();

  private readonly saga = inject(StoryStore);
  private readonly leggi = inject(LeggiService);
  private readonly covers = inject(CoverStore);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly data = inject(DataService);
  private readonly stats = inject(StatsService);
  protected readonly shared = inject(SharedService);
  protected readonly ai = inject(AiService);

  protected readonly book = computed(
    () => this.saga.stories().find((s) => s.id === this.storyId()) ?? null,
  );
  protected readonly cover = computed(() => this.covers.url(this.storyId()));
  protected readonly summary = computed(() => {
    const book = this.book();
    return book ? bookSummary(this.saga.itemsOf(book), this.leggi.progress().texts) : null;
  });

  /** «på 3 dagar», «i dag» — hur länge läsningen pågick, när det går att säga. */
  protected readonly span = computed(() => {
    const s = this.summary();
    if (!s?.first || !s.last) return '';
    const days = Math.round((s.last - s.first) / DAY);
    if (days < 1) return 'på en dag';
    return days === 1 ? 'på två dagar' : `på ${days + 1} dagar`;
  });

  /** Kapitlen, med en prick per sida och låt — för att hoppa till en viss sida. */
  protected readonly chapters = computed(() => {
    const book = this.book();
    if (!book) return [];
    const next = this.saga.itemsOf(book).find((i) => !this.leggi.isRead(i.id))?.id ?? null;
    return book.chapters.map((chapter) => ({
      n: chapter.n,
      label: chapterLabel(chapter),
      items: [
        ...chapter.pages.map((p) => ({
          id: p.id,
          link: ['/leggi', p.id],
          label: String(p.part),
          title: p.title,
        })),
        ...chapter.songs.map((s) => ({
          id: s.id,
          link: ['/canzone', s.id],
          label: '♪',
          title: s.title,
        })),
      ].map((i) => ({ ...i, read: this.leggi.isRead(i.id), next: i.id === next })),
    }));
  });

  /** Det första olästa i boken — för en bok som inte är läst till slut. */
  protected readonly resume = computed(() => {
    const book = this.book();
    if (!book) return null;
    const item = this.saga.itemsOf(book).find((i) => !this.leggi.isRead(i.id));
    if (!item) return null;
    return {
      link: [item.kind === 'page' ? '/leggi' : '/canzone', item.id],
      label: `${chapterLabel(item.chapter)} · ${item.kind === 'page' ? item.page.title : item.song.title}`,
    };
  });

  /**
   * Märkena: nivåspannet, hur boken passar läsaren innan den är läst till slut, och
   * antalet låtar.
   */
  protected readonly tags = computed(() => {
    const book = this.book();
    const s = this.summary();
    if (!book || !s) return null;
    const span = levelSpan(book);
    const f = s.done ? null : fit(span[0], this.leggi.level());
    const songs = songCount(book);
    return {
      span: spanLabel(span),
      fit: f,
      fitLabel: f ? FIT_LABEL[f] : '',
      songs: songs ? `${songs} ${songs === 1 ? 'låt' : 'låtar'}` : '',
    };
  });

  /** En bok att läsa härnäst — en på läsarens nivå som inte är påbörjad. */
  protected readonly nextBook = computed(() => {
    const book = this.leggi.suggestedBook();
    if (!book || book.id === this.storyId()) return null;
    return { title: book.title, link: ['/fine', book.id] };
  });

  /** Uppföljaren, om den redan är skriven — då skrivs ingen till. */
  protected readonly sequel = computed(() => this.saga.sequel(this.storyId()) ?? null);

  /**
   * Att öva på det som skavde: repetitionen när det finns öppna ord, annars mazzot som
   * uppslagen pekar mot mest.
   */
  protected readonly practice = computed(() => {
    if (this.leggi.openWords().length)
      return { label: 'Öva på orden du slog upp', link: ['/ripasso'] };
    const [top] = recommend(
      {
        pillars: this.data.pillars(),
        lookups: this.leggi.profile().decks,
        stats: this.stats.stats(),
      },
      1,
    );
    return top ? { label: `Öva: ${top.title}`, link: ['/deck', top.deckId] } : null;
  });

  /** Sant när boken är en egen som går att publicera härifrån just nu. */
  protected readonly publishable = computed(() => {
    const book = this.book();
    return !!book && this.shared.canShare && this.shared.pendingBooks().includes(book);
  });

  // Omdömet: stjärnorna sparas direkt, raden när den lämnas.
  protected readonly review = computed(() => this.saga.review(this.storyId()));
  protected readonly stars = [1, 2, 3, 4, 5] as const;
  protected readonly note = signal<string | null>(null);
  protected readonly noteText = computed(() => this.note() ?? this.review()?.note ?? '');

  protected rate(stars: number): void {
    this.saga.setReview(this.storyId(), stars, this.noteText());
  }

  protected setNote(event: Event): void {
    this.note.set((event.target as HTMLTextAreaElement).value);
  }

  protected saveNote(): void {
    const review = this.review();
    if (review && this.note() !== null) {
      this.saga.setReview(this.storyId(), review.stars, this.note()!);
      this.toast.show('Omdömet är sparat');
    }
  }

  /** Delar att boken är läst: med telefonens delning, annars som en kopierad rad. */
  protected async share(): Promise<void> {
    const book = this.book();
    const s = this.summary();
    if (!book || !s) return;
    const review = this.review();
    const lines = [
      `Ho finito «${book.title}»! 📖`,
      `${s.pages} sidor på italienska, ${s.own} % på egen hand.`,
      ...(review ? [`${'★'.repeat(review.stars)}${'☆'.repeat(5 - review.stars)}`] : []),
      ...(review?.note.trim() ? [`”${review.note.trim()}”`] : []),
    ];
    const text = lines.join('\n');
    const url = document.baseURI;
    try {
      if (navigator.share) {
        await navigator.share({ title: book.title, text, url });
        return;
      }
      await navigator.clipboard.writeText(`${text}\n${url}`);
      this.toast.show('Kopierat — klistra in var du vill');
    } catch (e) {
      // Att avbryta delningen är inget fel.
      if (e instanceof DOMException && e.name === 'AbortError') return;
      this.toast.show('Det gick inte att dela härifrån');
    }
  }

  protected async publish(): Promise<void> {
    const book = this.book();
    if (!book) return;
    const ok = confirm(
      `Publicera «${book.title}» åt alla? Den granskas först. Sedan får alla som använder appen boken, och du kan inte ta tillbaka den själv.`,
    );
    if (ok && (await this.shared.publishBook(book.id))) {
      this.toast.show(this.shared.sentMessage(book.id, book.title));
    } else if (ok && this.shared.error()) {
      this.toast.show(this.shared.error());
    }
  }

  /** Vem som skrev boken: Claude åt läsaren, Claude åt någon annan, eller appen. */
  protected readonly origin = computed(() => {
    const own = this.book()?.own;
    if (!own) return 'Skriven med hjälp av AI';
    return own.shared ? 'Skriven av Claude · delad av någon' : 'Skriven av Claude åt dig';
  });

  /** Anmäler en bok som någon annan har delat. Den tas bort här, och granskas på servern. */
  protected async report(): Promise<void> {
    const book = this.book();
    if (!book?.own?.shared) return;
    const reason = prompt(
      `Vad är fel med «${book.title}»? Skriv gärna en rad (frivilligt). Boken tas bort här och granskas.`,
      '',
    );
    if (reason === null) return;
    if (await this.shared.report('books', book.id, reason)) {
      this.toast.show('Tack. Boken är anmäld och borttagen här.');
      void this.router.navigateByUrl('/');
    } else if (this.shared.error()) {
      this.toast.show(this.shared.error());
    }
  }
}
