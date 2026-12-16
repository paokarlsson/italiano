# Italiano · Companion

En Angular-app för att komma in i italienskan genom att läsa den.

Tanken bakom är att en liten kärna bär det mesta av löpande text: limmet (småorden),
reglerna (`-tion → -zione`), motorn (ändelserna) och de vanligaste orden. Appen har två
delar som bygger på samma fyra pelare:

- **Ciao** — första mötet. Första gången appen öppnas kommer en hög kort som sveps: höger
  för sant, vänster för falskt, ned för vet inte. Italienska ord-kort («oggi = i dag»), tagna
  ur appens egna texter, hittar nivån med en trappa: tre rätt i rad ett steg upp, ett fel
  eller vet inte ett steg ned. Svenska kort om personen («Jag lagar gärna mat») kommer
  emellan och flyttar aldrig nivån. Knappar under kortet (✕ ? ✓) gör samma sak som svepen.
  Allt räknas i appen; svaren sparas i telefonen och nivån styr vilken nivå nya texter
  skrivs på. Efteråt säger «Piacere!» vilket steg av sju du börjar på, vilka ord du
  förstod direkt och varför, och leder till den första texten. Under Inställningar går korten att
  göra om.
- **Leggi** — vägen. Korta texter som nästan helt består av kärnan. Du läser, trycker på
  det du inte förstår och får ordet förklarat i ett blad som glider upp nertill, där
  tummen når både ordet och «Jag har läst texten». Första gången ett ord ur en av de fyra
  delarna slås upp står det under etiketten vad delen är — «motorn» säger inget av sig
  självt. En fråga om innehållet avslutar texten, och
  svaret, andelen och uppslagen visas sedan på en egen skärm. Svenskan under raderna är
  ett val — utom när svaret blev fel, då ligger den där direkt. Det enda appen mäter är hur
  stor del du läste på egen hand; på de två första stegen leder resultatet i stället med
  orden du slog upp — «3 nya ord på väg att sitta» — och andelen står under.
  Grundkursen heter **Trappan** i appen: sju steg med tre texter, «moment», på varje, och
  rubriken säger var man står («Steg 2 · moment 1 av 3»). Trappan börjar på steget korten
  gav: stegen under är överhoppade, men går att läsa. Man kliver upp ett steg när stegets
  moment är lästa. Texterna läses i ordning tills det blir för tungt: två texter i
  rad under 85 % på egen hand, och nästa moment ligger över din nivå, så **vilar Trappan**.
  Då föreslås en bok som börjar på din nivå, nya texter från Claude på den nivån och det i
  gymmet som passar uppslagen. Steget du står på ändras inte av det. Trappan tar vid av sig
  själv när en text går lätt och nivån har hunnit ikapp — eller med «Fortsätt i Trappan
  ändå». Trappan har en egen sida, som en bok har sin: vad Trappan är, en knapp till nästa
  moment, och de sju stegen med sina moment, var och en med titel och om den är läst.
- **Dina texter** — texterna Claude har skrivit och de du har klistrat in, på en egen sida
  som bokhyllan leder till. Överst det som är oläst på ditt steg; texterna på andra steg och
  de lästa ligger hopfällda under. Där anmäls en delad text och tas en text bort. Nya
  texter beställs under _Fler texter_.
- **Alba & Luca** — följetongen. En kärlekshistoria i Genua i 14 kapitel, ett per låt på
  albumet _Alba & Luca_ (Lontano), på nivå 3–5, där grammatiken följer handlingen: dåtid när
  personerna börjar minnas. Efter varje kapitel kommer låtens refräng med svenska under, med
  länk till Spotify och till Cantabile, karaokespelaren. Följetongen följer med appen, utan
  ljud, och är en fast text: alla läser samma sidor, så att den går att använda med flera
  elever. Med ElevenLabs läses den upp. Planen, kanon och låttexterna ligger i `docs/alba-luca/`.
- **Io sono qui** — Hjalmar, tjugo år och svensk, ett år ensam i Rom. En följetong i tolv
  kapitel, ett per låt på Lontanos _Pop per ogni momento 1_ i albumordning, från nivå 1 till 3:
  Hjalmars italienska växer med läsarens. Planen ligger i `docs/hjalmar/`.
- **Il treno delle nove** — Tommaso från en kuststad i Kalabrien, som jobbar i Milano långt hemifrån. Tretton
  kapitel, ett per låt på Lontanos _Pop per ogni momento 2_ i albumordning, från nivå 2 till 4: passato
  prossimo kommer när det förflutna inte går att göra om. Planen ligger i `docs/lontano-2/`.
- **Andata** — fem vänner i en liten blå bil från Genua mot Sicilien en sommar. Tjugo kapitel, ett per
  låt på Lontanos _Andata_ i albumordning, på nivå 3–5 som _Alba & Luca_: imperfetto kommer med Marcos
  minne. Varje kapitel berättas av en av de fem. Planen ligger i `docs/andata/`.
- **La valigia blu**, **Il cane di nessuno** och **Ciao, bella!** — tre korta berättelser
  på de två första nivåerna. I den första kommer Sofia till Bologna och tar fel blå
  resväska; i den andra får bagaren Nina på Sicilien en smutsig hund som kund, som ingen
  vill kännas vid; i den tredje försöker Marco — guldkedja, uppknäppt skjorta,
  solglasögon mitt i natten — ragga på en svensk ingenjör i en bar i Rimini, med varenda
  kliché han kan, tills mamma ringer. Sju sidor var, så att den som börjar har något att
  följa redan från början. De föreslås när grundkursens texter på deras nivå är lästa, men
  varvas inte med den — böckerna väljs. De läses alltid som de står och skrivs inte om.
