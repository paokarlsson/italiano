import { computed, inject, Injectable, signal } from '@angular/core';
import { LeggiService } from './leggi.service';
import { BankWord, buildBank, Placement } from './placement';
import { StorageService } from './storage.service';

const PLACEMENT_KEY = 'it_companion_placement_v1';

/** Det som sparas: en svept hög, eller att läsaren hoppade över den. */
type Stored = { done: Placement } | { skipped: number };

/**
 * Placeringen som den sparas i telefonen: nivån, ord-kortens logg och personkortens svar.
 * Nivån skrivs också in i läsningen, så att nästa skrivna text hamnar rätt.
 */
@Injectable({ providedIn: 'root' })
export class PlacementService {
  private readonly storage = inject(StorageService);
  private readonly leggi = inject(LeggiService);

  private readonly _stored = signal<Stored | null>(null);

  /** Den sparade placeringen, eller null. */
  readonly placement = computed(() => {
    const s = this._stored();
    return s && 'done' in s ? s.done : null;
  });

  /**
   * Sant när högen ska visas: inget är svept eller överhoppat, och inget är läst. Den som
   * redan läser i appen får aldrig ett test i ansiktet.
   */
  readonly due = computed(() => !this._stored() && this.leggi.reads() === 0);

  async load(): Promise<void> {
    const raw = await this.storage.get(PLACEMENT_KEY);
    if (!raw) return;
    try {
      this._stored.set(JSON.parse(raw) as Stored);
    } catch {
      /* trasig data ignoreras */
    }
  }

  /** Ordbanken ur de inbyggda texterna. */
  bank(): BankWord[] {
    return buildBank(this.leggi.texts(), (id) => this.leggi.tokens(id));
  }

  save(p: Placement): void {
    this.store({ done: p });
    this.leggi.setLevel(p.level);
  }

  skip(): void {
    if (!this._stored()) this.store({ skipped: Date.now() });
  }

  /** Glömmer svaren. Nästa gång startsidan öppnas kommer högen igen, om inget är läst. */
  reset(): void {
    this._stored.set(null);
    void this.storage.set(PLACEMENT_KEY, '');
  }

  private store(s: Stored): void {
    this._stored.set(s);
    void this.storage.set(PLACEMENT_KEY, JSON.stringify(s));
  }
}
