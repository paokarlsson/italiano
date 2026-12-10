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

## Läget

Allt i planen är byggt eller avgjort. Det enda som väntar är punkt 15, som ska prövas med en
testläsare först.

| Punkt | Läge                                                                    |
| ----- | ----------------------------------------------------------------------- |
| 1–7   | Klart                                                                   |
| 8     | Avgjort: namnet «motorn» står kvar, och förklaras vid första uppslaget  |
| 9     | Avgjort: indelningen står kvar — grundformen är orden, böjningen motorn |
| 10–14 | Klart                                                                   |
| 15    | Väntar: en glimt av orden före texten                                   |
| 16–19 | Klart                                                                   |
| 20–23 | Klart: Trappan och Dina texter som sidor, två inringade rader           |
| 24    | Klart: ingen siffra, repetition med mellanrum                           |

Under varje punkt står förslaget som det skrevs. Där det byggda skiljer sig står det på raden
**Byggt**.

## A. Ord och ton — bara text, snabbt

1. **Ta bort «ingen miss».** Säg det positiva utan att nämna det negativa.
   - `pages/ciao/ciao.html:11` «Det är ingen miss, det är så man lär sig.» → «Det är så man lär sig.»
   - `pages/leggi/leggi.html:282` «Tryck på det du inte ser igenom. Det är ingen miss, bara ett
     uppslag.» → «Tryck på ett ord du vill veta mer om. Så lär du dig det.»
   - `core/hint.service.ts:10` «Ett uppslag är ingen miss — det visar bara vad som inte sitter
     än.» → «Varje ord du slår upp är ett ord du håller på att lära dig.»
   - **Byggt:** raden i texten blev «Tryck på ett ord du inte förstår, så får du det förklarat.»

2. **Byt «det som skaver».** Förslag: **«På väg att sitta»** — det täcker både uppslagen och
   gymmets svaga punkter, och låter som framsteg.
   - `pages/ripasso/ripasso.html:1` (rubriken), `pages/jag/jag.html:31` och `:45`,
     `pages/result/result.html:25`, `pages/home/home.html:62`, `pages/ciao/ciao.html:17`,
     `core/hint.service.ts:9`. Kommentarer i koden kan få följa med.
   - Ciao-texten blir t.ex. «**Öva** på orden du slagit upp, med korta frågor, när du vill.»
   - **Byggt:** «På väg att sitta» överallt. Namnet är ett förslag och byts på en rad per ställe.

3. **Sluta säga «se igenom» i gränssnittet.** Det är appens eget begrepp: att känna igen ordet
   bakom en ändelse eller en regel (_parlano_ → _parlare_, _stazione_ → station). För den som inte
   byggt appen säger det inte vad man ska göra, och på svenska betyder det lätt «genomskåda».
   Säg rakt ut vad läsaren gör eller vad som hände:
   - `pages/leggi/leggi.html:282` → «Tryck på ett ord du inte förstår.» (se punkt 1 för hela raden)
   - `pages/ciao/ciao.html:131` «Det här såg du redan igenom» → «Ord du förstod direkt», med
     förklaringen i punkt 11 under.
   - Begreppet får leva kvar i koden och i instruktionerna till Claude (`ai-text.ts`), där det
     är tydligt vad det betyder.

4. **Gör nivåtexten konkret.** `pages/ciao/ciao.html:124` «Steget flyttar sig av sig själv när
   du läser.» → «Du går upp ett steg när texterna börjar gå lätt.»
   - **Byggt:** «Texterna börjar enkelt och blir svårare i din takt.» Regeln för när man kliver
     upp står i stycket om Trappan under, eftersom den ändrades i punkt 18.

5. **«Fyll i» när det är flerval.** 40 frågor i `public/data/` har `"kind": "Fyll i"` men visas
   med alternativ. Byt till «Välj rätt form» (eller låt `ripasso.html` visa «Välj» när det finns
   alternativ, oavsett `kind`).
   - **Byggt:** de 40 frågorna heter «Välj rätt form» i `public/data/app-data.json`.

