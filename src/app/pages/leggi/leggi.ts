import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { AiService } from '../../core/ai.service';
import { wordPrompt } from '../../core/ai-explain';
import { AudioService, Cue } from '../../core/audio.service';
import { textParts, WORD_VOICE } from '../../core/speech';
import { DataService } from '../../core/data.service';
import { LeggiService } from '../../core/leggi.service';
import { WORDS_FIRST } from '../../core/levels';
import { RIPASSO_NUDGE } from '../../core/ripasso';
import { chapterLabel } from '../../core/story';
import { StoryStore } from '../../core/story-store';
import { PILLAR_ABOUT, PILLAR_NAMES } from '../../core/profile';
import { SupplyService } from '../../core/supply.service';
import { shuffle } from '../../core/utils';
import { PillarId, ReadSummary, Token } from '../../models/leggi.models';
import { CoursePause } from '../../shared/course-pause';
import { Perche } from '../../shared/perche';
import { Topbar } from '../../shared/topbar';

/** Så långt ett svep över texten ska gå för att vända sidan, i px. */
const SWIPE_PX = 70;

interface Option {
  label: string;
  correct: boolean;
}

/** Läs en text: tryck på det du inte förstår, svara på en fråga om innehållet. */
@Component({
  selector: 'app-leggi',
  imports: [RouterLink, Topbar, Perche, CoursePause],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './leggi.html',
})
export class Leggi {
  /** Från routens :textId. */
  readonly textId = input.required<string>();

  private readonly data = inject(DataService);
  protected readonly leggi = inject(LeggiService);
  protected readonly ai = inject(AiService);
  protected readonly supply = inject(SupplyService);
  protected readonly audio = inject(AudioService);
  private readonly story = inject(StoryStore);

  // Texten som den var när den öppnades — den byts inte ut mitt i läsningen.
  protected readonly text = computed(() => {
    const id = this.textId();
    return untracked(() => this.leggi.text(id)) ?? null;
  });
  protected readonly tokens = computed(() => {
    const id = this.textId();
    return untracked(() => this.leggi.tokens(id));
  });
  /** Platsen i följetongen, om texten är en sida där. */
  protected readonly storyPage = computed(() => {
    const item = this.story.item(this.textId());
    return item?.kind === 'page' ? item : null;
  });
  /**
   * Rubrikraden säger var texten hör hemma — boken, grundkursen eller de lösa texterna —
   * och platsen där. Titeln står i själva texten.
   */
  protected readonly where = computed(() => {
    const item = this.storyPage();
    if (item) {
      const n = item.chapter.pages.length;
      const at = n > 1 ? ` · sida ${item.page.part} av ${n}` : '';
      return { step: `${chapterLabel(item.chapter)}${at}`, title: item.story.title };
    }
    const m = this.leggi.moment(this.textId());
    if (m) return { step: `Steg ${m.step} · moment ${m.n} av ${m.of}`, title: 'Trappan' };
    const own = this.leggi.userTexts().find((t) => t.id === this.textId());
    const title =
      own?.source === 'paste'
        ? 'Din text'
        : own?.source === 'shared'
          ? 'Delad av någon'
          : 'Skriven åt dig';
    return { step: 'Lös text', title };
  });

  /** Raden som öppnar ett kapitel, på kapitlets första sida: «Capitolo 2», «Prologo». */
  protected readonly opener = computed(() => {
    const item = this.storyPage();
    if (!item || item.chapter.pages[0]?.id !== item.page.id) return null;
    return item.chapter.n === 0 ? 'Prolog' : `Kapitel ${item.chapter.n}`;
  });