- **Märkena** — varje bok i bokhyllan, och grundkursen, har ett märke med nivåspannet
  («Steg 1–3»), färgat efter hur det passar dig innan det är läst: grönt lagom, guld lite
  över, rött för svårt än. En bok med låtar har en ♪. Bokens sida säger samma sak i ord,
  med antalet låtar.
- **Fine** — när en bok är läst till slut säger appen det: efter sista sidan kommer
  bokens baksida, med vad den handlade om, hur många sidor och ord det blev, hur stor del
  som lästes på egen hand och hur länge läsningen pågick. Där ger du boken ett omdöme —
  stjärnor och en rad — som följer med om du beställer en uppföljare, och därifrån går
  det att dela att boken är läst, skriva en uppföljare, publicera en egen bok eller gå
  vidare till nästa. Varje bok i bokhyllan leder hit: en oläst bok säger «Inte påbörjad»
  och varför den inte är nästa, en påbörjad visar hur långt den är läst, och under alla
  ligger kapitlen med en knapp per sida.
- **Ripasso** — det som är på väg att sitta. En kort repetition som appen själv plockar ihop ur det du
  slagit upp och det som går trögt i gymmet. På de två första stegen frågar den på ordet i
  meningen där det stod; gymmets frågor på mönster och former kommer från steg 3.
  Orden repeteras med mellanrum: ett uppslaget ord är dags direkt, och varje rätt svar
  skjuter nästa fråga längre fram — en dag, tre, en vecka, drygt två veckor — tills ordet
  sitter. Ett fel svar tar tillbaka ordet om en stund. Det som håller på att glömmas frågas
  först. Ett ord som har väntat för länge räknas som troligen glömt och står inte i listan;
  det kommer tillbaka när du slår upp det igen, och Claude väver in det först i nästa text.
- **Öva** — gymmet (Palestra). 66 mazzi och drygt tusen frågor för den som vill nöta en
  enskild punkt, i de fyra områdena. Motorn drar nya, blandade frågor varje runda och
  skjuter in en repetition på det du just missade.
- **Kursen går att klara.** Appen är en ändlig kurs: på Jag står hur många procent av kursen
  som är klar, och under den de sju stegen. Varje steg har tre delar som väger lika: _läsa_
  (Trappans texter, där frågan efter texten ska ha blivit rätt någon gång, och sidorna i
  böckerna som följer med appen), _öva_ (gymmets mazzi på steget, där en fråga är klar när den
  har besvarats rätt utan ledtråd och inte gått fel efter det; öppnas ett mazzo från Jag tar
  rundan alla frågor som inte sitter än, och tillbaka leder till Jag) och _ord_ (orden i stegets texter
  som sitter). Egna texter och böcker från Claude är extra och räknas inte. Vilket steg varje
  mazzo hör till står i `core/kurs.ts`.
- **Jag** — det appen vet om dig: kursen i procent, steget, hur mycket du har läst och hur stor del på egen
  hand (på de två första stegen leder antalet lästa ord, sedan andelen), och det som
  är på väg att sitta — orden som är dags att repetera, utan någon siffra, och gymmets svaga
  punkter, var och en med en väg till rätt övning. Är inget ord dags säger kortet när nästa
  är det. Här står också var framstegen sparas och vad som lämnar webbläsaren. Härifrån nås
  Inställningar och Bibliotek.
- **Fler texter** — Claude skriver nya texter på din nivå, som delar i en berättelse och
  täta på det du slår upp mest, och gör vilken italiensk text som helst läsbar. Varje sådan
  text kommer med egna frågor till repetitionen. Anropen går via appens server, så ingen
  nyckel behövs — se «Appens server».
- **Egna böcker** — samma väg. Under _Fler texter_ beskriver du boken du vill läsa,
  med egna ord, och väljer nivå (1–7) och antal sidor. Claude planerar först boken —
  titel, personer, kapitel och en scen per sida — och skriver sedan sidorna en i taget på
  den nivån, med samma kontroll som de inbyggda böckerna: meningslängd, tempus och ett
  uppslag för varje ord. En sida som inte håller skrivs en gång till. Boken sparas sida
  för sida och läses som de andra följetongerna; den står i bokhyllan på startsidan. Stannar den på vägen skrivs resten med _Skriv klart_.
  En ny bok kan vara en uppföljare till en tidigare — en egen, en hämtad eller en av
  böckerna i appen: Claude får personerna, scenerna och sista sidan ur den och fortsätter
  där den slutade, på originalbokens nivå om du inte väljer en annan. Bakgrunden sparas med uppföljaren, så att den håller även om den
  tidigare boken tas bort.
  Omslaget ritas via appens server när boken är klar. En bok som är skriven klart
  publiceras åt alla när du väljer det, med en knapp per bok under _Dina böcker_ och vid
  bokens slut, med sitt omslag. När den är granskad får andra den bland sina böcker, märkt
  «delad av någon».
- **Ljud** — varje mening och varje ord kan ha ett inläst klipp, med en kvinnlig och en
  manlig röst efter vem som talar. Ett klipp läses in via appens server första gången någon
  behöver det och sparas där, åt alla.
- **Dela** — vem som helst kan publicera en egen text från Claude eller en färdig bok, utan
  att logga in. Det granskas innan andra får det, och det som andra har publicerat hämtas av
  sig självt. Det som delats kan anmälas.
- **Om appen och integritet** — `public/integritet.html` är en statisk sida om vad som sparas
  och vart det går, länkad från startsidan, Jag och Inställningar. Startsidan har bara
  länken, längst ner — Google vill se den från appens startsida. Rutan «Vad lämnar
  webbläsaren?» står under Jag. Vem som driver appen och
  kontaktadressen står i `core/about.ts` och i sidan.

