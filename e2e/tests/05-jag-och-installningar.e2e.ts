import { expect, test } from './fixtures';
import { readOpenText, startAsNewReader, tab } from './helpers';

/**
 * Fliken Jag och det som nås därifrån. Här trycks bara på sådant som visar något: inga
 * beställningar, ingen inloggning, ingen export och ingen nollställning.
 */
test.describe('Jag och inställningarna', () => {
  test('Jag efter en läst text', async ({ page, shot }) => {
    await startAsNewReader(page);
    await page.getByRole('link', { name: /Börja läsa/ }).click();
    await readOpenText(page, { lookups: 3, answer: 'ratt' });
    await page.getByRole('link', { name: 'Till startsidan' }).click();

    await tab(page, 'Jag');
    await expect(page.getByRole('heading', { name: 'Jag', level: 1 })).toBeVisible();
    await shot('fliken jag', { note: 'En text läst, tre ord uppslagna.' });

    // Nivåmärket uppe till höger på startsidan leder också hit.
    await tab(page, 'Läs');
    await page.locator('.level-chip').click();
    await expect(page).toHaveURL(/\/jag$/);
  });

  test('inställningarna med raderna utfällda', async ({ page, shot }) => {
    await startAsNewReader(page);
    await page.goto('./');
    await tab(page, 'Jag');
    await page.getByRole('link', { name: /Inställningar/ }).click();
    await expect(page).toHaveURL(/\/installningar/);
    await shot('inställningar');

    const rows = page.locator('details:has(> summary)');
    const n = await rows.count();
    for (let i = 0; i < n; i++) {
      const summary = rows.nth(i).locator('> summary');
      if (await summary.isVisible()) await summary.click();
    }
    await shot('inställningar — alla rader utfällda', {
      note: 'Google Drive, ljudet och export utfällda; inget av dem används.',
    });
  });

  test('en länk till en rad öppnar just den raden', async ({ page, shot }) => {
    await startAsNewReader(page);
    // Som README lovar: /installningar#export (och #google, #ljudfiler) öppnar rätt rad.
    await page.goto('installningar#export');
    await expect(page.locator('details#export')).toHaveAttribute('open', '');
    await expect(page.locator('details#google')).not.toHaveAttribute('open', '');
    await page.locator('details#export').scrollIntoViewIfNeeded();
    await shot('inställningar#export', { fullPage: false });
  });

  test('bibliotek och fler texter', async ({ page, shot }) => {
    await startAsNewReader(page);
    await page.goto('./');
    await tab(page, 'Jag');
    await page.getByRole('link', { name: /Bibliotek/ }).click();
    await expect(page).toHaveURL(/\/bibliotek$/);
    await shot('bibliotek', { note: 'Delat, ljud och omslag. Ingenting beställs.' });

    // Fler texter ligger under Inställningar, inte i bokhyllan.
    await page.getByRole('button', { name: 'Tillbaka' }).click();
    await page.getByRole('link', { name: /Inställningar/ }).click();
    const more = page.getByRole('link', { name: /Fler texter/ });
    // Före flytten låg Fler texter i bokhyllan; då går testet dit direkt.
    if (await more.isVisible()) await more.click();
    else await page.goto('testi');
    await expect(page).toHaveURL(/\/testi/);
    await shot('fler texter', {
      note: 'Formulären för ny text, ny bok och egen text — inget skickas.',
    });
  });

  test('vad lämnar webbläsaren, och integritetssidan', async ({ page, shot }) => {
    await startAsNewReader(page);
    // Rutan står under Jag; startsidan har bara en länk till integritetssidan. Förr stod
    // rutan längst ner på startsidan.
    await page.goto('./');
    await expect(page.locator('.book').first()).toBeVisible();
    const link = page.getByRole('link', { name: 'Om appen och integritet' });
    if (await link.count()) {
      await expect(link).toHaveAttribute('href', 'integritet.html');
      await page.goto('jag');
    }
    const privacy = page.locator('.privacy-note details, .home-privacy details');
    await privacy.locator('summary').click();
    await privacy.scrollIntoViewIfNeeded();
    await shot('jag — vad lämnar webbläsaren', { fullPage: false });

    const response = await page.goto('integritet.html');
    expect(response?.status()).toBe(200);
    await shot('integritet.html');
  });
});
