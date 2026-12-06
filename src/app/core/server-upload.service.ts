import { inject, Injectable, signal } from '@angular/core';
import { FILES_URL } from './backend';
import { AudioStore } from './audio-store';
import { CoverStore } from './cover-store';
import { VoiceError, VoiceService } from './voice.service';

/** Hur uppskickningen gick: nytt på servern, redan där, och det som inte kom fram. */
export interface UploadResult {
  sent: number;
  kept: number;
  failed: number;
}

/** Så många filer som skickas samtidigt. */
const PARALLEL = 4;

/**
 * Skickar ljudet och omslagen som bara finns i den här webbläsaren till appens server.
 *
 * Ett ljudklipp hamnar i serverns lager för inläst tal, under samma röst, modell och text:
 * nästa gång någon ber om det kommer det därifrån, utan att läsas in igen. Ett klipp som
 * redan finns där rörs inte. Ett omslag läggs under bokens id och ersätter ett äldre.
 *
 * Inget tas bort ur webbläsaren — det är nästa steg, när appen läser allt från servern.
 */
@Injectable({ providedIn: 'root' })
export class ServerUploadService {
  private readonly store = inject(AudioStore);
  private readonly covers = inject(CoverStore);
  private readonly voice = inject(VoiceService);

  /** Hur långt det har kommit, medan det pågår. */
  readonly progress = signal<{ done: number; total: number } | null>(null);
  /** Hur det gick senast. */
  readonly result = signal<UploadResult | null>(null);

  /** Sant när det finns något att skicka och en server att skicka det till. */
  readonly possible = () =>
    !!FILES_URL && this.store.count() + Object.keys(this.covers.covers()).length > 0;

  async upload(): Promise<UploadResult> {
    if (!FILES_URL) throw new VoiceError('Appens server är avstängd.');
    const jobs: (() => Promise<'sent' | 'kept'>)[] = [
      ...this.store.list().map(({ voice, text }) => async () => {
        const bytes = await this.store.clip(voice, text);
        if (!bytes) throw new Error('klippet gick inte att läsa');
        return this.voice.upload(voice, text, bytes);
      }),
      ...this.covers.all().map((cover) => async () => {
        const res = await fetch(`${FILES_URL}/covers/${encodeURIComponent(cover.book)}`, {
          method: 'PUT',
          headers: { 'Content-Type': cover.mime },
          body: cover.bytes.slice().buffer,
        });
        if (res.status === 429) throw new VoiceError('stopp', 'stop');
        if (!res.ok) throw new Error(`omslaget svarade ${res.status}`);
        return 'sent' as const;
      }),
    ];
    const result: UploadResult = { sent: 0, kept: 0, failed: 0 };
    const total = jobs.length;
    let done = 0;
    let stopped = false;
    this.progress.set({ done, total });
    const worker = async () => {
      while (!stopped) {
        const job = jobs.shift();
        if (!job) return;
        try {
          result[await job()]++;
        } catch (e) {
          result.failed++;
          // Säger servern stopp är det ingen idé att fortsätta nu.
          if (e instanceof VoiceError && e.kind === 'stop') stopped = true;
        }
        this.progress.set({ done: ++done, total });
      }
    };
    try {
      await Promise.all(Array.from({ length: PARALLEL }, worker));
    } finally {
      this.progress.set(null);
    }
    result.failed += jobs.length;
    this.result.set(result);
    return result;
  }
}