- **Omslag** — valfritt. Via appens server ritar Googles «Nano Banana» en framsida till
  varje bok som saknar en, av sig själv. Prompten är en mall som är densamma för alla böcker,
  följd av bokens titel och en bildprompt som Claude skriver efter berättelsen. Ett omslag
  som ritats delas med alla via servern.

Appen har tre flikar längst ner: **Läs**, **Öva** och **Jag**. Flikraden syns på de tre
översiktssidorna och är borta under läsning, en runda och korten. Tillbaka-knappen går
ett steg bakåt i appen, utom till korten eller en runda som är slut.

Det som kräver Claude syns bara när det går att nå: med servern avstängd finns ingen länk
till Fler texter på startsidan (sidan själv säger att servern är avstängd, för den som hamnar
där). Med appens server syns den för alla.
Inställningar och Bibliotek nås alltid från Jag. Inställningarna har inga rader för Claude,
ElevenLabs eller Gemini — påfyllning, röster och omslag sköter sig själva. Raderna under Data
(Google Drive, ljudet i webbläsaren, Exportera) fälls ut när man trycker; en länk till
`/installningar#google` (eller `#ljudfiler`, `#export`) öppnar rätt rad.

- **Påfyllning** — med appens server ligger det alltid två olästa texter färdiga. Ingenting
  behöver beställas. Gymmets mazzi fylls inte på av sig själva, så att kursen har ett slut.
- **Perché?** — valfritt, via samma server. En knapp, «Varför?», i uppslaget och under facit
  i gymmet och repetitionen: Claude förklarar varför formen ser ut som den gör, eller varför
  svaret var fel, när appens egen rad inte räcker. I uppslaget finns knappen bara när det
  finns något att fråga varför om — en regel, en ändelse eller en rad i uppslaget — inte för
  ett rent glosord. Svaret är märkt «Förklarat av Claude, en AI».

Allt sparas lokalt. Under Inställningar → Exportera går allt att ta med sig som en zip-fil:
`data.json` med statistiken, läsningen, texterna, böckerna och korten, `ljud/` med varje
inläst klipp som mp3 och en förteckning över vad det läser upp, och `omslag/` med bokens
bilder. Gymmets statistik kan också exporteras som en färdig prompt till valfri AI.

**Framstegen i Google Drive.** Under Inställningar → Google Drive loggar läsaren in med Google
och kan spara framstegen (samma data som `data.json`, utan ljud och omslag) som
`italiano-framsteg.json` i en privat mapp som appen skapar («Italiano Companion – export»).
Filen skrivs över varje gång. «Hämta från Google Drive» letar upp den — med scopet
`drive.file` ser appen bara filer den själv har skapat, på vilken enhet som helst — och skriver
in den i webbläsaren igen (`restoreEntries()` i `core/usage-export.ts`), varefter sidan laddas
om.

Appen började som en enfilad HTML-prototyp (`docs/original-prototype.html`) och är nu en
Angular 22-app med standalone-komponenter, signaler och zoneless change detection.

## Kom igång

Kräver Node ^22.22.3, ^24.15.0 eller >=26 — Angular 22:s golv, alltså en aktuell
patch av nuvarande LTS.

```bash
npm install
npm start          # dev-server på http://localhost:4200
npm run build      # produktionsbygge till dist/italiano
npm test           # enhetstester (vitest)
npm run format     # prettier över hela repot
```

Lockfilen är låst med npm 12 och installeras lika bra med npm 10 och 11. Ska du
_generera om_ den: npm 10.9.7 kraschar med `Cannot read properties of null
(reading 'edgesOut')` när den löser vitests peer-graf — använd npm 11 eller
senare (`npx npm@12 install`).

## CI

`.github/workflows/ci.yml` kör vid varje push och manuellt via _Run workflow_:
formatkontroll (`prettier --check`), enhetstester och produktionsbygge, på Node
22.22.3 och 24 — engines-golvet och nuvarande LTS. Bygget från Node 24 sparas som
artefakten `dist`. Pull requests byggs bara när de kommer från ett annat repo, så
samma commit inte körs två gånger.

## Som app på hemskärmen

Appen går att installera från webbläsaren (_Lägg till på hemskärmen_).
Installerad öppnar den utan webbläsarens adressrad. Under _Jag_ finns också knappen
_Helskärm_ (Fullscreen API, `core/fullscreen.service.ts`) som döljer adressraden och
systemets knappar även i webbläsaren. Valet sparas, och efter en omladdning går första
trycket in i helskärm igen, eftersom webbläsaren bara tillåter helskärm efter ett tryck.
Safari på iPhone saknar API:et, och där syns inte knappen.

`public/manifest.webmanifest` ger namn och ikoner, och `public/sw.js` är en
handskriven service worker som `main.ts` registrerar i produktionsbygget: nätverk först
och cache som reserv, så att appen alltid är färsk med nät och ändå startar utan.
`app-data.json`, `letture.json` och typsnitten förcachas. Typsnitten (Fraunces, Inter och
Space Mono) ligger i `public/fonts/` med sin licens, så att ingen läsares IP-adress går till
Google Fonts. Anropen till Claude, ElevenLabs, Gemini och Google Drive går till andra origins
och rörs aldrig. Allt i manifestet och workern är relativt,
och därför fungerar samma bygge under `/italiano/` på Pages. Höj cachenamnet i `sw.js`
om förcachelistan ändras.

## Så hänger det ihop