  /** Ordet som visas i förklaringsrutan. */
  protected readonly selected = signal<Token | null>(null);
  /** Nycklarna som slagits upp under den här läsningen. */
  protected readonly looked = signal<ReadonlySet<string>>(new Set());
  /** Färgar varje ord efter sin pelare. */
  protected readonly skeleton = signal(false);
  protected readonly asking = signal(false);
  protected readonly options = signal<Option[]>([]);
  protected readonly chosen = signal<Option | null>(null);
  protected readonly summary = signal<ReadSummary | null>(null);
  /** Sant när läsaren valt att se texten igen, med svenskan, efter frågan. */
  private readonly textAgain = signal(false);

  /** Det rätta svaret på frågan. */
  protected readonly rightOption = computed(() => this.options().find((o) => o.correct) ?? null);
  /** Texten syns efter frågan när läsaren ber om den — och alltid när svaret blev fel. */
  protected readonly withText = computed(
    () => !!this.summary() && (this.textAgain() || !this.chosen()?.correct),
  );
  /**
   * Bladet nertill: under läsningen med «Jag har läst texten», och annars bara när ett ord är
   * uppslaget.
   */
  protected readonly sheet = computed(
    () => !!this.selected() || (!this.asking() && !this.summary()),
  );
  /** Tipset om att trycka på orden visas tills den första texten är läst. */
  protected readonly firstTime = computed(() => this.leggi.reads() === 0);
  /** Den som börjar från början får veta att orden inte ska sitta än. */
  protected readonly beginner = computed(() => this.leggi.level() === 1);
  /**
   * På de två första stegen leder resultatet med orden som slogs upp — de är det nya man
   * tar med sig — och andelen på egen hand står under.
   */
  protected readonly wordsFirst = computed(() => (this.text()?.level ?? 99) <= WORDS_FIRST);

  protected readonly pillars = computed(() =>
    this.data.pillars().map((p) => ({
      id: p.pillarId as PillarId,
      title: p.pillarTitle,
      sv: PILLAR_NAMES[p.pillarId as PillarId] ?? '',
      about: PILLAR_ABOUT[p.pillarId as PillarId] ?? '',
    })),
  );

  protected readonly gloss = computed(() => {
    const entry = this.selected()?.entry;
    if (!entry) return null;
    const pillar = this.pillars().find((p) => p.id === entry.p);
    return {
      ...entry,
      form: this.selected()!.text.toLocaleLowerCase('it'),
      pillar: pillar ? `${pillar.title} · ${pillar.sv}` : '',
      about: pillar && this.firstOf(entry.p, this.selected()!.key) ? pillar.about : '',
      deckRef: entry.deck ? (this.data.deck(entry.deck) ?? null) : null,
    };
  });

  /**
   * Sant för det första ordet läsaren slår upp ur en pelare. Då står det under etiketten vad
   * pelaren är — «motorn» säger inget av sig självt. Ordet behåller raden tills texten är
   * läst, så att den står kvar om man trycker på det igen.
   */
  private firstOf(p: PillarId, key: string | null): boolean {
    if (this.leggi.profile().pillars.find((x) => x.p === p)?.looked) return false;
    const pillarOf = new Map<string, PillarId>();
    for (const t of this.tokens().flat()) if (t.key && t.entry) pillarOf.set(t.key, t.entry.p);
    for (const k of this.looked()) if (pillarOf.get(k) === p) return k === key;
    return true;
  }

  /**
   * Frågan till Claude om det valda ordet: formen, meningen och det appen redan sagt. Bara
   * när det finns något att fråga varför om — en regel, en ändelse eller en rad i uppslaget.
   * Ett rent glosord, «tranquillo = lugn», har inget varför.
   */
  protected readonly why = computed(() => {
    const token = this.selected();
    const text = this.text();
    if (!token?.entry || !text) return null;
    const { p, note } = token.entry;
    if (!note && p !== 'D2' && p !== 'D3') return null;
    const i = this.tokens().findIndex((sentence) => sentence.includes(token));
    if (i < 0) return null;
    return wordPrompt({
      form: token.text.toLocaleLowerCase('it'),
      sentence: text.sentences[i].it,
      entry: token.entry,
    });
  });

