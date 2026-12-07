# Att skriva en bok till appen

Böckerna i `public/data/storie/` är fasta texter: alla läsare får samma sidor. JSON-filen är källan.
Ett skript som skriver en bok behövs bara medan boken skrivs och sparas inte.

## Arbetsgång

1. **Plan.** En plan i `docs/<bok>/`, med personer, nivåplan och en rad per kapitel med innehåll och
   låsta repliker. Se `docs/hjalmar/hjalmar-plan.md` och `docs/lontano-2/plan.md`. Bygger boken på ett
   album i `karaoke-rigg/bibliotek/`, är låttexterna och `scen.json` facit, och kapitlen heter som låtarna.
2. **Pilot.** Skriv kapitel 1–3 och låt användaren läsa dem innan resten skrivs.
3. **Skript.** Skriv sidorna med `bok.py`. Lägg skriptet i scratchpad, inte i repot:

   ```python
   import sys; sys.path.insert(0, '/home/ola/italiano/tools/bok')
   from bok import Book, S, e, are, ere, irr, pp, IO, TU, LUI
   ```

   `Book.chapter(..., refrain=..., spotify=..., lat=...)` lägger låtsidan efter kapitlet, med länk till
   Spotify och Cantabile.

4. **Ordkontroll** medan du skriver: `python3 tools/bok/lexcheck.py public/data/storie/<bok>.json`.
   Varje ord måste ha en post i bokens ordlista eller i `letture.json`, och ingen post får vara oanvänd.
5. **Formatera och testa.** Kör `npx prettier --write public/data/storie/<bok>.json` och sedan `npm test`.
   I `src/app/core/story.spec.ts` läggs boken till i `describe.each`, med egna tester för det som är
   bokens eget, till exempel albumordning och nivåer.
6. **I appen.** Boken läggs till i `STORY_URLS` i `src/app/core/story-store.ts`.

## Fällor i kontrollen (`story-check.ts`)

- Under nivå 4 räknas _hjälpverb + ord på -ato/-uto/-ito/-ata…_ som passato prossimo:
  _è muto_, _è finita_, _è chiuso_, _è estate_. Skriv om meningen, till exempel _una lettera muta_
  eller _una sera d'estate_.
- Under nivå 5 flaggas ord som slutar som imperfetto (_-ava, -evo …_). Under nivå 6 flaggas futurum
  och konditionalis, och där ingår _vorrei_ och _potrei_.
- Emoji räknas som ett ord utan uppslag. Skriv ut dem med ord.
- Ordtaket per mening: nivå 1 = 8, 2 = 9, 3 = 11, 4–5 = 12, 6 = 14.

## Skriva om en bok som redan finns

Räkna upp `edition` i bokens JSON (saknas fältet räknas boken som utgåva 1). Vid nästa uppstart tas
då allt läsaren har läst, hört och tyckt om den äldre utgåvan bort. Sidorna får behålla sina id.
