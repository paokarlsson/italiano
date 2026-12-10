import { expect, test } from './fixtures';
import { readOpenText, startAsNewReader, touchSwipe, underSheet } from './helpers';

/**
 * Leggi: läsa en text, slå upp ord i bladet nertill, svara på frågan och se hur stor del
 * som lästes på egen hand. Sedan det som följer av uppslagen: Ripasso.
 */
test.describe('Läsa', () => {
  test('den första texten, rätt svar, sedan Ripasso', async ({ page, shot }) => {
    await startAsNewReader(page);
    await page.getByRole('link', { name: /Börja läsa/ }).click();
    await expect(page.getByText('Tryck på ett ord du inte förstår')).toBeVisible();
    await shot('texten innan något är uppslaget', {
      note: 'Tipset i bladet nertill står kvar tills den första texten är läst.',
    });

    await page.getByRole('button', { name: 'Färga orden' }).click();
    await expect(page.getByRole('button', { name: 'Färga orden' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await shot('färga orden', { note: 'Orden färgade efter pelare, med en förklaring överst.' });
    await page.getByRole('button', { name: 'Färga orden' }).click();

    await readOpenText(page, { lookups: 3, answer: 'ratt', shot });
    await expect(page.locator('.lt-own')).toBeVisible();
    await shot('resultatet efter rätt svar');

    await page.getByRole('button', { name: 'Läs igen med svenskan' }).click();
    await expect(page.locator('.lt-sv').first()).toBeVisible();
    await shot('texten igen med svenskan');

    await page.getByRole('link', { name: 'Till startsidan' }).click();
    const ripasso = page.getByRole('link', { name: /Ripasso/ });
    await expect(ripasso).toBeVisible();
    await shot('startsidan efter första texten', {
      note: 'Ripasso dyker upp när ord är uppslagna.',
    });

    await ripasso.click();
    await expect(page).toHaveURL(/\/ripasso$/);
    await shot('ripasso — första frågan', { fullPage: false });
    // Svara på alla frågorna: första alternativet, så blir det både rätt och fel.
    const finished = page.getByRole('button', { name: 'Klart för nu' });
    for (let i = 0; i < 8; i++) {
      // Bara ett alternativ som går att trycka på: den besvarade frågans knappar står kvar
      // ett ögonblick efter «Klar →», och är de sista som syns innan resultatet.
      const answer = page.locator('.qwrap').locator('.opt:enabled, .tf:enabled').first();
      await expect(answer.or(finished)).toBeVisible();
      if (await finished.isVisible()) break;
      await answer.click();
      if (i === 0) await shot('ripasso — facit', { fullPage: false });
      await page.getByRole('button', { name: /^(Nästa|Klar) →$/ }).click();
    }
    await expect(finished).toBeVisible();
    await shot('ripasso — klart');
  });

  test('sista raden går att nå med bladet öppet', async ({ page, shot }) => {
    // Luften under texten följer bladets höjd. Förr var den fast (150 px) och sista raden
    // låg kvar under bladet på iPhone SE-storleken.
    await startAsNewReader(page);
    await page.getByRole('link', { name: /Börja läsa/ }).click();
    const words = page.locator('.lt-w');
    // Ett ord med anteckning, ljudknappar och Perché — bladet blir så högt det blir.
    await words.nth(1).click();
    await expect(page.locator('.lt-sheet .lt-g-main')).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(300);
    const last = words.last();
    const covered = await underSheet(page, last);
    await shot('längst ned med bladet öppet', {
      fullPage: false,
      note: covered
        ? 'Sista raden ligger under bladet och går inte att rulla fram.'
        : 'Sista raden syns ovanför bladet.',
    });
    expect(covered, 'sista ordet ska gå att trycka på utan att stänga bladet').toBe(false);
  });

  test('fel svar lägger svenskan under raderna', async ({ page, shot }) => {
    await startAsNewReader(page);
    await page.getByRole('link', { name: /Börja läsa/ }).click();
    await readOpenText(page, { lookups: 1, answer: 'fel' });
    await expect(page.getByText(/Inte riktigt/)).toBeVisible();
    await expect(page.locator('.lt-sv').first()).toBeVisible();
    await shot('resultatet efter fel svar');
  });

  test('svep åt vänster över texten betyder «Jag har läst»', async ({ page, shot }) => {
    await startAsNewReader(page);
    await page.getByRole('link', { name: /Börja läsa/ }).click();
    const text = page.locator('#lt-text');
    await expect(text).toBeVisible();
    await touchSwipe(page, text, -160, 0);
    await expect(page.locator('#lt-q .opt').first()).toBeVisible();
    await shot('frågan efter ett svep', { fullPage: false });
  });

  test('tre texter i rad, nästa text från resultatet', async ({ page, shot }) => {
    await startAsNewReader(page);
    await page.getByRole('link', { name: /Börja läsa/ }).click();
    for (let n = 1; n <= 3; n++) {
      await readOpenText(page, { lookups: n === 1 ? 0 : 2, answer: 'ratt' });
      if (n === 3) await shot('resultatet efter tredje texten');
      if (n < 3) await page.getByRole('button', { name: /Nästa text/ }).click();
    }
    await page.getByRole('link', { name: 'Till startsidan' }).click();
    await shot('startsidan efter tre texter', {
      note: 'Grundkursen fortsätter, nivån kan ha flyttats.',
    });

    // Trappan i bokhyllan öppnar en egen sida med stegen och momenten. Förr fällde den
    // (och Grundkursen före den) ut prickarna på startsidan.
    await expect(page.locator('.book').first()).toBeVisible();
    const trappan = page.getByRole('link', { name: /Trappan/ });
    if (await trappan.count()) {
      await trappan.first().click();
      await expect(page).toHaveURL(/\/trappan$/);
    } else {
      await page.getByRole('button', { name: /Trappan|Grundkursen/ }).click();
    }
    await expect(page.locator('.read-dot').first()).toBeVisible();
    await shot('trappan', { fullPage: false });
  });

  test('tung läsare slår upp nästan allt', async ({ page, shot, net }) => {
    test.info().annotations.push({
      type: 'syfte',
      description:
        'Två tunga texter i rad kan få grundkursen att vila och påfyllningen att beställa texter av Claude. Spärren stoppar beställningen; bilderna efter den är märkta.',
    });
    await startAsNewReader(page);
    await page.getByRole('link', { name: /Börja läsa/ }).click();
    for (let n = 1; n <= 3; n++) {
      await readOpenText(page, { lookups: 40, answer: 'ratt' });
      await shot(`resultatet efter tung text ${n}`, { fullPage: false });
      const next = page.getByRole('button', { name: /Nästa text/ });
      // Med reserven på två texter kan nästa text fortfarande skrivas (knappen är då avstängd).
      if (n === 3 || !(await next.isVisible()) || !(await next.isEnabled())) break;
      await next.click();
    }
    await page.getByRole('link', { name: 'Till startsidan' }).click();
    await page.waitForTimeout(3_000);
    await shot('startsidan efter tunga texter', {
      note: `Spärrade skrivningar hittills: ${net.blocked.filter((b) => b.kind === 'skrivning').length}.`,
    });
  });
});
