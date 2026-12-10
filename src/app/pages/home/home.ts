import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AiService } from '../../core/ai.service';
import { CoverStore } from '../../core/cover-store';
import { CoverSupply } from '../../core/cover-supply';
import { LeggiService } from '../../core/leggi.service';
import { Fit, fit, FIT_LABEL, level, spanLabel, trappanAbout } from '../../core/levels';
import { SharedService } from '../../core/shared.service';
import { RIPASSO_MAX } from '../../core/ripasso';
import { StatsService } from '../../core/stats.service';
import { chapterLabel, levelSpan, songCount } from '../../core/story';
import { StoryStore } from '../../core/story-store';
import { SupplyService } from '../../core/supply.service';
import { Lettura, UserText } from '../../models/leggi.models';
import { CoursePause } from '../../shared/course-pause';

/** Så många lästa delar som syns före den du står på, och hur många delar fönstret rymmer. */
const STORY_BEHIND = 2;
const STORY_WINDOW = 7;

@Component({
  selector: 'app-home',
  imports: [RouterLink, NgTemplateOutlet, CoursePause],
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

  /** «Buongiorno» eller «Buonasera», efter klockan — med svenskan under. */
  protected readonly greeting =
    new Date().getHours() < 17
      ? { it: 'Buongiorno', sv: 'God dag' }
      : { it: 'Buonasera', sv: 'God kväll' };

  /**
   * Kortet överst. En oläst text går alltid först — en inbyggd, eller en ur lagret. Är
   * allt läst visar kortet att nästa text skrivs, leder till beställningen, eller — utan
   * nyckel — föreslår en omläsning. När grundkursen vilar och inget på läsarens nivå står
   * på tur visar kortet vad som går att läsa i stället.
   */
  protected readonly reading = computed(() => {
    const step = this.leggi.step();
    const total = this.leggi.texts().length;
    if (!step && this.leggi.coursePaused()) return { kind: 'pause' as const, total };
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
    const levels = parts.flatMap((t) => (t.level ? [t.level] : []));
    return {
      items,
      /** Nivåerna delarna är skrivna på, lägst och högst — null om ingen del säger det. */
      span: levels.length ? ([Math.min(...levels), Math.max(...levels)] as [number, number]) : null,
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

  /** Vad Trappan är — står över prickarna när den fälls ut. */
  protected readonly trappan = computed(() => {
    const texts = this.leggi.texts();
    return trappanAbout(texts.map((t) => t.level ?? 1));
  });

  /** Trappans texter, steg för steg med en prick per moment — fälls ut från bokhyllan. */
  protected readonly basicsOpen = signal(false);
  protected readonly stairs = computed(() => {
    const texts = this.leggi.texts();
    const steps = [...new Set(texts.map((t) => t.level ?? 1))].sort((a, b) => a - b);
    return steps.map((step) => ({
      step,
      label: level(step).label,
      texts: texts.filter((t) => (t.level ?? 1) === step),
    }));
  });

  /**
   * Biblioteket: Trappan, dina texter på din nivå, och böckerna — var och en med
   * omslag och hur långt den är läst. Uppdelat i det som är kvar att läsa (påbörjat först)
   * och det som är läst.
   */
  protected readonly shelf = computed(() => {
    const texts = this.leggi.texts();
    const levels = texts.map((t) => t.level ?? 1);
    const basics = {
      id: 'grundkurs',
      title: 'Trappan',
      cover: null as string | null,
      // Läsarens Trappa: stegen under startsteget räknas inte.
      read: this.leggi.readCount(),
      total: this.leggi.course().length,
      note: '',
      link: null as string[] | null,
      fragment: null as string | null,
      tags: this.tags(
        levels.length ? [Math.min(...levels), Math.max(...levels)] : null,
        0,
        this.leggi.courseDone() ? undefined : (this.leggi.courseNext()?.level ?? null),
      ),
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
          tags: this.tags(levelSpan(s), songCount(s), read < items.length ? null : undefined),
        };
      });
    const stock = this.leggi.stock().length;
    const yours = stock
      ? [
          {
            id: 'dina-texter',
            title: 'Dina texter',
            cover: null,
            read: 0,
            total: stock,
            note: `${stock} på ditt steg`,
            link: ['/testi'],
            fragment: 'dina-texter' as string | null,
            tags: null,
          },
        ]
      : [];
    // Färgen följer boken, var i biblioteket den än står.
    return [basics, ...yours, ...books].map((b, i) => ({ ...b, c: i % 4 }));
  });

  /**
   * Märkena under en bok: nivåspannet och, för det som inte är läst, hur det passar läsaren
   * — räknat från `from`, nivån där läsningen tar vid (null: bokens första nivå, undefined:
   * ingen passform). Plus antalet låtar, om boken har några.
   */
  private tags(
    span: [number, number] | null,
    songs: number,
    from: number | null | undefined,
  ): { span: string; fit: Fit | null; label: string; songs: number } | null {
    if (!span) return null;
    const at = this.leggi.level();
    const f = from === undefined ? null : fit(from ?? span[0], at);
    const label = [
      spanLabel(span),
      ...(f ? [FIT_LABEL[f]] : []),
      ...(songs ? [`${songs} ${songs === 1 ? 'låt' : 'låtar'}`] : []),
    ].join(', ');
    return { span: spanLabel(span), fit: f, label, songs };
  }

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

  /** Steget läsaren står på — se LeggiService.standing. */
  protected readonly level = computed(() => level(this.leggi.standing()));

  /** Antal frågor en repetition skulle få just nu — 0 när inget väntar. */
  protected readonly ripasso = computed(() =>
    Math.min(
      RIPASSO_MAX,
      this.leggi.openWords().length + Math.min(2, this.stats.weakTags().length),
    ),
  );

  private label(text: Lettura, again: boolean): string {
    const item = this.saga.item(text.id);
    if (item?.kind === 'page') {
      return `${again ? 'Läs om' : 'Läs'} · ${item.story.title} · ${chapterLabel(item.chapter)}`;
    }
    const m = this.leggi.moment(text.id);
    if (m) return `${again ? 'Läs om' : 'Trappan'} · steg ${m.step} · moment ${m.n} av ${m.of}`;
    const { source } = text as UserText;
    const from = source === 'shared' ? 'delad av någon' : 'skriven åt dig';
    return `Dina texter · ${from}`;
  }
}