6. **«Varför? Fråga Claude».** Claude är ett varumärke en vanlig läsare inte känner. Knappen
   heter «Varför?» (eller «Förklara mer»), och den visas bara när det finns en form att
   förklara — inte för ett rent glosord som _tranquillo = lugn_. `shared/perche.ts:30`.
   - **Byggt:** knappen heter «Varför?» och visas för reglerna och motorn, och för ord som har en
     not i uppslaget. Under svaret står «Förklarat av Claude, en AI», så att AI-innehållet är
     märkt där det visas (`docs/plan-allmanheten.md` §4).

## B. Begrepp som krockar

7. **Trappan blir en enda bild.** Namnet stannar: man börjar på steg 1 och kliver upp när man
   känner sig trygg. Problemet är att appen räknar på tre sätt i samma bild — «Steg 1 av 7»,
   «Trappan är 13 korta texter från steg 1 till 6» och «Text 1 av 13» — så att Trappan ibland är
   nivån och ibland en lista med texter. Låt Trappan _vara_ de sju stegen, och texterna ligga på
   stegen:
   - Piacere: «Du står på **steg 1 av 7** i Trappan.» (`pages/ciao/ciao.html`)
   - I texten: «Trappan · steg 1» i stället för «Text 1 av 13», eventuellt «text 1 av 2 på
     steget» (`pages/leggi/leggi.ts:83`, `pages/home/home.ts:281`). Texterna fördelar sig
     2-3-2-1-2-3 på steg 1–6.
   - Förklaringen (`core/levels.ts:92`): «Trappan har sju steg. På steg 1–6 ligger 13 korta
     texter, och varje text lär dig en sak. Du kliver upp när texterna börjar gå lätt. På
     steg 7 läser du böcker och nya texter.»
   - «Trappan vilar» (`shared/course-pause.ts`) passar redan bilden och får stå kvar.
   - **Byggt:** se punkt 18, som ersatte siffrorna här när Trappan blev 21 texter.
8. **Motorn.** Den minst självklara av de fyra bilderna. Förslag: kalla den **«ändelserna»** i
   gränssnittet och låt de italienska namnen (_Il motore_) bli en bisak. Att besluta: om limmet,
   reglerna och orden också ska få raka namn, eller om bara motorn byts.
   - **Avgjort:** namnet står kvar. «Ändelserna» krockar med reglerna, som också handlar om
     ändelser (_-tion_ blir _-zione_). I stället står det under etiketten i ordbladet vad
     delen är, första gången läsaren slår upp ett ord ur den: «Ändelserna som visar vem, hur
     många och när: parlo är «jag pratar», parlano är «de pratar».» Samma sak gäller limmet,
     reglerna och orden.

9. **Samma sorts ord får olika färg.** I första texten är _bella_ motorn (D3) men _tranquillo_
   orden (D4), fast båda är adjektiv. Det beror på att feminina former klassas efter ändelsen
   (`public/data/letture.json`: «bella», «tranquilla» → D3, «tranquillo» → D4). Förslag:
   adjektiv är orden i alla former, och raden om ändelsen («feminin av bello») står kvar i
   uppslaget. Kontrollera hur `ai-text.ts` instruerar Claude, så att nya texter följer samma regel.
   Alternativet är att behålla indelningen: den nya texten _Il gatto e la gatta_ (del E) lär ut
   just att -a är en ändelse, och då blir det begripligt att _bella_ är motorn.
   - **Avgjort:** indelningen står kvar. Den är densamma som för verben: grundformen
     (_bello_, _parlare_) är orden, den böjda formen (_bella_, _parlano_) är motorn. Det som
     gjorde färgen tung för nybörjaren var frågorna den ledde till i Ripasso — se punkt 16.

10. **«it» på orden i korten.** Läses som engelskans _it_. `pages/ciao/ciao.html:65–67`. Förslag:
    ta bort texten i cirkeln och sätt en liten etikett «italienska» över ordet, eller använd
    samma sorts ikon som personkorten (t.ex. en bok).
    - **Byggt:** cirkeln är tom och har den italienska flaggans färger.

## C. Uppslaget som en vinst — det som löser huvudinvändningen