| Vy          | Route                  | Vad som händer                                                   |
| ----------- | ---------------------- | ---------------------------------------------------------------- |
| Läs         | `/`                    | Nästa text, Ripasso, läsordningen framåt, bokhyllan              |
| Öva         | `/ova`                 | Mazzot att satsa på, gymmet per område                           |
| Jag         | `/jag`                 | Steg, andel på egen hand, det som är på väg att sitta, AI-export |
| Trappan     | `/trappan`             | Vad Trappan är, nästa moment, de sju stegen med sina moment      |
| Dina texter | `/dina-texter`         | Claudes och de inklistrade texterna: olästa, andra steg, lästa   |
| Ciao        | `/ciao`                | Korten första gången, och «Piacere!» efteråt                     |
| Leggi       | `/leggi/:textId`       | En text, uppslag per ord, en fråga om innehållet                 |
| Canzone     | `/canzone/:songId`     | Låten efter ett kapitel i följetongen: refrängen it/sv           |
| Fine        | `/fine/:storyId`       | Bokens sida: hur det gick, kapitlen, omdöme, dela, uppföljare    |
| Ripasso     | `/ripasso`             | Högst sex frågor, valda efter uppslag och svaga punkter          |
| Fler texter | `/testi`               | Ny text, ny bok eller uppföljare, egen text, dina böcker         |
| Bibliotek   | `/bibliotek`           | Det delade, läs in ljud, rita omslag                             |
| Inställn.   | `/installningar`       | Nivån, Google Drive, export, nollställ allt                      |
| Intro       | `/deck/:deckId`        | Exempelfråga ur mazzot och val av rundans längd (6/8/12)         |
| Runda       | `/deck/:deckId/quiz`   | Flerval, sant/falskt och para ihop, med direkt facit             |
| Resultat    | `/deck/:deckId/result` | Poäng, stjärnor och vägen vidare                                 |

Runda och resultat kräver en påbörjad runda — annars leder `activeRoundGuard`
tillbaka till introt. Gamla adresser leds rätt: `/stats` till `/jag`, `/suono` till
`/bibliotek`. Okända id:n fångas av `deckExistsGuard` och `textExistsGuard`.

### Kod

```
src/app/
  core/          storage, data, stats, quiz (gymmets motor), leggi, tokenize, levels,
                 profile, recommend, ripasso, ai + ai-text + ai-explain + ai-deck, supply,
                 cover + gemini + cover-store + cover-supply,
                 audio + audio-store + clip, speech, voice, drive, shared + shared-check,
                 cloud.config,
                 hint, toast, ai-report, tag-labels, guards
  models/        typerna bakom app-data.json och letture.json
  pages/         home (Läs), ova, jag, ciao, leggi, canzone, fine, trappan, dina-texter,
                 ripasso, testi, suono (Bibliotek), settings, intro, quiz (+ mc/tf/match),
                 result
  shared/        topbar, perche
public/data/     app-data.json — gymmets frågor · letture.json — texterna och ordlistan
public/icons/    ikonen (en uppslagen bok med bokmärke) som SVG och PNG, plus favicon.ico
public/          manifest.webmanifest och sw.js — det som gör appen installerbar
```

- **`LeggiService`** håller texterna, ordlistan och vad som hänt med varje ord. Ett
  uppslag är inget fel: ordet är «öppet» tills det står i en text och läses utan hjälp,
  eller sitter i en repetition. Nästa text är den första olästa inbyggda, sedan den äldsta
  olästa i lagret; när allt är läst den inbyggda med flest öppna ord.
- **Läsordningen** är grundkursen, och vid sidan av den böckerna, som väljs. En bok
  föreslås (`suggestedBook`) när grundkursens texter upp till bokens första nivå är lästa;
  en följetong med `"course": true` föreslås före de andra. En påbörjad bok står på tur så
  länge det senast lästa var en sida i den. Följetongerna ligger i `public/data/storie/` och
  räknas upp i `StoryStore`. De är fasta texter och skrivs aldrig om åt läsaren.
- **Vilan.** `complete()` räknar tunga texter i rad (`hard`: första läsningen under 85 %).
  Vid två (`PAUSE_AFTER`), när nästa kurstext ligger över nivån, sätts `paused`, och
  `coursePaused` hoppar över grundkursen: nästa text kommer ur lagret, annars den påbörjade
  boken, annars visar startsidan `<app-course-pause>` med en bok som börjar på nivån
  (`suggestedBook` släpper då kravet på lästa kurstexter), en ny text och en övning. Vilan
  släpper när nivån når kurstextens, eller med `resumeCourse()`.
- **Startsidan** (fliken Läs) visar ett nästa steg, inte allt. Överst läskortet med det
  som står på tur, med «Förra gången» — sammanfattningen av förra sidan eller delen,
  bakom ett tryck. Under det Ripasso när något väntar, och «Sedan»: de tre platserna
  efter i läsordningen, så att varvningen med följetongerna syns. Sist bokhyllan:
  grundkursen, berättelsen Claude skriver (`LeggiService.story`), och följetongerna och de
  egna böckerna, var och en med omslag — eller en enfärgad framsida med titeln — och hur
  långt den är läst. Var och en leder till sin egen sida: Trappan till `/trappan`, Dina
  texter till `/dina-texter`, böckerna till bokens sida. Nivån och andelen på egen hand står i ett märke uppe till höger, som leder
  till Jag.
- **`tokenize()`** delar en mening i uppslagbara bitar. Längsta träffen i ordlistan
  vinner, så «ho mangiato» och «c'è» förklaras som en enhet.
- **`buildRipasso()`** väljer repetitionens frågor. Ord repeteras som ord, regler på nya
  ord: ett uppslag i limmet eller orden blir en fråga på just det ordet — ur gymmet om det
  finns en, annars den som följde med texten, annars byggd ur meningen där det stod. Ett
  uppslag i reglerna eller motorn blir en fråga på samma mönster i ett annat ord — den som
  följde med texten om det finns en, annars en ur mazzot för mönstret. Blir rundan kort
  fylls den på med gymmets svagaste taggar. På steg 1–2 (`WORDS_FIRST`) hämtas ingenting
  ur gymmet för ett uppslag: gymmets frågor ber om former och meningar från senare steg.
  Där blir varje uppslag en fråga på ordet självt — textens egen för limmet och orden,
  annars ordet i meningen där det stod.
