# E2E mot den publicerade appen

Playwright-tester som kör mot **paokarlsson.github.io/italiano** — samma sida som läsarna får —
i mobilformat, och sparar en skärmdump och en mätning för varje steg. Allt här är fristående
från appen: egna beroenden, egen `tsconfig`, och ingenting i `src/` importeras. Ingen AI behövs
för att köra dem.

## Kom igång

```bash
cd e2e
npm ci
npx playwright install chromium
npm test
```

Första gången på Linux, WSL eller i en ny container behöver webbläsaren också några
systembibliotek. Det görs en gång, med sudo. På den här datorn (Ubuntu 26.04 i WSL) var det
bara `libnss3` och `libnspr4` som saknades:

```bash
sudo apt-get install libnss3 libnspr4
# eller allt Playwright vill ha:
sudo npx playwright install-deps chromium
```

Startar inte webbläsaren («error while loading shared libraries») visar
`ldd ~/.cache/ms-playwright/chromium_headless_shell-*/chrome-headless-shell-linux64/chrome-headless-shell | grep "not found"`
vad som fattas.

Ett test tar 5–25 sekunder; hela sviten, två enheter, ungefär elva minuter.

| Kommando             | Vad det gör                                       |
| -------------------- | ------------------------------------------------- |
| `npm test`           | Alla tester på båda enheterna                     |
| `npm run test:pixel` | Bara Pixel 7                                      |
| `npm run test:se`    | Bara iPhone SE-storleken                          |
| `npm run galleri`    | Bygger om galleriet ur skärmdumparna som finns    |
| `npm run rapport`    | Öppnar Playwrights rapport från senaste körningen |
| `npm run rensa`      | Tar bort alla skärmdumpar                         |
| `npm run typkoll`    | Typkontroll av testerna                           |

Ett enskilt test: `npx playwright test -g "en hel bok"`. Med webbläsaren synlig:
`npx playwright test --headed --project=pixel-7`.

Mot en annan adress, till exempel ett lokalt bygge:
`E2E_BASE_URL=http://localhost:4200/ npm test` (adressen ska sluta med `/`).

## Det som kommer ut

- **`screenshots/index.html`** — galleriet. Varje test, steg för steg, med en kolumn per enhet.
  Klicka på en bild för hela sidan. Under bilden: märken för det mätningen hittade (röda är
  troliga fel, gula värda en titt) och en utfällbar rad med detaljerna och
  tillgänglighetsträdet.
- **`screenshots/<enhet>/<test>/NN-steg.png`** — det tummen ser (skärmen), och
  `NN-steg-hel.png` för hela sidan.
- **`screenshots/<enhet>/<test>/NN-steg.json`** — mätningen bredvid varje bild.
- **`screenshots/sammanstallning.json`** — alla mätningar i en fil.
- **`playwright-report/`** — Playwrights egen rapport, med spår (trace) för tester som föll.

Ingenting av det checkas in.

### Mätningen

För varje skärmdump (`tests/metrics.ts`):

- **Tryckytor** under 44 × 44 px (Apples riktlinje) och under 24 × 24 px (WCAG 2.2, 2.5.8).
  Ord i löpande text räknas också, men märks — de är undantagna i WCAG.
- **Överspill** i sidled: om sidan går att dra åt sidan, och vilka element som sticker ut.
- **Kontrast** under 4,5:1 (3:1 för stor text), mot närmaste bakgrundsfärg. Ungefärlig: text
  på bilder och övertoningar hoppas över.
- **Text** under 14 px, **fasta lager** (flikraden, uppslagsbladet) och hur stor del av skärmen
  de tar, **rubrikerna**, bilder utan `alt`.
- Fel i **konsolen**, **HTTP-fel** och det **spärren** stoppade, sedan förra bilden.

## Spärren mot appens server

Appens server (Cloudflare-workern i `apps-backend`) skickar vidare till Claude, ElevenLabs och
Gemini, och tar emot det läsarna publicerar. Budgeten delas av alla läsare. Därför går **allt
som inte är sidan själv genom en spärr** (`tests/fixtures.ts`), i varje test:

- **Läsningar** från servern (`GET`) släpps igenom: delade texter, böcker, omslag, röstlistan.
- **Allt annat till servern stoppas** — `POST`, `PUT` och resten: texter från Claude, ljud,
  omslag, publicering, anmälningar.
- **Andra värdar** stoppas också (till exempel Googles inloggningsskript).

Det som stoppas skrivs in i testets rapport, och en skärmdump som tas efter ett stoppat anrop
märks **«spärrat anrop före bilden»**: den kan visa ett fel som testet orsakat, inte något en
läsare skulle se. Testet _en ny besökare gör inga skrivande anrop_ fäller sviten om appen
någon gång börjar beställa något av sig själv för en ny besökare.

Testerna trycker aldrig på något som beställer, publicerar, loggar in, exporterar eller
nollställer.

## Testerna

| Fil                               | Vad                                                                            |
| --------------------------------- | ------------------------------------------------------------------------------ |
| `01-forsta-motet.e2e.ts`          | Korten: nybörjare, kunnig läsare och nivån efter, svep med fingret, hoppa över |
| `02-lasa.e2e.ts`                  | Läsa, slå upp, bladet och sista raden, rätt och fel svar, svep, Ripasso        |
| `03-ova.e2e.ts`                   | Gymmet: en runda till resultatet, para ihop                                    |
| `04-bocker.e2e.ts`                | Bokhyllan, en hel bok till «Fine.», ett kapitel som slutar i en låt            |
| `05-jag-och-installningar.e2e.ts` | Jag, Inställningar, Bibliotek, Fler texter, integritetssidan                   |
| `06-adresser-och-server.e2e.ts`   | Kostnad för ny besökare, djuplänkar, okända adresser, utan server, offline     |

Varje test börjar som en **ny besökare** (tom webbläsare) och tar sig fram som en läsare gör —
genom korten, flikarna och knapparna — i stället för att skriva in sparad data. Den «kunniga»
läsaren svarar rätt på korten efter appens egen ordlista (`data/letture.json`), och frågorna
efter texterna besvaras rätt eller fel efter texternas egna facit.

Svepen görs med riktiga pekhändelser (Chrome DevTools-protokollet), inte med musen, så att
`touch-action` och `pointercancel` beter sig som på en telefon.

**Kända fel** märks med `test.fail()`: testet väntas falla, och Playwright säger till den dag
det går igenom. I listan syns de som ✘ men räknas som godkända. Just nu:

- _den kunnigas nivå står kvar efter första texten_ — placerad på steg 6, steg 2 efter en
  felfri Maria (`complete()` räknar nivån från textens nivå, inte läsarens);
- _sista raden går att nå med bladet öppet_ — bara iPhone SE-storleken: bladet är högre än
  luften under texten (`.stage.with-sheet { padding-bottom: 150px }`);
- _en flik som inte öppnats med nät går inte att öppna offline_ — service workern sparar
  bara det som redan hämtats.

Rättas felet: ta bort `test.fail()` i testet.

### Det som inte prövas

- **Safari.** Båda enheterna körs i Chromium; «iphone-se» är skärmstorleken och
  användaragenten, inte WebKit. `npx playwright install webkit` och ett tredje projekt i
  `playwright.config.ts` lägger till det.
- **Ljud, Claude, omslag och publicering** — spärren stoppar dem med flit.
- **Pixeljämförelser.** Korten dras slumpvis, hälsningen beror på tiden på dygnet och det
  delade ändras; testerna kontrollerar struktur, inte bilder.
