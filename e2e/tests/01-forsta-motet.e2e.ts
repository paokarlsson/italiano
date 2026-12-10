import { expect, test } from './fixtures';
import {
  answerCards,
  readOpenText,
  startAndSkipCards,
  toCards,
  touchDrag,
  touchSwipe,
} from './helpers';

/**
 * Första mötet: korten som hittar nivån. En ny besökare hamnar här av sig själv; svaren ger
 * ett steg av sju och leder till den första texten.
 */
test.describe('Första mötet', () => {
  test('nybörjare svarar «Vet inte» på allt', async ({ page, shot }) => {
    await page.goto('./');
    await expect(page).toHaveURL(/\/ciao$/);
    await expect(page.getByRole('heading', { name: 'Benvenuto!' })).toBeVisible();
    await shot('välkomstsidan', { note: 'Det första en ny besökare ser.' });
    await page.getByRole('button', { name: /Kom igång/ }).click();
    await expect(page.getByRole('heading', { name: 'Ciao!' })).toBeVisible();
    await shot('första skärmen', { note: 'Korten, efter välkomstsidan.' });

    const cards = await answerCards(page, 'nyborjare', shot);
    expect(cards.length).toBeGreaterThan(4);
    await expect(page.getByText(/Steg 1 av 7/)).toBeVisible();
    await shot('piacere', { note: `Resultatet efter ${cards.length} kort.` });

    await page.getByRole('link', { name: /Börja läsa/ }).click();
    await expect(page).toHaveURL(/\/leggi\//);
    await shot('den första texten');
  });

  test('kunnig läsare svarar rätt på orden', async ({ page, shot }) => {
    await page.goto('./');
    const cards = await answerCards(page, 'kunnig');
    const level = Number(
      (await page.getByText(/Steg \d av 7/).innerText()).match(/Steg (\d)/)?.[1] ?? 0,
    );
    await shot('piacere för den som kan', {
      note: `Svarade rätt på ord-korten: steg ${level} efter ${cards.length} kort.`,
    });
    expect(level, 'den som svarar rätt ska börja högre än steg 1').toBeGreaterThan(1);
  });

  test('den kunnigas steg står kvar efter första texten', async ({ page, shot }) => {
    // Trappan börjar på steget korten gav, och en felfri första text sänker det inte. Förr
    // började alla med Maria, och den som placerats på steg 6 stod på steg 2 efter den.
    await page.goto('./');
    await answerCards(page, 'kunnig');
    const placed = Number(
      (await page.getByText(/Steg \d av 7/).innerText()).match(/Steg (\d)/)?.[1] ?? 0,
    );
    expect(placed).toBeGreaterThan(2);
    await page.getByRole('link', { name: /Börja läsa/ }).click();
    await expect(page.getByText(`Steg ${placed} · moment 1 av 3`)).toBeVisible();
    await readOpenText(page, { lookups: 0, answer: 'ratt' });
    await expect(page.locator('.lt-own')).toContainText('100');
    await page.getByRole('link', { name: 'Till startsidan' }).click();
    const chip = (await page.locator('.level-chip').innerText()).trim();
    await shot('startsidan efter en felfri första text', {
      note: `Placerad på steg ${placed}, märket säger nu «${chip}».`,
    });
    const now = Number(chip.match(/Steg (\d)/)?.[1] ?? 0);
    expect(now, 'en felfri text under nivån ska inte sänka nivån').toBeGreaterThanOrEqual(placed);
  });

  test('svep med fingret', async ({ page, shot }) => {
    await toCards(page);
    const card = page.locator('.sw-card');
    const labelOf = () => card.getAttribute('aria-label');
    const first = await labelOf();

    // Ett kort drag under tröskeln: kortet ska studsa tillbaka och ingenting hända.
    await touchSwipe(page, card, 50, 0);
    await page.waitForTimeout(300);
    expect(await labelOf()).toBe(first);

    // Förbi tröskeln: stämpeln syns medan fingret ligger kvar. Dras kortet sedan tillbaka
    // till mitten innan fingret släpps ska ingenting räknas.
    await touchDrag(
      page,
      card,
      [
        { dx: 120, dy: 8 },
        { dx: 0, dy: 0 },
      ],
      {
        whileHeld: () => shot('kortet dras åt höger', { fullPage: false }),
      },
    );
    await page.waitForTimeout(300);
    expect(await labelOf(), 'ett drag som släpps i mitten ska inte räknas').toBe(first);

    // Ett riktigt svep åt höger svarar «Sant».
    await touchSwipe(page, card, 180, 10);
    await expect.poll(labelOf).not.toBe(first);

    // Svep nedåt på ett ord-kort: «Vet inte».
    const second = await labelOf();
    await touchSwipe(page, card, 0, 200);
    await expect.poll(labelOf).not.toBe(second);
    await expect(page.getByRole('progressbar')).toBeVisible();
    await shot('ett ord-kort efter två svep', { fullPage: false });
  });

  test('personkortet förklarar varför appen frågar', async ({ page, shot }) => {
    await toCards(page);
    await page.getByRole('button', { name: 'Sant', exact: true }).click();
    // Var fjärde ord-kort kommer ett kort om personen.
    const why = page.getByRole('button', { name: 'Varför frågar appen?' });
    for (let i = 0; i < 8 && !(await why.isVisible()); i++) {
      const label = await page.locator('.sw-card').getAttribute('aria-label');
      await page.getByRole('button', { name: 'Vet inte', exact: true }).click();
      await expect.poll(() => page.locator('.sw-card').getAttribute('aria-label')).not.toBe(label);
    }
    await expect(why).toBeVisible();
    await shot('ett personkort', { fullPage: false });
    await why.click();
    await expect(why).toHaveAttribute('aria-expanded', 'true');
    await shot('varför frågar appen — utfälld', { fullPage: false });
  });

  test('hoppa över korten med krysset', async ({ page, shot }) => {
    await startAndSkipCards(page);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Huvudmeny' })).toBeVisible();
    await shot('startsidan utan kort', { note: 'Den som hoppar över korten.' });
  });
});