- **`repeat.ts`** är repetitionen med mellanrum. Varje öppet ord har en ruta (`box`) och en
  tid då det är dags (`due`). Ett uppslag lägger ordet i ruta 0, dags direkt; rätt svar
  flyttar det en ruta upp med vilan 1, 3, 7 och 16 dagar (`WAIT`), och efter ruta 4 sitter
  det. Fel svar: ruta 0, dags om tio minuter. Ett ord som har väntat längre än rutans fönster
  (`WINDOW`: 4, 4, 9, 21 och 48 dagar) efter att det blev dags räknas som troligen glömt
  (`faded`) — det frågas inte, och vävs in först när Claude skriver nästa text.
  `LeggiService.repetition` delar de öppna orden i dags, väntar och glömda; `dueWords` är
  det Ripasso tar, det som håller på att glömmas först. Listan räknas om vid varje sidbyte
  (`tick()`). Öppna ord från tiden före repetitionen fick vid uppstarten en tid efter den
  senast lästa texten där de står (`dateOpenWords()`).
- **`focusOf()`** i `profile.ts` pekar ut pelaren där uppslagen hopar sig. Det som jämförs
  är andelen uppslag, inte antalet — limmet står i varje mening och skulle annars alltid
  vinna. Är underlaget tunt eller uppslagen jämnt spridda pekas ingenting ut.
- **`levels.ts`** är stegen en text kan ligga på, 1–7. Första läsningen av en text flyttar
  nivån. I Trappan följer den platsen: man kliver upp när stegets moment är lästa, inte för
  att en text gick lätt. Nivån flyttas på snittet av de senaste första läsningarna, högst
  fyra och minst två sedan snittet senast flyttade den (`trendShift()`, `recent` i
  framstegen), inte på en enda text. En bok eller en skriven text ger ett steg upp när
  snittet är 97 % eller mer på egen hand. Under 85 % går nivån ett steg ned, var texten än
  står — det styr vilken nivå nya texter skrivs på. En text som för sig var för tung följer
  inte med upp till sitt steg, och vilan räknar fortfarande tunga texter en och en. Steget som visas (`LeggiService.standing`) är nivån, men
  aldrig under platsen i Trappan. Startsteget (`LeggiService.start`) är det korten gav:
  Trappans nästa moment söks därifrån och uppåt, och momenten under räknas som överhoppade.
  Den som läste innan startsteget sparades börjar på steget hen har hunnit till.
- **`recommend()`** väljer mazzot att satsa på. Två saker talar för ett mazzo: uppslag i
  texterna på former som hör dit, och en tagg som ligger under 60 % i gymmet. Ett mazzo som
  redan sitter sjunker undan. Finns inget som talar för något föreslås det första som inte
  är klarat. Ingen AI är inblandad — rådet finns också utan nyckel.
- **`SupplyService`** är påfyllningen — se _Påfyllning_ nedan.
- **`AiService`** är kopplingen till Claude; `ai-text.ts` är allt runt en text — prompten,
  svarsformatet och kontrollen av det som kommer tillbaka — och `ai-explain.ts` det som
  sägs när läsaren frågar varför, och `ai-book.ts` planen och sidorna i en egen bok. Se
  _Fler texter_ och _Perché?_ nedan. De egna böckerna sparas av `StoryStore` och läggs
  efter böckerna som följer med appen.
- **`QuizService`** är övningsmotorn: bygger rundans kö ur mazzots pool, räknar poäng
  och skjuter in högst två repetitioner per tagg och runda. En repetition är alltid en
  _ny_ fråga på samma punkt — aldrig samma fråga igen.
- **`StatsService`** för statistik per `statKey` (`<deckId>::<tag>`): försök, rätt, de
  senaste fem svaren och när taggen senast övades. Ett mazzo räknas som klarat vid
  minst 60 % rätt.
- **`tagLabel()`** översätter den interna taggnyckeln till det övningspunkten heter —
  `sap-con` blir «sapere eller conoscere». Jag och AI-exporten visar namnet,
  aldrig nyckeln.
- **`StorageService`** väljer lagring i tur och ordning: `window.storage` om appen körs
  i en värd som erbjuder det, annars `localStorage`, annars minnet. Jag berättar när
  det bara är minnet.

### Innehållet

`public/data/app-data.json` är en lista av pelare → mazzi → frågor. Tre frågetyper:

```jsonc
{ "type": "mc",    "q": "Vad betyder <b>ma</b>?", "options": ["och", "men"], "answer": "men", "explain": "«ma» = men." }
{ "type": "tf",    "q": "«non» placeras <b>efter</b> verbet.", "answer": false, "explain": "…" }
{ "type": "match", "instr": "Para ihop italienska med svenska.", "pairs": [["sì", "ja"], ["no", "nej"]] }
```

Varje fråga har dessutom `tag`, `_k` (unik i mazzot) och `statKey`. Lägger du till
frågor räcker det att fylla på JSON-filen — inget i koden behöver ändras. En helt ny
`tag` visas som den är i statistiken tills den får en rad i `core/tag-labels.ts`.

Varje mazzo har också ett `hint` — minnesregeln, `"-tion → -zione"` — som står under
titeln på mazzots bricka under Öva. Är det tomt visas antalet frågor i stället. Koden
(`D1.2`) är intern och visas aldrig; i rubrikerna står området, «Il collante · limmet».

### Texterna

`public/data/letture.json` har tre delar: `texts`, `lexicon` och `names`.