  /** Det som kommer efter en sida i en bok: nästa sida eller låten. Null efter den sista. */
  protected readonly storyAfter = computed(() =>
    this.storyPage() ? this.story.after(this.textId()) : null,
  );
  protected readonly afterSong = computed(() => {
    const after = this.storyAfter();
    return after?.kind === 'song' ? after.song : null;
  });
  protected readonly afterPage = computed(() => {
    const after = this.storyAfter();
    return after?.kind === 'page' ? after.page : null;
  });
  /** Kapitlet nästa sida öppnar, när den inte hör till samma kapitel som den här. */
  protected readonly afterChapter = computed(() => {
    const after = this.storyAfter();
    const item = this.storyPage();
    if (after?.kind !== 'page' || !item || after.chapter === item.chapter) return null;
    return after.chapter.n === 0 ? 'Prolog' : `Kapitel ${after.chapter.n}: ${after.chapter.title}`;
  });

  /**
   * Efter en lös text: boken läsaren håller på med, eller en bok på läsarens nivå som inte
   * är påbörjad. Inget under läsningen av en bok.
   */
  protected readonly bookOffer = computed(() => {
    if (this.storyPage()) return null;
    const open = this.leggi.openBook();
    const item = this.leggi.storyNext();
    if (open && item) {
      return {
        resume: true,
        title: open.title,
        sv: '',
        link: [item.kind === 'song' ? '/canzone' : '/leggi', item.id],
      };
    }
    const book = this.leggi.suggestedBook();
    return book
      ? { resume: false, title: book.title, sv: book.sv, link: ['/fine', book.id] }
      : null;
  });

  /**
   * Boken sidan hör till, när allt i den är läst — så att slutet syns. Räknas först när
   * sidan själv är läst, alltså efter frågan.
   */
  protected readonly bookDone = computed(() => {
    const item = this.storyPage();
    if (!item || !this.summary()) return null;
    const all = this.story.itemsOf(item.story);
    return all.every((i) => this.leggi.isRead(i.id)) ? item.story : null;
  });

  /** Vart det går härnäst — aldrig tillbaka till samma text. */
  protected readonly nextText = computed(() => {
    const next = this.leggi.next();
    return next && next.id !== this.textId() ? next : null;
  });
  /** Sant när det finns en oläst text att gå vidare till — inbyggd eller ur lagret. */
  protected readonly nextIsNew = computed(() => {
    const next = this.nextText();
    return !!next && !this.leggi.isRead(next.id);
  });
  /**
   * Antalet ord som är dags att repetera, när de är fler än RIPASSO_NUDGE —
   * annars 0. När Trappan vilar länkar rutan där redan till repetitionen.
   */
  protected readonly ripassoNudge = computed(() => {
    const due = this.leggi.dueWords().length;
    return due > RIPASSO_NUDGE && !this.leggi.coursePaused() ? due : 0;
  });
  /** Sant när nästa text bör beställas: allt är läst, eller kursen vilar, och servern finns. */
  protected readonly writeNext = computed(
    () => (this.leggi.courseDone() || this.leggi.coursePaused()) && this.ai.hasKey(),
  );

  // Webbläsarens egen röst — reserven när en mening saknar ljud. Finns bara där
  // webbläsaren faktiskt har en italiensk röst.
  private readonly synth = typeof speechSynthesis === 'undefined' ? null : speechSynthesis;
  protected readonly voice = signal<SpeechSynthesisVoice | null>(null);
  private readonly synthSpeaking = signal(false);
  /** Varför «Lyssna» inte gick att spela — visas under knapparna. */
  protected readonly speechError = signal('');

  /**
   * Texten som delar att spela, mening för mening: det berättaren läser och replikerna,
   * var och en med sin röst. Varje del är märkt med meningen den står i.
   */
  private readonly cues = computed<Cue[][]>(() => {
    const text = this.text();
    if (!text) return [];
    return textParts(text).map((parts, i) => parts.map((p) => ({ ...p, mark: `s${i}` })));
  });