11. **Säg vad regelrutan betyder.** «Piacere!»-skärmen visar «-ic → -ico/-ica musica», vilket är
    kryptiskt men egentligen appens bästa argument. Skriv det i klartext:
    «Du kan redan fler italienska ord än du tror. Engelskans _-tion_ blir _-zione_: station →
    _stazione_.» Raderna med mönster kan stå kvar under.
    - **Byggt:** rutan heter «Ord du förstod direkt» och inleds med «Många italienska ord liknar
      engelskan och byter bara ändelse:». Raderna under är läsarens egna, från korten. «Du kan
      redan fler … än du tror» ströks: det gissar vad läsaren tänker.

12. **Förbered den första texten.** Före text 1 (och kanske hela steg 1): en rad som säger
    «Du kan inga av orden än. Det är meningen — tryck på allt du undrar över.»
    - **Byggt:** den som läser på steg 1 får «Här lär du dig orden medan du läser.» före raden
      om att trycka på ord. Den står under texten tills det första ordet är valt. Raden säger
      hur appen fungerar, inte vad läsaren saknar: «Du kan inte orden än, och så ska det
      vara» prövades först och lät nedlåtande.

13. **Räkna uppslagen som något man fått.** Resultatskärmen (`pages/leggi/leggi.html:39`) leder
    med «läste du på egen hand». Förslag: på steg 1–2 leder den med «N nya ord i dag», och
    andelen står mindre under. Samma tanke i `pages/jag/jag.html:19`.
    - **Byggt:** efter en text på steg 1–2 där något slogs upp leder skärmen med «N nya ord på
      väg att sitta», och «18 olika ord · 89 % läste du på egen hand» står under. På Jag-sidan
      är den stora siffran antalet lästa ord för den som läser på steg 1–2, och andelen står
      mindre bredvid.

14. **«Jag har läst» med ordbladet öppet.** Knappen ligger direkt under ordet och kan läsas som
    «jag har läst ordet», men den avslutar texten. Förslag: döp om till «Klar med texten», eller
    låt bladet ha en egen stäng-rörelse och visa knappen först när bladet är stängt. Att besluta:
    tummen ska fortfarande nå båda, vilket var skälet till placeringen.
    - **Byggt:** knappen heter «Jag har läst texten» och ligger kvar. Bladet har redan ett kryss.

15. **Visa några ord före texten (valfritt).** På steg 1–2: «I texten möter du _casa, cane,
    grande_» — ingen övning, bara en glimt. Att besluta: det ligger nära idén att man inte
    pluggar först, så det kan också vänta och prövas efter punkt 12–13.
    - **Väntar.** Pröva punkt 12–13 med en testläsare först.

## D. Att undersöka

16. **Svårighetsgrad i Ripasso.** En fråga om _dormono_ hade konjunktivformen _dormano_ som
    felsvar tidigt. Kontrollera om felsvaren hålls under läsarens nivå.
    - **Undersökt:** _dormano_ är inget konjunktiv som har smugit sig in. Det är det naturliga
      felet — -are-verbens ändelse på ett -ire-verb — och hör hemma bland svaren. Felet låg i
      vilken fråga som ställdes: den som slog upp ett ord i motorn fick en slumpad fråga ur
      gymmets kortlek för mönstret, oavsett steg. Efter _prende_ i _Al bar_ kunde det bli «dormire: de
      sover = \_\_\_», efter _bella_ «röda hus = le case \_\_\_», och efter _è_ «Maria \_\_\_
      arrivata tardi». Det är att bilda former och läsa meningar från senare steg.
    - **Byggt:** på steg 1–2 hämtar Ripasso ingenting ur gymmet för ett uppslag. Frågan gäller
      ordet självt: «Vad betyder det markerade?» i meningen där det stod. Mönsterfrågorna
      kommer från steg 3 (`WORDS_FIRST` i `core/levels.ts`, `buildRipasso()`).

## E. Trappan: sju steg, tre moment på varje

Trappan hade 13 texter fördelade 2-3-2-1-2-3 på steg 1–6. Nu är det 21: tre på varje steg,
steg 7 inräknat. Det ger en jämn rytm och fyller de två tunnaste ställena — steg 1, där en
nybörjare behöver mer tid, och steg 4, där en enda text bar både _ho mangiato_ och
_sono andata_.

