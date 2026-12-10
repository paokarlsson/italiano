import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { readOpenText, startAsNewReader } from './helpers';

/** Bokhyllan på startsidan → bokens sida. Väljer boken på länken, inte på titeln. */
async function openBookFromShelf(page: Page, bookId: string): Promise<void> {
  const book = page.locator(`a.book[href$="/fine/${bookId}"]`);
  await book.scrollIntoViewIfNeeded();
  await book.click();
  await expect(page).toHaveURL(new RegExp(`/fine/${bookId}$`));
}

/** Knappen som leder vidare efter en boksida: nästa sida, låten eller bokens slut. */
const onward = (page: Page) => page.locator('.result-btns .cta.gold').first();

/** Trycker på den och väntar tills adressen faktiskt bytts. */
async function goOn(page: Page): Promise<void> {
  const before = page.url();
  await onward(page).click();
  await page.waitForURL((url) => url.href !== before);
}

/** Följetongerna: bokhyllan, bokens sida, läsningen sida för sida, låtarna och «Fine.». */
test.describe('Böckerna', () => {
  test('en oläst bok från bokhyllan', async ({ page, shot }) => {
    await startAsNewReader(page);
    await page.goto('./');
    await shot('startsidan med bokhyllan', { note: 'Steg 1, ingenting läst.' });

    await page
      .locator('.shelf')
      .first()
      .evaluate((el) => el.scrollBy({ left: 600 }));
    await shot('bokhyllan rullad åt sidan', { fullPage: false });

    await openBookFromShelf(page, 'valigia-blu');
    await expect(page.getByText(/Oläst · 7 sidor/)).toBeVisible();
    await shot('bokens sida — oläst');

    await page.getByRole('button', { name: /Läs första sidan/ }).click();
    await expect(page).toHaveURL(/\/leggi\/valigia-blu-/);
    await shot('bokens första sida');
  });

  test('en hel bok till «Fine.»', async ({ page, shot }) => {
    await startAsNewReader(page);
    await page.goto('./');
    await openBookFromShelf(page, 'valigia-blu');
    await page.getByRole('button', { name: /Läs första sidan/ }).click();
    await expect(page).toHaveURL(/\/leggi\//);

    for (let n = 1; n <= 12 && !/\/fine\//.test(page.url()); n++) {
      await readOpenText(page, { lookups: 1, answer: 'ratt' });
      if (n === 1) await shot('resultatet efter en boksida', { fullPage: false });
      const label = (await onward(page).innerText()).trim();
      if (/Fine/.test(label)) await shot('sista sidan läst');
      await goOn(page);
    }
    await expect(page).toHaveURL(/\/fine\/valigia-blu$/);
    await expect(page.getByText('Fine.', { exact: true })).toBeVisible();
    await shot('fine — bokens baksida');

    await page.getByRole('button', { name: '4 av 5' }).click();
    await page.getByRole('textbox', { name: 'Vad tyckte du?' }).fill('Kort och lagom svår.');
    await page.getByRole('textbox', { name: 'Vad tyckte du?' }).blur();
    await shot('fine — med omdöme', { fullPage: false });

    await page.getByText('Alla sidor').click();
    await shot('fine — alla sidor utfällda');
  });

  test('ett kapitel som slutar med en låt', async ({ page, shot }) => {
    await startAsNewReader(page);
    await page.goto('./');
    await openBookFromShelf(page, 'hjalmar');
    await shot('bokens sida — med låtar');
    await page.getByRole('button', { name: /Läs första sidan/ }).click();
    await expect(page).toHaveURL(/\/leggi\//);

    for (let n = 1; n <= 6 && !/\/canzone\//.test(page.url()); n++) {
      await readOpenText(page, { lookups: 1, answer: 'ratt' });
      await goOn(page);
    }
    await expect(page).toHaveURL(/\/canzone\//);
    await expect(page.locator('.song-lines')).toBeVisible();
    await shot('låten efter kapitlet', { note: 'Refrängen på italienska och svenska.' });
  });
});