```jsonc
// texts — meningar med översättning, en rad om vad som är nytt och en fråga om innehållet
{ "id": "al-bar", "title": "Al bar", "sv": "På kaféet", "nota": "Ändelsen visar vem …",
  "sentences": [{ "it": "Marco è al bar con un amico.", "sv": "Marco är på kaféet med en vän." }],
  "question": { "sv": "Vad pratar de om?", "options": ["Musik", "Kaffe", "Arbete"], "answer": 0 } }

// lexicon — nyckeln är formen i gemener; p är pelaren, deck mazzot där punkten går att nöta
"parlano":     { "p": "D3", "sv": "de pratar", "note": "parl·ano — -ano = de (parlare)", "deck": "D3.7" }
"ho mangiato": { "p": "D3", "sv": "jag åt", "note": "avere + mangi·ato (mangiare)", "deck": "D3.11" }
```

En ny text behöver bara en post i `texts` och ordlisteposter för de former som saknas.
`letture.spec.ts` läser filen och fäller bygget om ett ord saknar uppslag, om en post
aldrig används eller om `deck` pekar på ett mazzo som inte finns. Egennamn står i `names`.

### Appens server

Anropen till Claude, ElevenLabs och Gemini går via en liten Cloudflare-worker som håller
nycklarna (`core/backend.ts`). Det är samma worker som The Driver använder, och den ligger i
repot `apps-backend`. Appen bygger sina anrop som förut — prompterna och scheman
ligger kvar här — och workern lägger på nyckeln och skickar vidare.

- **Vem som får använda den:** sidor på appens adress. Det stoppar andra webbplatser, men
  inte den som hittar hit eller skriver ett eget skript.
- **Vad som begränsar kostnaden:** workern släpper bara igenom de tre modellerna, högst
  32 000 tokens per svar, och har en dagsbudget i dollar som delas av alla, med en del per
  besökare (`src/apps.js` i `apps-backend`). När någon av dem är slut säger appen vilken
  (`budgetMessage()` i `core/backend.ts`), och öppnar igen vid midnatt UTC.
- **Vad som går via servern:** allt — Claude, uppläsningen (varje klipp läses in en gång och
  sparas hos workern), att läsa in allt som saknas under Bibliotek, omslagen, och det läsarna
  delar med varandra. Omslagen kräver att workern har en Gemini-nyckel (`GEMINI_API_KEY`).

**Appen har inga egna nycklar** och inget fält att lägga in någon i, och visar inga kostnader;
budgeten hålls av servern. En egen nyckel som ligger kvar i webbläsaren sedan förr skrivs bort
när appen startar, och en nyckel i en gammal delad länk (`#nycklar=…`) tas bort ur adressen
utan att användas (`core/share-keys.ts`). Tom `BACKEND_URL` stänger av servern; då går det
inte att skriva texter, läsa in ljud eller rita omslag.

### Fler texter

Anropen görs med `@anthropic-ai/sdk`, som laddas först när det behövs.

**Exportera användningsdata.** Under Inställningar laddas allt i lagringen som säger hur appen
används ned som en JSON-fil (`core/usage-export.ts`): statistik, uppslag, texter, böcker och
förbrukningen hos Claude, ElevenLabs och Gemini. Fält som heter `apiKey` tas bort, var i datan de
än står. Ljudklipp och omslag följer inte med.

- **Ny text.** Claude får pelarna, nivåstegen, listan över mazzi och en inbyggd text som
  mall, och ombeds skriva på läsarens nivå med uppslagna ord invävda — först de som troligen
  är glömda (`weaveWords`). Sticker
  en pelare ut i uppslagen (`focusOf()`) görs texten tät på just den, och mazzin där
  uppslagen hopar sig nämns.
- **Flera åt gången.** En beställning kan vara 1, 3 eller 5 texter (förvalt 3). De skrivs
  en i taget som delar i samma berättelse, och den första öppnas när alla är klara; resten
  ligger på lager. Påfyllningen väntar under tiden. Går en text fel ligger de som hann
  skrivas kvar. Systemprompten är densamma för alla texter i en serie och cachas, så från
  den andra texten läses den till en tiondel av priset; kostnaden räknar med det.
- **Berättelsen.** Varje text från Claude är en del i en berättelse. Med svaret kommer en
  `recap` — två, tre meningar om vad som hänt hittills — och nästa beställning skickar med
  den och förra delen i sin helhet, så att personerna och orden återkommer. Rutan «Fortsätt
  berättelsen» är förvald; avbockad börjar en ny.
- **Frågorna.** I samma svar skriver Claude upp till åtta flervalsfrågor (`ripasso`) på de
  former en läsare troligast slår upp: på ordet självt i en ny mening för limmet och orden,
  på ett annat ord med samma ändelse eller regel för motorn och reglerna. De sparas med
  texten och tas fram av `buildRipasso()` när formen är dags att repetera. En fråga som inte håller
  formen, eller hör till ett ord som inte står i texten, faller bort utan vidare.
- **Egen text.** En inklistrad italiensk text (högst 2 000 tecken) delas i meningar,
  översätts och får en ordlista. Italienskan ska komma tillbaka ordagrant; gör den inte det
  säger appen till.
- **Kontrollen.** Svaret är låst till ett JSON-schema. Därefter gör `assembleText()` samma
  sak som `letture.spec.ts` gör för de inbyggda texterna: varje ord ska ha ett uppslag
  eller vara ett egennamn. Saknas något begärs en komplettering, en gång. Det som ändå
  saknas blir ord utan uppslag, och antalet visas. En egen text läses bara med sin egen
  ordlista, så varje ord är förklarat i sitt sammanhang.
- **Modell.** Sonnet 5.5 skriver allt (`DEFAULT_MODEL` i `core/ai.service.ts`); den går
  inte att välja i appen. Opus kostar dubbelt så mycket och tar därför slut på dagsbudgeten
  dubbelt så fort. För Opus och Sonnet är Anthropics reservmodell på serversidan påslagen
  (`fallbacks: "default"`), så en avböjd begäran prövas på en annan modell i stället för att
  bara stanna.
