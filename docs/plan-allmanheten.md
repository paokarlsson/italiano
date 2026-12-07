# Plan: öppna Italiano för fler

Sidan är redan publik på `paokarlsson.github.io/italiano`. Testläget gäller bara inloggningen
mot Google Drive. Planen tar upp det som behöver göras när fler ska använda appen, först för en
mindre grupp som utvärderar den och sedan för alla.

Workerns del (granskning, anmälningar, borttagning och kvot per besökare) står i
`PLAN-public.md` i apps-backend. Cantabiles övergång till eget ljud står i
`plan-allmanheten.md` där.

---

## 0. Bestäm adressen

Allt läsaren gör sparas i webbläsaren, och det hör till adressen. Flyttar appen till en egen
domän tappar alla sin lokala data. Bara det som är sparat i Google Drive följer med.

- **Under utvärderingen** går det bra att ligga kvar på `paokarlsson.github.io`. Testarna
  ska veta att de bör spara till Drive innan en eventuell flytt.
- **Innan appen öppnas brett** bör adressen vara den slutliga. En egen domän behövs för
  Googles varumärkesverifiering (steg 1), eftersom verifiering av `github.io` strular.
- **Vid flytt:**
  - lägg till den nya adressen i Google-klienten (steg 1) och i workerns
    `ALLOWED_ORIGINS`;
  - ändra `--base-href` i `deploy.yml`;
  - låt den gamla sidan visa en rad om flytten: «Spara till Google Drive och hämta på
    den nya adressen».

## 1. Google Drive-inloggningen

`drive.file` är ett icke-känsligt scope, så appen kan publiceras utan Googles granskning.

**Nu, för utvärderingen:**

1. **Använd det nuvarande projektet och klient-ID:t som det publika.** Med `drive.file` ser
   appen bara filer som samma projekt har skapat. Ett nytt projekt skulle inte hitta
   testarnas sparade filer.
2. **Fyll i under Google Auth Platform → Branding:**
   - appens namn («Italiano Companion»);
   - e-post för support och utvecklarkontakt;
   - startsida: `https://paokarlsson.github.io/italiano/`;
   - integritetspolicy: `https://paokarlsson.github.io/italiano/integritet.html` (steg 3).
   - Lägg inte in någon logga än. En logga kräver varumärkesverifiering.
3. **Välj under Audience:**
   - **_Publish app_:** alla med ett Google-konto kan logga in. Det räcker för en grupp
     som inte är namngiven.
   - **Testanvändare (upp till 100):** behåll läget Testing och lägg in testarnas
     e-postadresser, om gruppen ska vara sluten.
4. **Ändra README** (avsnittet _Google_) så att det säger vilket läge appen står i och att
   projektet inte ska bytas.

**Senare, före en bred lansering:**

5. **Varumärkesverifiering på den egna domänen:**
   - verifiera domänen i Search Console;
   - lägg startsida och integritetspolicy där och lägg till domänen under
     _Authorized domains_;
   - skicka in. Det tar normalt 2–3 arbetsdagar.

   Efter det visas appens namn och logga i Googles inloggningsruta.

6. **Ett separat projekt för utveckling** (`localhost:4200`) om du vill hålla isär test och
   produktion, som Google rekommenderar. Produktion behåller det nuvarande projektet.

## 2. Typsnitten i appen

I dag hämtas typsnitten från `fonts.googleapis.com`, vilket skickar varje läsares IP-adress
till Google. En tysk domstol har fällt det enligt GDPR.

1. **Ladda ner woff2-filerna** (variabla där det finns) till `public/fonts/`, med
   tecknen för latin och latin-ext:
   - Fraunces (opsz 9–144, vikt 400–900);
   - Inter (400–600);
   - Space Mono (400 och 700).
2. **Lägg licensen bredvid** (`OFL.txt`, SIL Open Font License tillåter det).
3. **Lägg `@font-face` i `src/styles.css`** med `font-display: swap`. Använd samma
   familjenamn som i dag, så behöver inget annat i CSS:en ändras.
4. **Ta bort de tre raderna** med `fonts.googleapis.com` och `fonts.gstatic.com` i
   `src/index.html`.
5. **I `public/sw.js`:** förcacha typsnitten och höj cachenamnet.
6. **README:** stryk Google Fonts från stycket om andra origins i _Som app på hemskärmen_.

## 3. Integritetspolicy och kontakt

**En statisk sida `public/integritet.html`** i appens stil. Den ska vara statisk, så att Google
och andra kan läsa den utan att köra Angular. Den länkas från rutan _Vad lämnar webbläsaren?_
på startsidan och från Inställningar.

Sidan ska ta upp:

- **Vem som ansvarar:** ditt namn och en e-postadress.
- **Vad som sparas i webbläsaren:** framsteg, texter, böcker, ljud och omslag. Det lämnar
  inte enheten.
- **Vad som skickas till appens server** (Cloudflare-workern) och vidare:
  - till Anthropic: nivån, uppslagna ord, svaren på startkorten och omdömen vid
    uppföljare;
  - till ElevenLabs: italienskan som läses upp;
  - till Google Gemini: bokens titel och bildprompt.
  - Inget namn eller konto skickas.
  - Servern ser IP-adressen, för gränserna per besökare, men sparar den inte. Kontrollera
    det mot apps-backend när kvoten per besökare är byggd.
