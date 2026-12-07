import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AiService } from '../../core/ai.service';
import { CoverStore } from '../../core/cover-store';
import { CoverSupply } from '../../core/cover-supply';
import { LeggiService } from '../../core/leggi.service';
import { level } from '../../core/levels';
import { SharedService } from '../../core/shared.service';
import { RIPASSO_MAX } from '../../core/ripasso';
import { StatsService } from '../../core/stats.service';
import { chapterLabel } from '../../core/story';
import { StoryStore } from '../../core/story-store';
import { SupplyService } from '../../core/supply.service';
import { Lettura, UserText } from '../../models/leggi.models';

/** Så många lästa delar som syns före den du står på, och hur många delar fönstret rymmer. */
const STORY_BEHIND = 2;
const STORY_WINDOW = 7;

@Component({
  selector: 'app-home',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './home.html',
})
export class Home {
  protected readonly stats = inject(StatsService);
  protected readonly leggi = inject(LeggiService);
  protected readonly ai = inject(AiService);
  protected readonly supply = inject(SupplyService);
  protected readonly shared = inject(SharedService);
  protected readonly saga = inject(StoryStore);
  private readonly covers = inject(CoverStore);
  protected readonly coverSupply = inject(CoverSupply);

  /** Omslaget som ritas just nu, med bokens titel. */
  protected readonly drawing = computed(() => {
    const w = this.coverSupply.working();
    if (!w) return null;
    const story = this.saga.stories().find((s) => s.id === w.book);
    return story ? { title: story.title, step: w.step } : null;
  });

  /** «Buongiorno» eller «Buonasera», efter klockan. */
  protected readonly greeting = new Date().getHours() < 17 ? 'Buongiorno' : 'Buonasera';

  /**
   * Kortet överst. En oläst text går alltid först — en inbyggd, eller en ur lagret. Är
   * allt läst visar kortet att nästa text skrivs, leder till beställningen, eller — utan
   * nyckel — föreslår en omläsning.
   */
  protected readonly reading = computed(() => {
    const step = this.leggi.step();
    const total = this.leggi.texts().length;
    if (step?.kind === 'song') {
      const item = this.saga.item(step.song.id)!;
      return {
        kind: 'song' as const,
        song: step.song,
        label: `${item.story.title} · ${chapterLabel(item.chapter)} · låten`,
        total,
      };
    }
    const next = step?.text;
    if (!next) return null;
    if (this.saga.page(next.id) && this.supply.pageComing(next.id)) {
      return { kind: 'adapting' as const, total, label: this.label(next, false) };
    }
    const text = (again: boolean) => ({
      kind: 'text' as const,
      text: next,
      label: this.label(next, again),
      total,
    });
    if (!this.leggi.isRead(next.id)) return text(false);
    if (this.supply.textComing()) return { kind: 'coming' as const, total };
    if (this.ai.hasKey()) return { kind: 'write' as const, total };
    return text(true);
  });

  /**
   * Berättelsen som ett fönster, inte en hel rad: de två senast lästa delarna, den du står
   * på, och det som ligger färdigt efter den. Null innan någon del finns.
   */
  protected readonly story = computed(() => {
    const parts = this.leggi.story();
    if (!parts.length) return null;
    const read = (t: UserText) => this.leggi.isRead(t.id);
    const first = parts.findIndex((t) => !read(t));
    // Är allt läst står du efter den sista.
    const at = first < 0 ? parts.length : first;
    const from = Math.max(0, at - STORY_BEHIND);
    const items = parts.slice(from, from + STORY_WINDOW).map((t, k) => ({
      id: t.id,
      n: t.part ?? from + k + 1,
      title: t.title,
      state: read(t) ? 'read' : from + k === at ? 'current' : 'stock',
    }));
    const last = parts[parts.length - 1];
    return {
      items,
      /** Delarna utanför fönstret. */
      before: from,
      after: parts.length - from - items.length,
      /** Numret nästa del får, när den skrivs. */
      next: (last.part ?? parts.length) + 1,
      read: parts.filter(read).length,
      total: parts.length,
    };
  });

  /**
   * Sammanfattningen av förra delen, när kortet visar en del i berättelsen. Claude skrev
   * den för att kunna fortsätta — här påminner den om var man var.
   */
  protected readonly recap = computed(() => {
    const r = this.reading();
    if (r?.kind !== 'text') return null;
    // I följetongen: scenen på sidan före, så som planen beskriver den.
    const item = this.saga.item(r.text.id);
    if (item) {
      const items = this.saga.itemsOf(item.story);
      const at = items.indexOf(item);
      const before = items
        .slice(0, at)
        .reverse()
        .find((i) => i.kind === 'page');
      return before?.kind === 'page' ? before.page.scene : null;
    }
    const parts = this.leggi.story();
    const i = parts.findIndex((t) => t.id === r.text.id);
    return i > 0 ? (parts[i - 1].recap ?? null) : null;
  });