- **Kostnad.** Efter varje text visas en ungefärlig kostnad, räknad på listpriserna i
  `AI_MODELS`. Ändras priserna behöver tabellen uppdateras för hand. Förklaringarna under
  _Perché?_ är små och visar ingen kostnad.

Egna texter sparas lokalt och ligger kvar vid «Nollställ allt» — de är innehåll, inte
framsteg.

### Påfyllning

Med appens server och rutan «Fyll på av sig själv» ikryssad (förvalt) gör
`SupplyService` en sak i bakgrunden medan appen är öppen:

- **Två texter på lager.** När grundkursen är läst eller vilar, och färre än två texter från
  Claude är olästa, beställs en till, som nästa del i berättelsen. Läskortet och «Nästa
  text» går vidare till lagret när de inbyggda är lästa eller kursen vilar. Är lagret tomt står det att nästa text skrivs, och knappen blir
  levande när den är klar. En text i lagret är skriven på nivån som gällde när den
  beställdes, så en nivåändring slår igenom först ett par texter senare.
- **Inga mazzin byggs ut.** Kursen är ändlig: ett mazzo blir klart när dess egna frågor sitter,
  så påfyllningen skriver inte till frågor av sig själv. Frågor som redan har skrivits till
  (märkta «ny · Claude») finns kvar i rundorna men räknas inte i kursens procent.

Det här drar från serverns dagsbudget utan att någon trycker på något, så det finns spärrar: ett
fel stoppar påfyllningen tills en text till har lästs eller läsaren ber den försöka igen,
och ett besök får högst fyra beställningar i bakgrunden (`MAX_JOBS`). Texterna som skrivs är inte granskade av någon människa.

### Ljud

Ett klipp slås upp på sorts röst och på den exakta italienskan det läser upp — inte på
texten det kom ifrån. Samma replik eller ord ger därför alltid samma klipp, och inget läses
in två gånger. Det som läses in är varje del av varje mening i varje text och varje form i
ordlistorna (`AudioService.wanted`); en form som slutar på apostrof, som «l'», hoppas över.

- **Vem som talar.** En kvinnlig («f») och en manlig («m») röst. `parts()` i `speech.ts`
  delar en mening i det berättaren läser och replikerna inom «…». Texten säger vem som
  berättar (`narrator` — i jag-form den som berättar, «sono andata» är en kvinna), och varje
  mening vem som säger varje replik (`speakers`, en röst per replik i ordning). De inbyggda
  texterna är märkta för hand, och `speech.spec.ts` fäller bygget om en replik saknar röst.
  Claude märker texterna den skriver eller glosar på samma sätt; går rösterna inte jämnt
  upp med replikerna läser berättaren. Orden i uppslaget läses av den kvinnliga rösten.

- **Uppslaget går billigast först.** `AudioService.clip()` tar klippet ur webbläsaren
  (`AudioStore`, IndexedDB) om det finns där. Annars ber `VoiceService` appens server om det:
  har någon redan läst in det kommer det ur serverns lager, gratis, annars läses det in hos
  ElevenLabs och sparas där åt alla.
- **Läsvyn.** «Lyssna» spelar texten mening för mening med riktigt ljud om hela texten har
  det, annars med webbläsarens egen italienska röst som förut. Uppslaget har knappar för
  att höra ordet och meningen.
- **Gymmets ordfrågor.** «Vad betyder fare?» har två ledtrådar: en italiensk mening med
  ordet, sedan en annan mening på svenska där betydelsen är bortplockad. Ordet och den
  italienska meningen går att lyssna på, och vilken röst som läser vad står i frågan
  (`listen`), så att det ibland är den kvinnliga och ibland den manliga rösten.
- **Rösterna** väljs av sig själva när appen startar: Samanta och Daniele om de finns bland
  kontots röster. Språket låses till italienska i anropet där
  modellen tar emot det, så att ett ensamt «come» inte läses på engelska.

### Det delade

Allt som läsarna delar ligger hos appens server (`SharedService`, `FILES_URL` i
`core/backend.ts`), i workerns R2: texter under `texts`, böcker under `books` och omslag
under `covers`. Vem som helst kan publicera, utan att logga in, och det granskas innan
andra får det.

- **Publicera.** En egen text från Claude med en nivå, eller en egen bok som är skriven
  klart, får en knapp _Publicera_ under Fler texter (och vid bokens slut). En inklistrad text
  publiceras aldrig, och inte heller en som någon annan har delat. Boken tar med sitt omslag.
- **Skrivs en gång.** Servern behåller det första den får för ett id: ingen kan skriva över
  någon annans text, bok eller omslag, och att publicera samma sak två gånger är inget fel.
- **Hämta.** `SharedService.sync()` läser serverns listor vid uppstart, och igen när sidan
  kommer tillbaka i förgrunden efter tio minuter, och hämtar det som är nytt. Texterna hamnar
  bland de egna som «delad av någon» och räknas in i lagret av olästa texter; böckerna bland
  böckerna. En hämtad text som läsaren tar bort kommer inte tillbaka. Omslag hämtas till varje
  bok som saknar ett.
- **Kontrollen.** Appen läser bara det som har formen av en text eller bok
  (`core/shared-check.ts`), och workern tar bara emot samma form, med en nivå 1–7.
- **Granskning.** Workern har `review: true` för italiano: det som publiceras sparas som
  väntande och visas inte för någon förrän det har godkänts. Servern svarar med status, så
  appen säger «skickad, syns när den är godkänd» och märker texten «väntar på granskning»
  tills den står i listan. Godkännandet görs med `scripts/review.mjs` i apps-backend.