| Steg | Moment                                             | Nytt                       |
| ---- | -------------------------------------------------- | -------------------------- |
| 1    | Maria · **Il gatto e la gatta** · Al bar           | kön: il gatto, la gatta    |
| 2    | Alla stazione · Firenze · La mia famiglia          | –                          |
| 3    | La mattina · Mi piace · **Il sabato**              | vado, faccio, vuole, puoi  |
| 4    | **Al lavoro** · Ieri · **La festa**                | avere + -ato; fatto, visto |
| 5    | Da bambino · Mentre leggevo · **Al telefono**      | sto lavorando              |
| 6    | Domani · Al ristorante · Una notizia               | –                          |
| 7    | **Una lettera** · **La foto** · **Di nuovo Maria** | che, cui, allt blandat     |

17. **Texterna — klart.** De åtta nya texterna ligger i `public/data/letture.json` med uppslag för
    varje ord och klarar `npm test`. _Ieri_ fick en ny nota, eftersom _Al lavoro_ nu tar avere och
    _Ieri_ kan ägna sig åt essere. _Di nuovo Maria_ är samma Maria som i första texten, ett år
    senare — läsaren kan jämföra hur långt hen har kommit.
    - Ordet _che_ i ordlistan betyder nu «att, som», med utropet («Che situazione!») i noten.
    - Ordlistan delas med böckerna, så flerordsuppslag som «alla fine» och «lo svedese» gav fel
      betydelse där («alla fine di maggio» = i slutet av maj). De är ersatta med enstaka ord. Tre
      poster i _Andata_ («scritto», «preso», «trovato») användes inte längre och är borttagna;
      «ho scritto», «ha preso» och «ho trovato» slås nu upp som hela former.

18. **Man kliver upp efter stegets tre moment — klart.** I Trappan är steget var man står: tre
    moment, sedan nästa steg. Så här blev det:
    - Rubriken i texten och kortet på startsidan säger «Steg 2 · moment 1 av 3». Listan under
      kortet har en rad per steg, med stegets namn och tre numrerade prickar.
    - Steget som visas (`standing` i `core/leggi.service.ts`) är det högsta av läsnivån och
      platsen i Trappan. Det sjunker alltså aldrig under steget där nästa moment ligger.
    - I Trappan följer läsnivån platsen: den kliver upp när stegets tre moment är lästa och
      frågan efter det sista är rätt besvarad. Böcker och Claudes texter flyttar nivån som förut,
      ett steg upp när en text på det egna steget går lätt.
    - En tung text sänker fortfarande läsnivån, och två tunga i rad gör att Trappan vilar.
      Läsnivån styr vad Claude skriver och vilken bok som föreslås under vilan. Kortet säger då
      «Du står kvar på steg 2 … och läser något på steg 1 så länge».
    - Var Trappan börjar för den som korten placerar högre: se punkt 19.

19. **Den som redan har läst långt.** Trappan visar den första olästa texten. Den som redan har
    läst förbi de nya texternas platser får dem som nästa text, även om de ligger lägre. Det är
    korta texter och skadar inte, men det går att låta läsaren hoppa över moment på steg under
    det hen står på.
    - Samma fråga gällde den som korten placerar högt. Trappan har vuxit från 13 till 21
      texter, så den som placerades på steg 7 hade 18 texter framför sig innan något låg på
      hennes nivå, och rutan uppe till höger sa «Steg 7» medan kortet sa «steg 1».
    - **Byggt:** Trappan börjar på steget korten gav (`start` i `core/leggi.service.ts`).
      Nästa moment söks därifrån och uppåt. Momenten på stegen under är ljusgröna i listan och
      går att läsa, men står inte på tur och flyttar inte nivån. Piacere säger «Där börjar
      Trappan för dig. Stegen under kan du läsa när du vill.» Nybörjaren börjar på steg 1 som
      förut.
    - Den som läste innan startsteget fanns börjar på steget hen har hunnit till. Nya texter
      på stegen under blir inte nästa text; en ny text på det egna steget blir det.
    - Görs korten om flyttas startsteget till det nya resultatet.

## F. Andra genomgången: Trappan och Dina texter som egna sidor

Underlaget är fyra skärmdumpar från telefonen, tre med en inringad rad utan kommentar, och två
rader: att Trappan borde öppna en ny sida i stället för att fällas ut, och att det som händer
när man trycker på Dina texter måste ses över.