- **Google Drive:** bara när läsaren loggar in själv. Appen ser bara sin egen fil
  (`drive.file`), och den ligger i läsarens Drive.
- **Det som publiceras:**
  - det blir läsbart för alla och sparas på servern tills det tas bort;
  - det går att få borttaget genom att skriva till e-postadressen;
  - andra läsare har sina egna kopior av det de redan har hämtat.
- **Cookies:** inga. Webbläsarens lagring används bara för att appen ska fungera.
- **Rättigheter enligt GDPR** och kontakt för begäran om borttagning.

Lägg dessutom till **en rad «Om appen» under Jag eller Inställningar**: vem som driver den och
e-postadressen. Den är också kontaktpunkten för anmälningar av innehåll enligt EU:s DSA.

## 4. AI-märkning

Sedan augusti 2026 kräver EU:s AI-förordning att det framgår när innehåll är AI-genererat.
Frågorna i gymmet märks redan («ny · Claude»). Lägg till:

- **«Skriven av Claude»** på texter och böcker från Claude, i bokhyllan och på bokens sida.
- **«Omslag ritat med AI»** på omslagen, liten text under bilden på bokens sida.
- **«Uppläst med AI-röst»** vid _Lyssna_ och i uppslaget.
- **En mening på startsidan eller i «Om appen»** om att texterna i appen, även de fasta
  böckerna, är skrivna med hjälp av AI, om det stämmer.

## 5. Delningen

I dag kan vem som helst publicera utan att logga in, och det syns för alla direkt. Det finns
ingen granskning och inget sätt att anmäla eller ta bort något.

**Nu, tills workern har granskning** (välj en):

- **a. Dölj _Publicera_** med en flagga, till exempel `SHARING_OPEN = false` i
  `core/backend.ts`. Hämtningen av det som redan är delat fungerar som förut.
- **b. Låt _Publicera_ vara kvar** och säg till testgruppen att det syns för alla.

**När workern har granskning** (apps-backend avsnitt 2, `review: true`):

1. **Efter _Publicera_ visas «Skickad. Syns för andra när den är godkänd.»** Workern svarar
   `stored: true` också för det som väntar, så appen behöver bara byta text. Det
   godkännandet gäller är oförändrat.
2. **En knapp _Anmäl_** på texter och böcker märkta «delad av någon», med ett kort fält för
   orsaken. Den skickar `POST /files/italiano/report/<kind>/<id>` och tackar.
3. **`SharedService.sync()` läser `removed`** i listan och tar bort de hämtade kopiorna
   (texten, boken och omslaget) med de id:na. Det läsaren själv har publicerat rörs inte.
4. **Ändra rutan på startsidan**, så att den säger att det som publiceras granskas och kan
   tas bort.

## 6. Kostnaden

Dagsbudgeten ($4) delas av alla läsare. Med fler läsare tar den slut tidigt på dagen.

- **Förvald modell:** Opus (`DEFAULT_MODEL` i `core/ai.service.ts`) kostar dubbelt så
  mycket som Sonnet. Byt förval till Sonnet och låt Opus vara ett val, eller låt Opus vara
  kvar för böcker och använd Sonnet för påfyllningen.
- **Påfyllningen:** `MAX_JOBS = 12` per besök i `core/supply.service.ts`. Sänk till
  ungefär 4, och fyll på en text i taget i stället för två på lager.
- **Kvoten per besökare** (apps-backend avsnitt 3) svarar med samma `budget_error`. Om
  felet ska skilja på «din kvot» och «appens budget» behöver workern skicka med vilket det
  är, och meddelandet i appen ändras.
- **Budgeten i workern** höjs medvetet när publiken växer. Det är den som sätter taket för
  räkningen.

## 7. Villkoren hos tjänsterna (ingen kod)

Detta görs i apps-backend och på kontona, men hör till lanseringen:

- **Gemini:** för användare i EU får bara den betalda tjänsten användas. Kontrollera att
  nyckeln ligger i ett projekt med fakturering påslagen.
- **ElevenLabs:** kontrollera att planen tillåter att klippen sparas och spelas upp för alla.
- **Låttexterna:** refrängerna efter kapitlen och länkarna till Spotify och Cantabile är
  okej, eftersom det är dina låtar. Länkarna är vanliga länkar, inte inbäddningar.

---

## Checklista

**För utvärderingen (liten grupp):**

- [x] Steg 2: typsnitten i appen
- [x] Steg 3: `integritet.html`, länkar och «Om appen» (namn och e-post fylls i i `integritet.html` och `core/about.ts`)
- [ ] Steg 1.1–1.4: Branding ifylld, appen publicerad eller testanvändare inlagda (README är klar)
- [x] Steg 5, nu: behövs inte, granskningen är byggd
- [x] Steg 4: AI-märkningen

**Före en bred lansering:**

- [ ] Steg 0: egen domän bestämd och flyttad
- [ ] Steg 1.5: varumärkesverifiering
- [x] Steg 5, efter granskning: väntande, Anmäl, `removed`
- [x] Steg 6: Sonnet förvald, högst fyra beställningar per besök, $1,50 per besökare och dag
- [ ] Steg 7: Gemini och ElevenLabs kontrollerade
