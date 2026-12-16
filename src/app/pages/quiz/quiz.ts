import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { answerPrompt } from '../../core/ai-explain';
import { QuizService } from '../../core/quiz.service';
import { listenParts } from '../../core/speech';
import { mdBold } from '../../core/utils';
import { McQuestion, MatchQuestion, QueuedQuestion, TfQuestion } from '../../models/quiz.models';
import { HintLadder } from '../../shared/hint-ladder';
import { Perche } from '../../shared/perche';
import { Topbar } from '../../shared/topbar';
import { MatchQuestionComponent } from './match-question';
import { McQuestionComponent } from './mc-question';
import { TfQuestionComponent } from './tf-question';

interface Feedback {
  correct: boolean;
  headline: string;
  body: string;
  retried: boolean;
  /** Frågan till Claude om läsaren vill veta varför — null där det inte finns något att fråga om. */
  why: string | null;
}

@Component({
  selector: 'app-quiz',
  imports: [
    Topbar,
    Perche,
    HintLadder,
    McQuestionComponent,
    TfQuestionComponent,
    MatchQuestionComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './quiz.html',
})
export class Quiz {
  /** Från routens :deckId. */
  readonly deckId = input.required<string>();

  private readonly router = inject(Router);
  protected readonly quiz = inject(QuizService);

  protected readonly feedback = signal<Feedback | null>(null);
  /** Alternativet som valdes på den aktuella flervalsfrågan. */
  private picked: string | null = null;
  /** Sant när en ledtråd togs fram på den aktuella frågan. */
  private hinted = false;

  /** Ordet och exempelmeningen att lyssna på, i en ordfråga. */
  protected readonly listen = computed(() => {
    const q = this.quiz.current();
    return q?.type === 'mc' ? listenParts(q) : null;
  });

  protected readonly kindLabel = computed(() => {
    const q = this.quiz.current();
    if (!q) return '';
    if (q.type === 'tf') return 'Sant eller falskt';
    if (q.type === 'match') return 'Para ihop';
    return q.kind || 'Flerval';
  });

  constructor() {
    // Rundan är slut (även vid bakåtnavigering hit) — visa resultatet i stället.
    effect(() => {
      if (this.quiz.roundOver()) {
        void this.router.navigate(['/deck', this.deckId(), 'result']);
      }
    });
  }

  protected readonly bold = mdBold;
  protected asMc = (q: QueuedQuestion) => q as McQuestion;
  protected asTf = (q: QueuedQuestion) => q as TfQuestion;
  protected asMatch = (q: QueuedQuestion) => q as MatchQuestion;

  protected onAnswer(correct: boolean): void {
    const q = this.quiz.current();
    if (!q || this.feedback()) return;
    const deck = this.quiz.deck();
    const why =
      q.type === 'match' ? null : answerPrompt({ question: q, picked: this.picked, correct, deck });
    const retried = this.quiz.submit(correct, this.hinted);
    this.feedback.set({ ...buildFeedback(q, correct, retried), why });
  }

  protected onHint(): void {
    this.hinted = true;
  }

  protected onPicked(option: string): void {
    this.picked = option;
  }

  protected next(): void {
    this.picked = null;
    this.hinted = false;
    this.feedback.set(null);
    if (!this.quiz.advance()) {
      void this.router.navigate(['/deck', this.deckId(), 'result']);
    }
  }
}

function buildFeedback(
  q: QueuedQuestion,
  correct: boolean,
  retried: boolean,
): Omit<Feedback, 'why'> {
  if (q.type === 'match') {
    return {
      correct,
      headline: correct ? 'Perfetto! Helt rätt.' : 'Nästan.',
      body: correct
        ? 'Alla par rätt, utan en enda miss. +1 poäng.'
        : 'Alla par rätt till slut, men med en miss — ingen poäng den här gången.',
      retried,
    };
  }
  return {
    correct,
    headline: correct ? 'Giusto! Rätt.' : 'Inte riktigt.',
    body: mdBold(q.explain),
    retried,
  };
}