- **Anmäl.** En text eller bok märkt «delad av någon» har en knapp _Anmäl_ (under Fler texter
  och vid bokens slut). Anmälan går till servern med en frivillig rad, och texten eller boken
  tas bort här. Tre anmälningar gör att servern döljer den tills den har granskats igen.
- **Borttaget.** Serverns lista nämner under `removed` det som ägaren har tagit bort.
  `sync()` tar då bort de hämtade kopiorna. Det läsaren själv har skrivit rörs inte.

Fram till december 2026 delades ljud, texter och omslag genom paket i en publik mapp på
Google Drive. Det som låg där är flyttat till servern; mappen finns kvar som arkiv.

### Omslag

Gemini får tre delar i följd (`coverPrompt()` i `core/cover.ts`):

1. **Mallen** — stilen, densamma för alla böcker så att de ser ut att höra ihop.
   Mallen står i `DEFAULT_TEMPLATE`.
2. **Titeln**, som mallen ber om att få tryckt på omslaget.
3. **Bokens bildprompt** — i den här ordningen: en egen som skrivits under Bibliotek, en
   som Claude har skrivit, eller bokens egen ur JSON-filen (`cover`).

- **Av sig själv.** `CoverSupply` ger varje bok som saknar omslag ett, en i taget, medan
  appen är öppen, via appens server. Den väntar tills det delade har lästs av, så att ett
  omslag som redan finns på servern hämtas i stället för att ritas om. Går servern inte att
  läsa av ritas omslagen ändå. Ett omslag som ritats här delas sedan med alla — utom till en
  egen bok som inte är publicerad, vars omslag följer med boken. Ett fel stoppar den tills läsaren ber den försöka igen;
  startsidan säger vad som ritas och vad som gick fel.
- **Claude skriver prompten.** Claude får mallen och bokens sidor scen för scen
  (`coverBrief()`), och skriver motivet: en konkret scen ur början, personerna som texten
  beskriver dem, och inget som avslöjar slutet (`COVER_PROMPT_SYSTEM`). Prompten sparas, så
  att den skrivs en gång per bok; under Bibliotek kan Claude be om en ny. Går Claude inte att
  nå används bokens egen.

- **Modellen** är fast (`DEFAULT_IMAGE_MODEL` i `core/cover.ts`). `GeminiService` anropar
  `generateContent` via appens server, med bilden i formatet 3:4.
- **Rita om** gör man under Bibliotek, en bok i taget. Ett nytt omslag ersätter det gamla i
  den här webbläsaren, men inte på servern: där gäller det första. Hela prompten som skickas
  går att fälla ut under varje bok.
- **Lagras** gör omslagen i webbläsaren (`CoverStore`, IndexedDB) och visas i bokhyllan
  på startsidan och på bokens sida.
- **Delas** gör de via servern, som behåller det första omslaget till varje bok.

Inget av det här är provat mot Googles riktiga API — bara mot en låtsasversion i
webbläsaren. Det första att pröva är att anropet går igenom direkt från en webbsida.

### Google

Google används bara för att läsaren ska kunna spara sina framsteg i sin egen Drive och
hämta dem på en annan enhet (Inställningar → Google Drive). Det här görs en gång.

**I Google Cloud Console** (`console.cloud.google.com`):

1. Skapa ett projekt.
2. _APIs & Services → Library_: sök «Google Drive API» och tryck _Enable_.
3. _OAuth consent screen_ (heter _Google Auth Platform_ i nyare konsol):
   - användartyp **External**, ett appnamn och din e-postadress;
   - under scopes (_Data access_): lägg till `https://www.googleapis.com/auth/drive.file`.

   I läget **Testing** kan bara testanvändarna (_Audience_, upp till 100) logga in. Ska alla
   kunna spara sina framsteg behöver appen stå i läget **In production** (_Publish app_).
   `drive.file` är ett icke-känsligt scope, så Google granskar inte appen först. Fyll i
   _Branding_: appens namn, e-post för support, startsidan
   (`https://dittnamn.github.io/italiano/`) och integritetspolicyn
   (`https://dittnamn.github.io/italiano/integritet.html`). En logga, och att appens namn
   syns i Googles inloggningsruta, kräver varumärkesverifiering på en domän du har verifierat
   i Search Console. Det fungerar dåligt med `github.io`; använd en egen domän för det.

4. _Credentials → Create credentials → OAuth client ID_, typ **Web application**. Under
   _Authorized JavaScript origins_: `https://dittnamn.github.io` (bara adressens början,
   utan `/italiano`) och `http://localhost:4200` för `npm start`. Inga redirect-adresser
   behövs. Kopiera **Client ID**.

**I repot:**

5. Klistra in klient-ID:t som `clientId` i `src/app/core/cloud.config.ts`. Pusha, så
   publiceras sidan.

Inloggningen gäller i ungefär en timme och bara tills sidan laddas om. Med scopet
`drive.file` ser appen bara filer som samma Google-projekt har skapat. **Byt därför inte
projekt eller klient-ID** när appen flyttar: lägg bara till den nya adressen under
_Authorized JavaScript origins_. Med ett nytt projekt hittar ingen sin sparade fil.

### Perché?

`<app-perche>` (`shared/perche.ts`) syns bara när appens server finns, och står på tre
ställen: i uppslaget under läsningen, och under facit i gymmet och repetitionen (inte på
para ihop-frågor). Den tar en färdig prompt — `wordPrompt()` med formen, meningen och det
uppslaget redan sagt, eller `answerPrompt()` med frågan, det rätta svaret och det läsaren
valde — och `AiService.explain()` skickar den till den valda modellen på lägsta effort.
Svaret är två till fyra meningar löpande text som skrivs fram medan det kommer. Byter
läsaren ord avbryts anropet. En förklaring som redan hämtats ligger kvar i minnet tills
sidan laddas om, så samma fråga kostar inget en gång till.