20. **Trappan blir en egen sida.** Ett tryck på Trappan i bokhyllan fällde ut en ruta under
    hyllan, med förklaringen och en rad per steg med tre numrerade prickar. Rutan tryckte ned
    allt under den, och prickarna sa inte vilken text som låg bakom.
    - **Byggt:** `/trappan`, som en bok har sin sida: förklaringen, «Du började på steg 2 …»,
      hur många texter som är lästa, en knapp till nästa moment, och de sju stegen med sina
      moment under varandra — prick, titel, och «läst» eller «nästa». Vilar Trappan står
      vilorutan där knappen annars står. Bokhyllan har bara länkar nu: alla böcker öppnar sin
      sida.

21. **Dina texter blir en egen sida.** Ett tryck ledde till `/testi#dina-texter`: sidan
    _Fler texter_, med «Inställningar» i rubriken, formulären för ny text, ny bok och egen
    text överst, och listan längst ned. Listan visade bara tre av texterna i lagret, fast
    bokhyllan sa hur många som fanns, och lästa texter syntes ingenstans.
    - **Byggt:** `/dina-texter`: en knapp till den första olästa, alla olästa på ditt steg
      och de inklistrade, och hopfällt under dem texterna på andra steg och de lästa. Anmäl
      och ta bort flyttade med. _Fler texter_ har en länk hit i stället för listan, och Dina
      texter en länk dit när servern är på. Bokhyllan räknar samma texter som sidan visar.

22. **«Här nöter du en enskild punkt när du vill. Ingenting här måste göras.»** Inringad
    överst på Öva. «Nöter» och «ingenting måste» säger vad gymmet inte är, och stycket under
    säger redan vad det är.
    - **Byggt:** raden är struken.

23. **«Dina framsteg sparas bara i den här webbläsaren.»** Inringad längst ned på Läs, där den
    stod under bokhyllan på läsfliken.
    - **Byggt:** rutan med «Vad lämnar webbläsaren?» står under Jag, där resten av det appen
      vet om läsaren står. Läs har kvar en tyst länk, «Om appen och integritet»: Google vill
      se integritetssidan länkad från appens startsida (`docs/plan-allmanheten.md` §1).

24. **«104 uppslagna ord» under «På väg att sitta» på Jag.** Inringad, utan kommentar.
    - Antalet växte med varje text och sjönk bara när ordet lästes utan uppslag eller satt i
      en repetition, som tar högst sex frågor åt gången. Svaret blev: «Kanske ingen siffra
      behövs. Kanske någon form av spaced repetition. Ord som håller på att försvinna men är
      möjliga att klara. Bortglömda eller troligen bortglömda ord kommer först då de läggs in
      igen. Detta för att inte överfylla listan.»
    - **Byggt:** repetition med mellanrum (`core/repeat.ts`). Ett uppslaget ord är dags
      direkt, så att första mötet fortfarande slutar med en Ripasso. Varje rätt svar flyttar
      ordet en ruta upp, och nästa fråga kommer efter 1, 3, 7 och 16 dagar; efter fem rätt
      sitter det. Ett fel svar tar tillbaka ordet om tio minuter. Ripasso tar det som håller
      på att glömmas först.
    - Ett ord som har väntat för länge efter att det blev dags — fyra dagar för ett nytt,
      upp till sju veckor för ett som har suttit fyra gånger — räknas som troligen glömt. Det
      står inte i listan och frågas inte. Det kommer tillbaka när det slås upp igen, och när
      Claude skriver nästa text vävs de glömda orden in först. Läses ett sådant ord utan
      uppslag sitter det, som förut.
    - Jag visar ingen siffra: kortet säger «Dags att repetera» med orden, eller «Inget att
      repetera just nu» och när de kommer tillbaka («i morgon»). Ripassokortet på startsidan
      räknar fortfarande frågorna i rundan, högst sex.
    - De öppna orden från tiden före repetitionen fick en tid efter den senast lästa texten
      där de står. Det som slogs upp för mer än fyra dagar sedan räknas alltså som glömt,
      och listan börjar om med det färska.

## Ordning

1. Allt utom punkt 15 är byggt.
2. Pröva på nytt med en testläsare, från «Benvenuto!» till första Ripasso.
3. Punkt 15 avgörs efter det.
