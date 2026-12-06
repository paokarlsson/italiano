import {
  ApplicationConfig,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
  inject,
} from '@angular/core';
import { provideRouter, withComponentInputBinding, withInMemoryScrolling } from '@angular/router';
import { routes } from './app.routes';
import { AiService } from './core/ai.service';
import { AudioStore } from './core/audio-store';
import { DataService } from './core/data.service';
import { DriveService } from './core/drive.service';
import { HintService } from './core/hint.service';
import { LeggiService } from './core/leggi.service';
import { LibraryService } from './core/library.service';
import { PlacementService } from './core/placement.service';
import { StatsService } from './core/stats.service';
import { StorageService } from './core/storage.service';
import { StoryStore } from './core/story-store';
import { CoverStore } from './core/cover-store';
import { GeminiService } from './core/gemini.service';
import { CoverSupply } from './core/cover-supply';
import { SupplyService } from './core/supply.service';
import { VoiceService } from './core/voice.service';
import { readSharedKeys, withoutSharedKeys } from './core/share-keys';
import { ToastService } from './core/toast.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideRouter(
      routes,
      withComponentInputBinding(),
      withInMemoryScrolling({ scrollPositionRestoration: 'top', anchorScrolling: 'enabled' }),
    ),
    provideAppInitializer(async () => {
      // Nycklar i en delad länk läses och tas bort ur adressen innan något annat händer,
      // så att de inte blir kvar i adressfältet, historiken eller ett bokmärke.
      const shared = readSharedKeys(location.hash);
      if (location.hash !== withoutSharedKeys(location.hash)) {
        const { pathname, search } = location;
        history.replaceState(
          history.state,
          '',
          pathname + search + withoutSharedKeys(location.hash),
        );
      }
      const toast = inject(ToastService);
      const storage = inject(StorageService);
      const data = inject(DataService);
      const stats = inject(StatsService);
      const hints = inject(HintService);
      const leggi = inject(LeggiService);
      const ai = inject(AiService);
      const supply = inject(SupplyService);
      const audio = inject(AudioStore);
      const voice = inject(VoiceService);
      const drive = inject(DriveService);
      const library = inject(LibraryService);
      const story = inject(StoryStore);
      const placement = inject(PlacementService);
      const covers = inject(CoverStore);
      const gemini = inject(GeminiService);
      const coverSupply = inject(CoverSupply);
      await storage.init();
      await Promise.all([
        data.load(),
        stats.load(),
        hints.load(),
        leggi.load(),
        ai.load(),
        audio.init(),
        voice.load(),
        drive.load(),
        library.load(),
        story.load(),
        covers.init(),
        gemini.load(),
        placement.load(),
      ]);
      if (shared) {
        if (shared.claude) ai.applySharedKey(shared.claude);
        if (shared.voice) voice.applyShared(shared.voice);
        toast.show(
          shared.claude && shared.voice
            ? 'Nycklarna från länken är sparade'
            : `${shared.claude ? 'Claude' : 'ElevenLabs'}-nyckeln från länken är sparad`,
        );
      }
      // Först nu vet påfyllningen vad som finns på lager.
      supply.start();
      // Hämtar det som är nytt i biblioteket — utan att uppstarten väntar på svaret.
      library.startAuto();
      // Omslag som saknas ritas när biblioteket har fått komma först.
      coverSupply.start();
    }),
  ],
};