  /** Sant om hela texten går att spela med riktigt ljud. */
  private readonly hasAudio = computed(() => {
    const cues = this.cues();
    return cues.length > 0 && cues.flat().every((c) => this.audio.can(c));
  });
  /** Sant om texten går att lyssna på, på det ena eller andra sättet. */
  protected readonly canListen = computed(() => this.hasAudio() || !!this.voice());
  /** Meningen som spelas just nu — null när ingen gör det. */
  protected readonly playingSentence = computed(() => {
    const mark = this.audio.playing()?.mark;
    return mark?.startsWith('s') ? Number(mark.slice(1)) : null;
  });
  protected readonly speaking = computed(
    () => this.synthSpeaking() || this.audio.loading() || this.playingSentence() !== null,
  );

  /** Det valda ordet och meningen det står i, om de går att spela. */
  protected readonly sound = computed(() => {
    const token = this.selected();
    if (!token?.key) return null;
    const i = this.tokens().findIndex((sentence) => sentence.includes(token));
    const word: Cue = { text: token.key, voice: WORD_VOICE, mark: 'word' };
    const sentence = (this.cues()[i] ?? []).map((c) => ({ ...c, mark: 'sentence' }));
    return {
      word: this.audio.can(word) ? word : null,
      sentence: sentence.length && sentence.every((c) => this.audio.can(c)) ? sentence : null,
    };
  });

  constructor() {
    // Ny text (även via «Nästa text») — börja om från början.
    effect(() => {
      const text = this.text();
      untracked(() => {
        this.stopSpeaking();
        this.selected.set(null);
        this.looked.set(new Set());
        this.asking.set(false);
        this.chosen.set(null);
        this.summary.set(null);
        this.textAgain.set(false);
        this.options.set(
          text
            ? shuffle(
                text.question.options.map((label, i) => ({
                  label,
                  correct: i === text.question.answer,
                })),
              )
            : [],
        );
      });
    });

    // Luften under texten följer bladets höjd, så att sista raden går att nå med bladet öppet.
    const resize =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(([entry]) =>
            this.sheetHeight.set(Math.ceil(entry.target.getBoundingClientRect().height)),
          );
    effect((onCleanup) => {
      const el = this.sheetEl()?.nativeElement;
      if (!el || !resize) return;
      resize.observe(el);
      onCleanup(() => resize.unobserve(el));
    });
    inject(DestroyRef).onDestroy(() => resize?.disconnect());

    if (this.synth) {
      const pick = () =>
        this.voice.set(this.synth!.getVoices().find((v) => v.lang.startsWith('it')) ?? null);
      pick();
      this.synth.addEventListener('voiceschanged', pick);
      inject(DestroyRef).onDestroy(() => {
        this.synth!.removeEventListener('voiceschanged', pick);
        this.stopSpeaking();
      });
    }
  }

  /** Bladet nertill, och hur högt det är just nu — så mycket luft behövs under texten. */
  private readonly sheetEl = viewChild<ElementRef<HTMLElement>>('sheetEl');
  protected readonly sheetHeight = signal(0);

  /** Visar ordets förklaring. Under läsningen räknas det som ett uppslag. */
  protected lookUp(token: Token, event?: Event): void {
    if (!token.key) return;
    if (this.selected() === token) {
      this.selected.set(null);
      return;
    }
    this.selected.set(token);
    if (!this.summary()) this.looked.update((set) => new Set(set).add(token.key!));
    // Hamnar ordet bakom bladet rullas det fram ovanför, när bladet har ritats.
    const word = event?.currentTarget;
    if (word instanceof HTMLElement) {
      setTimeout(() => {
        const sheet = this.sheetEl()?.nativeElement.getBoundingClientRect();
        if (!sheet) return;
        const over = word.getBoundingClientRect().bottom - (sheet.top - 16);
        if (over > 0) window.scrollBy({ top: over, behavior: 'smooth' });
      });
    }
  }

