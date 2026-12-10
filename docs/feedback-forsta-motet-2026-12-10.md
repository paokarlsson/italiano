# Feedback på första mötet, 2026-12-10

Underlaget är en testläsares genomgång på telefon, från «Benvenuto!» till första texten och en
Ripasso, med markeringar på skärmdumparna, och en egen läsning av samma skärmar.

## Huvudsaken

Appens idé är att man lär sig genom att läsa och att ett uppslag är inlärning, inte ett
misslyckande. Testläsaren ville öva in orden före texten. Det är inte lösningen, men känslan
bakom är verklig: appen _säger_ att uppslag är bra men _låter_ som att de är misslyckanden.
Det märks i orden («ingen miss», «det som skaver», «det du inte ser igenom») och i att det enda
som mäts är hur mycket man läste utan att slå upp.

Planen gör därför två saker: tar bort det negativa i orden, och gör uppslagen till något
som syns som en vinst.

## A. Ord och ton — bara text, snabbt

1. **Ta bort «ingen miss».** Säg det positiva utan att nämna det negativa.
   - `pages/ciao/ciao.html:11` «Det är ingen miss, det är så man lär sig.» → «Det är så man lär sig.»
   - `pages/leggi/leggi.html:282` «Tryck på det du inte ser igenom. Det är ingen miss, bara ett
     uppslag.» → «Tryck på ett ord du vill veta mer om. Så lär du dig det.»
   - `core/hint.service.ts:10` «Ett uppslag är ingen miss — det visar bara vad som inte sitter
     än.» → «Varje ord du slår upp är ett ord du håller på att lära dig.»

2. **Byt «det som skaver».** Förslag: **«På väg att sitta»** — det täcker både uppslagen och
   gymmets svaga punkter, och låter som framsteg.
   - `pages/ripasso/ripasso.html:1` (rubriken), `pages/jag/jag.html:31` och `:45`,
     `pages/result/result.html:25`, `pages/home/home.html:62`, `pages/ciao/ciao.html:17`,
     `core/hint.service.ts:9`. Kommentarer i koden kan få följa med.
   - Ciao-texten blir t.ex. «**Öva** på orden du slagit upp, med korta frågor, när du vill.»

3. **Sluta säga «se igenom».** På svenska betyder det lätt «genomskåda». Säg «förstår» eller «kan».
   - `pages/ciao/ciao.html:131` «Det här såg du redan igenom» — skrivs om helt, se punkt 11.

4. **Gör nivåtexten konkret.** `pages/ciao/ciao.html:124` «Steget flyttar sig av sig själv när
   du läser.» → «Du går upp ett steg när texterna börjar gå lätt.»

5. **«Fyll i» när det är flerval.** 40 frågor i `public/data/` har `"kind": "Fyll i"` men visas
   med alternativ. Byt till «Välj rätt form» (eller låt `ripasso.html` visa «Välj» när det finns
   alternativ, oavsett `kind`).

6. **«Varför? Fråga Claude».** Claude är ett varumärke en vanlig läsare inte känner. Knappen
   heter «Varför?» (eller «Förklara mer»), och den visas bara när det finns en form att
   förklara — inte för ett rent glosord som _tranquillo = lugn_. `shared/perche.ts:30`.

## B. Begrepp som krockar

7. **Trappan → Grundkursen.** «Steg 1 av 7», «Trappan, steg 1–6» och «Text 1 av 13» är tre
   räknare i samma trappbild. README kallar den redan grundkursen. Gäller bl.a.
   `shared/course-pause.ts`, `core/levels.ts:92`, `pages/leggi/leggi.ts:83`,
   `pages/home/home.ts:166` och `:281`, `pages/ciao/ciao.html:143`. «Steg» behålls för nivån.

8. **Motorn.** Den minst självklara av de fyra bilderna. Förslag: kalla den **«ändelserna»** i
   gränssnittet och låt de italienska namnen (_Il motore_) bli en bisak. Att besluta: om limmet,
   reglerna och orden också ska få raka namn, eller om bara motorn byts.

9. **Samma sorts ord får olika färg.** I första texten är _bella_ motorn (D3) men _tranquillo_
   orden (D4), fast båda är adjektiv. Det beror på att feminina former klassas efter ändelsen
   (`public/data/letture.json`: «bella», «tranquilla» → D3, «tranquillo» → D4). Förslag:
   adjektiv är orden i alla former, och raden om ändelsen («feminin av bello») står kvar i
   uppslaget. Kontrollera hur `ai-text.ts` instruerar Claude, så att nya texter följer samma regel.

10. **«it» på orden i korten.** Läses som engelskans _it_. `pages/ciao/ciao.html:65–67`. Förslag:
    ta bort texten i cirkeln och sätt en liten etikett «italienska» över ordet, eller använd
    samma sorts ikon som personkorten (t.ex. en bok).

## C. Uppslaget som en vinst — det som löser huvudinvändningen

11. **Säg vad regelrutan betyder.** «Piacere!»-skärmen visar «-ic → -ico/-ica musica», vilket är
    kryptiskt men egentligen appens bästa argument. Skriv det i klartext:
    «Du kan redan fler italienska ord än du tror. Engelskans _-tion_ blir _-zione_: station →
    _stazione_.» Raderna med mönster kan stå kvar under.

12. **Förbered den första texten.** Före text 1 (och kanske hela steg 1): en rad som säger
    «Du kan inga av orden än. Det är meningen — tryck på allt du undrar över.»

13. **Räkna uppslagen som något man fått.** Resultatskärmen (`pages/leggi/leggi.html:39`) leder
    med «läste du på egen hand». Förslag: på steg 1–2 leder den med «N nya ord i dag», och
    andelen står mindre under. Samma tanke i `pages/jag/jag.html:19`.

14. **«Jag har läst» med ordbladet öppet.** Knappen ligger direkt under ordet och kan läsas som
    «jag har läst ordet», men den avslutar texten. Förslag: döp om till «Klar med texten», eller
    låt bladet ha en egen stäng-rörelse och visa knappen först när bladet är stängt. Att besluta:
    tummen ska fortfarande nå båda, vilket var skälet till placeringen.

15. **Visa några ord före texten (valfritt).** På steg 1–2: «I texten möter du _casa, cane,
    grande_» — ingen övning, bara en glimt. Att besluta: det ligger nära idén att man inte
    pluggar först, så det kan också vänta och prövas efter punkt 12–13.

## D. Att undersöka

16. **Svårighetsgrad i Ripasso.** En fråga om _dormono_ hade konjunktivformen _dormano_ som
    felsvar tidigt. Kontrollera om felsvaren hålls under läsarens nivå.

## Ordning

1. A (1–6) — bara text, en kväll.
2. C 11–13 — det som svarar på huvudinvändningen.
3. B 7–10 — begreppen, med beslut om namnen först.
4. C 14–15 och D 16 när resten har prövats på nytt med en testläsare.
