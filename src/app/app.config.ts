import {
  ApplicationConfig,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
  inject,
} from '@angular/core';
import {
  provideRouter,
  withComponentInputBinding,
  withInMemoryScrolling,
  withNavigationErrorHandler,
} from '@angular/router';
import { routes } from './app.routes';
import { AiService } from './core/ai.service';
import { AudioStore } from './core/audio-store';
import { DataService } from './core/data.service';
import { HintService } from './core/hint.service';
import { LeggiService } from './core/leggi.service';
import { SharedService } from './core/shared.service';
import { PlacementService } from './core/placement.service';
import { StatsService } from './core/stats.service';
import { StorageService } from './core/storage.service';
import { StoryStore } from './core/story-store';
import { CoverStore } from './core/cover-store';
import { GeminiService } from './core/gemini.service';
import { CoverSupply } from './core/cover-supply';
import { SupplyService } from './core/supply.service';
import { ToastService } from './core/toast.service';
import { VoiceService } from './core/voice.service';
import { withoutSharedKeys } from './core/share-keys';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideRouter(
      routes,
      withComponentInputBinding(),
      withInMemoryScrolling({ scrollPositionRestoration: 'top', anchorScrolling: 'enabled' }),
      // En del av appen som inte har hämtats går inte att öppna utan nät — säg det, i stället
      // för att trycket inte gör någonting.
      withNavigationErrorHandler(() =>
        inject(ToastService).show(
          navigator.onLine
            ? 'Sidan gick inte att öppna. Försök igen.'
            : 'Den här delen är inte sparad för offline än.',
        ),
      ),
    ),
    provideAppInitializer(async () => {
      // Nycklar i en gammal delad länk tas bort ur adressen innan något annat händer, så att
      // de inte blir kvar i adressfältet, historiken eller ett bokmärke. De används inte.
      if (location.hash !== withoutSharedKeys(location.hash)) {
        const { pathname, search } = location;
        history.replaceState(
          history.state,
          '',
          pathname + search + withoutSharedKeys(location.hash),
        );
      }
      const storage = inject(StorageService);
      const data = inject(DataService);
      const stats = inject(StatsService);
      const hints = inject(HintService);
      const leggi = inject(LeggiService);
      const ai = inject(AiService);
      const supply = inject(SupplyService);
      const audio = inject(AudioStore);
      const voice = inject(VoiceService);
      const shared = inject(SharedService);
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
        shared.load(),
        story.load(),
        covers.init(),
        gemini.load(),
        placement.load(),
      ]);
      // Det som lästes i en äldre utgåva av en bok hör inte till den som finns nu.
      leggi.forgetOldEditions();
      // Uppslag från tiden före repetitionen får en tid, räknat från texten där de stod.
      leggi.dateOpenWords();
      // Först nu vet påfyllningen vad som finns på lager.
      supply.start();
      // Hämtar det som andra har delat — utan att uppstarten väntar på svaret.
      shared.startAuto();
      // Omslag som saknas ritas när det delade har fått komma först.
      coverSupply.start();
    }),
  ],
};