  protected ask(): void {
    this.asking.set(true);
    this.selected.set(null);
    setTimeout(() =>
      document.getElementById('lt-q')?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
    );
  }

  /** Visar eller döljer texten med svenskan efter frågan. */
  protected showText(): void {
    const show = !this.textAgain();
    this.textAgain.set(show);
    if (show) {
      setTimeout(() =>
        document.getElementById('lt-text')?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
      );
    }
  }

  /** Var ett svep över texten började — ett svep åt vänster vänder sidan. */
  private swipeStart: { x: number; y: number } | null = null;

  protected swipeDown(e: PointerEvent): void {
    this.swipeStart = { x: e.clientX, y: e.clientY };
  }

  /** Ett tydligt svep åt vänster betyder «jag har läst» — frågan kommer. */
  protected swipeUp(e: PointerEvent): void {
    const start = this.swipeStart;
    this.swipeStart = null;
    if (!start || this.asking() || this.summary()) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (dx < -SWIPE_PX && Math.abs(dy) < Math.abs(dx) / 2) {
      // Ett svep med musen markerar text på vägen — det var inte meningen.
      window.getSelection()?.removeAllRanges();
      this.ask();
    }
  }

  protected answer(option: Option): void {
    if (this.chosen()) return;
    this.chosen.set(option);
    this.selected.set(null);
    this.summary.set(
      this.leggi.complete(this.textId(), this.looked(), this.tokens(), option.correct),
    );
    window.scrollTo({ top: 0 });
  }

  protected async toggleSpeech(): Promise<void> {
    const text = this.text();
    if (!text) return;
    if (this.speaking()) {
      this.stopSpeaking();
      return;
    }
    this.speechError.set('');
    // Riktigt ljud om hela texten har det; annars webbläsarens röst.
    if (this.hasAudio() && (await this.audio.play(this.cues().flat()))) return;
    const voice = this.voice();
    if (!this.synth || !voice) {
      this.speechError.set(this.audio.error() || 'Texten gick inte att spela upp.');
      return;
    }
    // Mening för mening: Chrome på Android tystnar på långa stycken, och en
    // cancel() precis före speak() kan svälja det som ska läsas.
    if (this.synth.speaking || this.synth.pending) this.synth.cancel();
    const sentences = text.sentences.map((s) => s.it).filter((s) => s.trim());
    sentences.forEach((sentence, i) => {
      const utterance = new SpeechSynthesisUtterance(sentence);
      utterance.voice = voice;
      utterance.lang = voice.lang;
      utterance.rate = 0.85;
      if (i === sentences.length - 1) utterance.onend = () => this.synthSpeaking.set(false);
      utterance.onerror = (e) => {
        this.synthSpeaking.set(false);
        if (e.error !== 'interrupted' && e.error !== 'canceled') {
          this.speechError.set(`Telefonens röst kunde inte läsa texten (${e.error}).`);
        }
      };
      this.synth!.speak(utterance);
    });
    this.synthSpeaking.set(sentences.length > 0);
    // Startar inget inom några sekunder är telefonens röst trasig — säg det i stället för att tiga.
    setTimeout(() => {
      if (this.synthSpeaking() && this.synth && !this.synth.speaking) {
        this.synth.cancel();
        this.synthSpeaking.set(false);
        this.speechError.set(
          'Telefonens röst svarar inte. Kontrollera talsyntesen i telefonens inställningar.',
        );
      }
    }, 4000);
  }

  /** Spelar ett ord eller en mening ur uppslaget. */
  protected say(cues: Cue[]): void {
    this.stopSpeaking();
    void this.audio.play(cues);
  }

  private stopSpeaking(): void {
    this.speechError.set('');
    this.audio.stop();
    this.synth?.cancel();
    this.synthSpeaking.set(false);
  }
}
