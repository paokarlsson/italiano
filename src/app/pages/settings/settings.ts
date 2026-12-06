import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AudioService } from '../../core/audio.service';
import { AudioStore } from '../../core/audio-store';
import { HintService } from '../../core/hint.service';
import { LeggiService } from '../../core/leggi.service';
import { LEVELS } from '../../core/levels';
import { StatsService } from '../../core/stats.service';
import { DriveError, DriveService } from '../../core/drive.service';
import { LibraryService } from '../../core/library.service';
import { PlacementService } from '../../core/placement.service';
import { ToastService } from '../../core/toast.service';
import { StorageService } from '../../core/storage.service';
import { backupEntries, backupFileName } from '../../core/backup';
import { CoverStore } from '../../core/cover-store';
import {
  buildUsageExport,
  exportFileName,
  RestoreError,
  restoreEntries,
} from '../../core/usage-export';
import { zip } from '../../core/zip';
import { megabytes } from '../../core/utils';
import { Topbar } from '../../shared/topbar';

/** Inställningar: nivån, framstegen i Google Drive, det som ligger i webbläsaren och exporten. */
@Component({
  selector: 'app-settings',
  imports: [RouterLink, Topbar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './settings.html',
})
export class Settings {
  private readonly toast = inject(ToastService);
  private readonly storage = inject(StorageService);
  protected readonly audio = inject(AudioService);
  protected readonly store = inject(AudioStore);
  protected readonly drive = inject(DriveService);
  protected readonly library = inject(LibraryService);
  protected readonly placement = inject(PlacementService);
  protected readonly covers = inject(CoverStore);
  protected readonly exporting = signal(false);
  protected readonly exportError = signal('');
  /** Det som pågår mot Google Drive: att spara eller att hämta. */
  protected readonly syncing = signal<'save' | 'load' | null>(null);
  /** Ungefär så stor blir zip-filen — ljudet och omslagen väger, datan nästan inget. */
  protected readonly exportSize = computed(() => {
    const bytes = this.store.bytes() + this.covers.bytes();
    return bytes ? megabytes(bytes) : '';
  });
  private readonly router = inject(Router);
  protected readonly megabytes = megabytes;

  /** Raden som öppnas direkt, när en länk pekar hit med #google, #export … */
  protected readonly opened = inject(ActivatedRoute).snapshot.fragment;
  protected readonly levelCount = LEVELS.length;

  private readonly stats = inject(StatsService);
  private readonly leggi = inject(LeggiService);
  private readonly hints = inject(HintService);

  /** Raderar allt som sparats — framsteg, statistik och svaren — och börjar om med korten. */
  protected confirmReset(): void {
    if (confirm('Radera alla sparade framsteg och all statistik? Det går inte att ångra.')) {
      this.stats.reset();
      this.leggi.reset();
      this.hints.restore();
      this.placement.reset();
      void this.router.navigateByUrl('/ciao');
    }
  }

  /** Glömmer svaren och börjar om med korten. */
  protected redoPlacement(): void {
    this.placement.reset();
    void this.router.navigateByUrl('/ciao');
  }

  protected readonly busy = signal(false);
  protected readonly googleError = signal('');
  /** Sant när det finns något att publicera i biblioteket. */
  protected readonly canPublish = computed(
    () =>
      this.library.pendingClips() > 0 ||
      this.library.pendingTexts().length > 0 ||
      this.library.pendingCovers() > 0,
  );

  constructor() {
    // Ladda inloggningen i förväg, så att tryckningen kan öppna popupen direkt.
    if (this.drive.canConnect) void this.drive.prepare().catch(() => undefined);
  }

  /** Laddar ned användningsdata som JSON. */
  protected async exportUsage(): Promise<void> {
    const now = new Date();
    const data = await buildUsageExport((k) => this.storage.get(k), now);
    download(
      new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
      exportFileName(now),
    );
    this.toast.show('Filen är nedladdad');
  }

  /** Allt — datan, ljudet och omslagen — som en zip-fil på enheten. */
  protected exportAll(): Promise<void> {
    return this.runExport(async () => {
      const now = new Date();
      download(
        new Blob([(await this.buildBackup(now)).slice()], { type: ZIP }),
        backupFileName(now),
      );
      this.toast.show('Filen är nedladdad');
    });
  }

  /** Sparar framstegen i läsarens egen Drive. */
  protected saveProgress(): Promise<void> {
    return this.sync('save', async () => {
      const data = await buildUsageExport((k) => this.storage.get(k));
      await this.drive.saveProgress(JSON.stringify(data));
      this.toast.show('Sparat i Google Drive');
    });
  }

  /**
   * Hämtar framstegen ur läsarens Drive och ersätter dem i webbläsaren. Sidan laddas om
   * efteråt, så att allt läses in på nytt.
   */
  protected loadProgress(): Promise<void> {
    return this.sync('load', async () => {
      const saved = await this.drive.loadProgress();
      if (!saved) throw new RestoreError('Det finns inga sparade framsteg i din Google Drive.');
      const entries = restoreEntries(saved.text);
      const when = saved.modified.toLocaleString('sv-SE', {
        dateStyle: 'long',
        timeStyle: 'short',
      });
      if (!confirm(`Ersätta framstegen här med de som sparades ${when}? Det går inte att ångra.`)) {
        return;
      }
      for (const { key, value } of entries) {
        if (!(await this.storage.set(key, value))) {
          throw new RestoreError('Framstegen gick inte att skriva in i webbläsaren.');
        }
      }
      location.reload();
    });
  }

  private async sync(kind: 'save' | 'load', task: () => Promise<void>): Promise<void> {
    this.googleError.set('');
    this.syncing.set(kind);
    try {
      await task();
    } catch (e) {
      this.googleError.set(message(e));
    } finally {
      this.syncing.set(null);
    }
  }

  private async buildBackup(now: Date): Promise<Uint8Array> {
    const [data, clips] = await Promise.all([
      buildUsageExport((k) => this.storage.get(k), now),
      this.store.all(),
    ]);
    return zip(backupEntries(data, clips, this.covers.all()), now);
  }

  private async runExport(task: () => Promise<void>): Promise<void> {
    this.exportError.set('');
    this.exporting.set(true);
    try {
      await task();
    } catch (e) {
      this.exportError.set(message(e));
    } finally {
      this.exporting.set(false);
    }
  }

  protected connectGoogle(): Promise<void> {
    return this.run(this.googleError, async () => {
      await this.drive.connect();
      await this.library.check();
      this.toast.show('Inloggad med Google');
    });
  }

  protected async clearAudio(): Promise<void> {
    if (confirm('Ta bort allt ljud ur den här webbläsaren? Det hämtas eller läses in igen.')) {
      this.audio.stop();
      await this.store.clear();
    }
  }

  private async run(error: typeof this.googleError, task: () => Promise<void>): Promise<void> {
    error.set('');
    this.busy.set(true);
    try {
      await task();
    } catch (e) {
      error.set(message(e));
    } finally {
      this.busy.set(false);
    }
  }
}

const ZIP = 'application/zip';

/** Laddar ned en fil till enheten. */
function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function message(e: unknown): string {
  return e instanceof DriveError || e instanceof RestoreError
    ? e.message
    : 'Något gick fel. Försök igen.';
}
