import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { Swipe } from '../core/placement';

/** Så långt kortet ska dras innan det räknas som ett svar, i px. */
const THRESHOLD = 90;
/** Så långt innan stämpeln syns. */
const HINT = 28;
/** Så länge kortet flyger iväg innan svaret lämnas, i ms. */
const FLY_MS = 230;

const STAMP: Record<Swipe, string> = { sant: 'Sant', falskt: 'Falskt', vet: 'Vet inte' };

/**
 * Ett kort med ett påstående. Svep höger för sant, vänster för falskt, ned för vet inte.
 * Pilarna under kortet gör samma sak, och piltangenterna likaså. Det som märkts `swBelow`
 * hamnar mellan kortet och pilarna.
 */
@Component({
  selector: 'app-swipe-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'sw', '(window:keydown)': 'key($event)' },
  template: `
    <div class="sw-stack">
      <div class="sw-under" aria-hidden="true"></div>
      <div
        #card
        class="sw-card"
        tabindex="0"
        role="group"
        [attr.aria-label]="label()"
        aria-roledescription="kort"
        [class.dragging]="dragging()"
        [class.flying]="!!flying()"
        [style.transform]="transform()"
        (pointerdown)="down($event)"
        (pointermove)="move($event)"
        (pointerup)="up()"
        (pointercancel)="reset()"
        (keydown)="key($event)"
      >
        @if (stamp(); as s) {
          <div class="sw-stamp" [attr.data-s]="s" aria-hidden="true">{{ stampText[s] }}</div>
        }
        <ng-content />
      </div>
    </div>
    <ng-content select="[swBelow]" />
    <div class="sw-hints">
      <button type="button" class="sw-h" data-s="falskt" (click)="fling('falskt')">
        <span class="sw-h-dot" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </span>
        Falskt
      </button>
      <button type="button" class="sw-h" data-s="vet" (click)="fling('vet')">
        <span class="sw-h-dot" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17v.01" />
          </svg>
        </span>
        Vet inte
      </button>
      <button type="button" class="sw-h" data-s="sant" (click)="fling('sant')">
        <span class="sw-h-dot" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
        </span>
        Sant
      </button>
    </div>
  `,
})
export class SwipeCard {
  /** Påståendet, för skärmläsare. */
  readonly label = input.required<string>();
  readonly answer = output<Swipe>();

  protected readonly stampText = STAMP;
  private readonly card = viewChild.required<ElementRef<HTMLElement>>('card');

  private readonly dx = signal(0);
  private readonly dy = signal(0);
  protected readonly dragging = signal(false);
  protected readonly flying = signal<Swipe | null>(null);
  private start: { x: number; y: number; id: number } | null = null;

  /** Riktningen kortet dras åt, när det dragits nog för att synas. */
  private readonly leaning = computed<Swipe | null>(() => {
    const x = this.dx();
    const y = this.dy();
    if (y > HINT && y > Math.abs(x)) return 'vet';
    if (x > HINT) return 'sant';
    if (x < -HINT) return 'falskt';
    return null;
  });

  protected readonly stamp = computed(() => this.flying() ?? this.leaning());

  protected readonly transform = computed(() => {
    const f = this.flying();
    if (f === 'sant') return 'translate(140%, -4%) rotate(24deg)';
    if (f === 'falskt') return 'translate(-140%, -4%) rotate(-24deg)';
    if (f === 'vet') return 'translate(0, 120%)';
    const x = this.dx();
    const y = Math.max(0, this.dy()) * 0.9;
    return `translate(${x}px, ${y}px) rotate(${x / 16}deg)`;
  });

  protected down(e: PointerEvent): void {
    if (this.flying() || (e.pointerType === 'mouse' && e.button !== 0)) return;
    this.start = { x: e.clientX, y: e.clientY, id: e.pointerId };
    this.card().nativeElement.setPointerCapture(e.pointerId);
    this.dragging.set(true);
  }

  protected move(e: PointerEvent): void {
    if (!this.start || e.pointerId !== this.start.id) return;
    this.dx.set(e.clientX - this.start.x);
    this.dy.set(e.clientY - this.start.y);
  }

  protected up(): void {
    if (!this.start) return;
    this.start = null;
    this.dragging.set(false);
    const x = this.dx();
    const y = this.dy();
    if (y > THRESHOLD && y > Math.abs(x)) this.fling('vet');
    else if (x > THRESHOLD) this.fling('sant');
    else if (x < -THRESHOLD) this.fling('falskt');
    else this.reset();
  }

  protected reset(): void {
    this.start = null;
    this.dragging.set(false);
    this.dx.set(0);
    this.dy.set(0);
  }

  /** Piltangenterna svarar, var fokus än står — utom i ett textfält. */
  protected key(e: KeyboardEvent): void {
    if ((e.target as HTMLElement | null)?.closest?.('input, textarea, select')) return;
    const dir: Swipe | null =
      e.key === 'ArrowRight'
        ? 'sant'
        : e.key === 'ArrowLeft'
          ? 'falskt'
          : e.key === 'ArrowDown'
            ? 'vet'
            : null;
    if (!dir) return;
    e.preventDefault();
    this.fling(dir);
  }

  /** Skickar iväg kortet och lämnar svaret när det flugit klart. */
  protected fling(dir: Swipe): void {
    if (this.flying()) return;
    this.dragging.set(false);
    this.flying.set(dir);
    setTimeout(() => this.answer.emit(dir), FLY_MS);
  }
}