  /** Texten eller låten kortet överst visar. */
  protected readonly currentId = computed(() => {
    const r = this.reading();
    return r?.kind === 'text' ? r.text.id : r?.kind === 'song' ? r.song.id : null;
  });

  /** Grundkursens texter, som en rad prickar — fälls ut från bokhyllan. */
  protected readonly basicsOpen = signal(false);

  /**
   * Biblioteket: grundkursen, berättelsen Claude skriver, och böckerna — var och en med
   * omslag och hur långt den är läst. Uppdelat i det som är kvar att läsa (påbörjat först)
   * och det som är läst.
   */
  protected readonly shelf = computed(() => {
    const texts = this.leggi.texts();
    const basics = {
      id: 'grundkurs',
      title: 'Grundkursen',
      cover: null as string | null,
      read: this.leggi.readCount(),
      total: texts.length,
      note: '',
      link: null as string[] | null,
      fragment: null as string | null,
    };
    basics.note =
      basics.read === basics.total
        ? 'Läst'
        : basics.read
          ? `${basics.read} av ${basics.total}`
          : `Oläst · ${basics.total} texter`;
    const books = this.saga
      .stories()
      .filter((s) => this.saga.itemsOf(s).length)
      .map((s) => {
        const items = this.saga.itemsOf(s);
        const read = items.filter((i) => this.leggi.isRead(i.id)).length;
        const pages = s.chapters.reduce((n, c) => n + c.pages.length, 0);
        const note =
          read === items.length
            ? 'Läst'
            : read
              ? `${read} av ${items.length}`
              : `Oläst · ${pages} ${pages === 1 ? 'sida' : 'sidor'}${s.own && !s.own.shared ? ' · din' : ''}`;
        return {
          id: s.id,
          title: s.title,
          cover: this.covers.url(s.id),
          read,
          total: items.length,
          note,
          link: ['/fine', s.id],
          fragment: null as string | null,
        };
      });
    const parts = this.story();
    const told = parts
      ? [
          {
            id: 'berattelsen',
            title: 'Berättelsen',
            cover: null,
            read: parts.read,
            total: parts.total,
            note: `${parts.read} av ${parts.total}`,
            link: ['/testi'],
            fragment: 'dina-texter' as string | null,
          },
        ]
      : [];
    // Färgen följer boken, var i biblioteket den än står.
    return [basics, ...told, ...books].map((b, i) => ({ ...b, c: i % 4 }));
  });

  /** Det som är kvar att läsa: påbörjat först, sedan oläst. */
  protected readonly toRead = computed(() => {
    const left = this.shelf().filter((b) => b.read < b.total);
    return [...left.filter((b) => b.read > 0), ...left.filter((b) => b.read === 0)];
  });
  /** Det som är läst till slut. */
  protected readonly done = computed(() =>
    this.shelf().filter((b) => b.total && b.read >= b.total),
  );

  /** Sant när grundkursen står bland det lästa — dess prickar fälls ut där. */
  protected readonly basicsDone = computed(() => this.done().some((b) => b.id === 'grundkurs'));

  /** Egna texter och böcker som går att publicera men inte är det. */
  protected readonly unpublished = computed(
    () =>
      this.leggi.userTexts().filter((t) => this.shared.canPublishText(t)).length +
      this.shared.pendingBooks().length,
  );

  protected readonly level = computed(() => level(this.leggi.level()));

  /** Antal frågor en repetition skulle få just nu — 0 när inget skaver. */
  protected readonly ripasso = computed(() =>
    Math.min(
      RIPASSO_MAX,
      this.leggi.openWords().length + Math.min(2, this.stats.weakTags().length),
    ),
  );

  private label(text: Lettura, again: boolean): string {
    const item = this.saga.item(text.id);
    if (item?.kind === 'page') {
      const own = this.saga.adaptation(text.id) ? ' · omskriven åt dig' : '';
      return `${again ? 'Läs om' : 'Leggi'} · ${item.story.title} · ${chapterLabel(item.chapter)}${own}`;
    }
    const number = this.leggi.number(text.id);
    if (number) {
      return `${again ? 'Läs om' : 'Grundkursen'} · text ${number} av ${this.leggi.texts().length}`;
    }
    const { part, source } = text as UserText;
    const from = source === 'shared' ? 'delad av någon' : 'skriven åt dig';
    return `Leggi · ${from}${part && part > 1 ? ` · del ${part}` : ''}`;
  }
}
