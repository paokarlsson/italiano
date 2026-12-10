import type { Page } from '@playwright/test';
import { BACKEND_HOST, expect, settle, test } from './fixtures';
import { startAndSkipCards, startAsNewReader, tab } from './helpers';

/**
 * Det runt omkring: att en ny besökare inte kostar något, att adresser går att dela och
 * ladda om, att okända adresser landar rätt, att appen klarar sig utan sin server och att den
 * går att installera.
 */
test.describe('Adresser, server och installation', () => {
  test('en ny besökare gör inga skrivande anrop', async ({ page, net }) => {
    await startAsNewReader(page);
    await page.goto('./');
    // Påfyllning och omslag sätter i gång när allt är inläst — ge dem tid.
    await page.waitForTimeout(8_000);
    const writes = net.blocked.filter((b) => b.kind === 'skrivning');
    test.info().annotations.push({
      type: 'läsningar från servern',
      description: `${net.reads.length} st: ${[...new Set(net.reads)].slice(0, 12).join(', ')}`,
    });
    expect(
      writes,
      'en ny besökare ska inte beställa något av Claude, ElevenLabs eller Gemini',
    ).toEqual([]);
  });

  const deepLinks = ['ova', 'jag', 'leggi/maria', 'fine/valigia-blu', 'installningar', 'bibliotek'];

  test('djuplänkar och omladdning', async ({ page, shot }) => {
    await startAndSkipCards(page);
    const statuses: string[] = [];
    for (const link of deepLinks) {
      const response = await page.goto(link);
      statuses.push(`${link}: HTTP ${response?.status()}`);
      // Appen ska ta sig fram ändå — routern tar över i 404-sidan.
      await expect(page).toHaveURL(new RegExp(`/${link}$`));
      await expect(page.locator('app-root')).not.toBeEmpty();
      if (link === 'leggi/maria') await shot('djuplänk till en text', { fullPage: false });
    }
    test.info().annotations.push({ type: 'statuskoder', description: statuses.join(' · ') });

    // Omladdning mitt i en text.
    await page.goto('leggi/maria');
    await page.reload();
    await expect(page.locator('.lt-w').first()).toBeVisible();
  });

  test('okända adresser landar på startsidan', async ({ page, shot }) => {
    await startAndSkipCards(page);
    for (const link of ['leggi/finns-inte', 'deck/finns-inte', 'canzone/finns-inte', 'nonsens']) {
      await page.goto(link);
      await expect(page, `${link} ska leda till startsidan`).toHaveURL(/\/italiano\/$/);
    }
    // Bokens sida har ingen vakt: en okänd bok visar …
    await page.goto('fine/finns-inte');
    await settle(page);
    await shot('okänd bok', { note: '/fine/finns-inte — sidan har ingen vakt som de andra.' });
  });

  test('tillbaka-knapparna', async ({ page }) => {
    await startAndSkipCards(page);
    await tab(page, 'Öva');
    await tab(page, 'Jag');
    await page.goBack();
    await expect(page).toHaveURL(/\/ova$/);

    // Topbarens pil från en text går tillbaka dit läsaren kom ifrån.
    await tab(page, 'Läs');
    await page.getByRole('button', { name: /Läs →/ }).click();
    await expect(page).toHaveURL(/\/leggi\//);
    await page.getByRole('button', { name: 'Tillbaka' }).click();
    await expect(page).toHaveURL(/\/italiano\/$/);
  });

  test('utan appens server', async ({ page, shot }) => {
    // Allt till servern faller, också läsningarna — som när workern ligger nere.
    await page.route(
      (url) => url.host === BACKEND_HOST,
      (route) => route.abort('connectionfailed'),
    );
    await startAsNewReader(page);
    await page.goto('./');
    await page.waitForTimeout(2_000);
    await shot('startsidan utan server', { note: 'Workern svarar inte alls.' });
    await page.goto('bibliotek');
    await shot('bibliotek utan server');
    await page.goto('testi');
    await shot('fler texter utan server');
  });

  test('installerbar: manifest, ikoner och service worker', async ({ page, request }) => {
    await page.goto('./');
    const manifestHref = await page.locator('link[rel=manifest]').getAttribute('href');
    expect(manifestHref).toBeTruthy();
    const manifest = await (await request.get(manifestHref!)).json();
    expect(manifest.name).toBeTruthy();
    expect(manifest.icons.length).toBeGreaterThan(0);
    for (const icon of manifest.icons as { src: string }[]) {
      const res = await request.get(icon.src);
      expect(res.status(), icon.src).toBe(200);
    }
    expect((await request.get('sw.js')).status()).toBe(200);
    await expect(page.locator('meta[name=viewport]')).toHaveAttribute(
      'content',
      /width=device-width/,
    );
    await expect(page.locator('meta[name=theme-color]')).toHaveAttribute('content', /#/);
  });
});

test.describe('Utan nät', () => {
  // Här släpps service workern in: det är den som gör att appen startar utan nät.
  test.use({ serviceWorkers: 'allow' });

  /** Första besöket med nät: korten och startsidan, tills service workern styr sidan. */
  async function visitOnline(page: Page): Promise<void> {
    await startAndSkipCards(page);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    // Förcachen fylls när workern installeras; ladda om en gång så att sidan styrs av den.
    await page.reload();
    await settle(page);
  }

  test('startsidan startar offline efter ett första besök', async ({ page, context, shot }) => {
    await visitOnline(page);
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByRole('navigation', { name: 'Huvudmeny' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Läs →/ })).toBeVisible();
    await shot('startsidan offline');
    await context.setOffline(false);
  });

  test('en flik som inte öppnats med nät går att öppna offline', async ({
    page,
    context,
    net,
    shot,
  }) => {
    // Öva-sidans kod laddas först när fliken öppnas. Vid publiceringen skrivs byggets alla
    // filer in i service workerns förcache (scripts/sw-precache.mjs), så fliken går att
    // öppna offline fast den aldrig öppnats med nät. Mot ett bygge utan det steget faller
    // testet.
    await visitOnline(page);
    await context.setOffline(true);
    await page.reload();
    await page
      .getByRole('navigation', { name: 'Huvudmeny' })
      .getByRole('link', { name: 'Öva', exact: true })
      .click();
    await page.waitForTimeout(1_500);
    await shot('trycket på öva offline', { note: 'Öva öppnas från förcachen.' });
    test.info().annotations.push({
      type: 'konsolen offline',
      description: net.console.slice(-3).join(' | ') || '(tom)',
    });
    // Fortfarande offline: sidan ska stå där utan nät.
    await expect(page).toHaveURL(/\/ova$/, { timeout: 2_000 });
    await expect(page.getByRole('heading', { name: 'Öva', level: 1 })).toBeVisible({
      timeout: 2_000,
    });
    await context.setOffline(false);
  });
});
