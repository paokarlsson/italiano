import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { startAndSkipCards, tab } from './helpers';

/** Svarar på frågan som visas, vilken sort den än är. Ger tillbaka sorten. */
async function answerQuestion(page: Page): Promise<'mc' | 'tf' | 'match'> {
  const stage = page.locator('.qwrap');
  // Vänta in frågan: rundan laddas, och nästa fråga ritas först efter «Nästa».
  await expect(
    stage.locator('.chip:not(.matched), .tf:not([disabled]), .opt:not([disabled])').first(),
  ).toBeVisible();
  if (await stage.locator('.chip').first().isVisible()) {
    // Para ihop: prova vänsterkolumnens ord mot högerkolumnens tills alla sitter.
    const left = stage.locator('.mcol').nth(0).locator('.chip');
    const right = stage.locator('.mcol').nth(1).locator('.chip');
    const n = await left.count();
    for (let i = 0; i < n; i++) {
      const l = left.nth(i);
      for (let j = 0; j < n && !(await l.evaluate((el) => el.classList.contains('matched'))); j++) {
        const r = right.nth(j);
        if (await r.evaluate((el) => el.classList.contains('matched'))) continue;
        await l.click();
        await r.click();
        // Fel par skakar en stund innan nästa försök.
        await page.waitForTimeout(450);
      }
    }
    return 'match';
  }
  if (await stage.locator('.tf').first().isVisible()) {
    await stage.locator('.tf').first().click();
    return 'tf';
  }
  await stage.locator('.opt').first().click();
  return 'mc';
}

/** Gymmet: välja ett mazzo, en runda med alla tre frågesorterna, och resultatet. */
test.describe('Öva', () => {
  test('en runda från fliken Öva till resultatet', async ({ page, shot }) => {
    await startAndSkipCards(page);
    await tab(page, 'Öva');
    await expect(page.getByRole('heading', { name: 'Öva', level: 1 })).toBeVisible();
    await shot('fliken öva');

    // Fäll ut det första området och öppna dess första mazzo.
    const pillar = page.locator('details.pillar-block').first();
    await pillar.locator('summary').click();
    await expect(pillar.locator('.tile').first()).toBeVisible();
    await shot('ett område utfällt', { fullPage: false });
    await pillar.locator('.tile').first().click();
    await expect(page).toHaveURL(/\/deck\/[^/]+$/);
    await shot('mazzots intro');

    // Den kortaste rundan.
    await page.locator('.seg button').first().click();
    await page.getByRole('button', { name: /Börja öva/ }).click();
    await expect(page).toHaveURL(/\/quiz$/);
    await shot('första frågan', { fullPage: false });

    const kinds = new Set<string>();
    for (let i = 0; i < 30; i++) {
      kinds.add(await answerQuestion(page));
      const next = page.getByRole('button', { name: /^(Nästa|Se resultat) →$/ });
      await expect(next).toBeVisible();
      if (i === 0) await shot('facit på första frågan', { fullPage: false });
      const last = (await next.innerText()).includes('Se resultat');
      await next.click();
      if (last) break;
    }
    await expect(page).toHaveURL(/\/result$/);
    await shot('resultatet', { note: `Frågesorter i rundan: ${[...kinds].join(', ')}.` });

    // Tillbaka från resultatet går till Öva, inte in i rundan igen.
    await page.getByRole('button', { name: 'Tillbaka' }).click();
    await expect(page).toHaveURL(/\/ova$/);
  });

  test('para ihop-frågor', async ({ page, shot }) => {
    await startAndSkipCards(page);
    await tab(page, 'Öva');
    // Leta upp ett mazzo med para ihop i någon av rundans första frågor.
    const pillars = page.locator('details.pillar-block');
    await pillars.first().locator('summary').click();
    await pillars.first().locator('.tile').first().click();
    await page.locator('.seg button').last().click();
    await page.getByRole('button', { name: /Börja öva/ }).click();
    const unanswered = page
      .locator('.qwrap')
      .locator('.chip:not(.matched), .tf:not([disabled]), .opt:not([disabled])');
    for (let i = 0; i < 12; i++) {
      await expect(unanswered.first()).toBeVisible();
      if (await page.locator('.qwrap .chip:not(.matched)').first().isVisible()) {
        await shot('para ihop', { fullPage: false });
        await page.locator('.qwrap .mcol').nth(0).locator('.chip').first().click();
        await shot('para ihop — ett ord valt', { fullPage: false });
        return;
      }
      await answerQuestion(page);
      await page.getByRole('button', { name: /^(Nästa|Se resultat) →$/ }).click();
    }
    test.info().annotations.push({
      type: 'obs',
      description: 'Ingen para ihop-fråga bland de första tolv',
    });
  });
});
