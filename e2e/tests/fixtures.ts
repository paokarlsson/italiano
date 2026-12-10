import { test as base, expect, type Page, type TestInfo } from '@playwright/test';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { collectMetrics, type Metrics } from './metrics';

/**
 * Dit skärmdumparna och mätningarna skrivs, en mapp per enhet och test. `E2E_SHOTS_DIR`
 * pekar om dem, till exempel för att spara en körning mot den publicerade sidan bredvid en
 * mot ett lokalt bygge och jämföra dem (`npm run jamfor`).
 */
export const SHOTS_DIR = path.resolve(
  process.env['E2E_SHOTS_DIR'] ?? path.join(__dirname, '..', 'screenshots'),
);

/**
 * Appens server (Cloudflare-workern i `apps-backend`). Allt som kostar pengar eller ändrar
 * något åt alla går dit: Claude, ElevenLabs, Gemini, publicering och anmälningar. Budgeten
 * delas av alla läsare, så testerna får bara läsa därifrån.
 */
export const BACKEND_HOST = 'the-driver-voice.passanger-voice.workers.dev';

const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export interface Blocked {
  method: string;
  url: string;
  /** `skrivning` mot appens server, eller `tredjepart` — en annan värd än sidan och servern. */
  kind: 'skrivning' | 'tredjepart';
}

export interface Net {
  /** Det spärren stoppade, i ordning. */
  blocked: Blocked[];
  /** Läsningar från appens server som släpptes igenom. */
  reads: string[];
  /** Svar med status 400 eller mer, från vilken värd som helst. */
  httpErrors: { status: number; method: string; url: string; document: boolean }[];
  /** Fel och varningar i konsolen. */
  console: string[];
  /** Okontrollerade undantag i sidan. Ett sådant fäller testet. */
  pageErrors: string[];
}

export interface ShotOptions {
  /** Hela sidan också, inte bara det som syns. Förvalt sant. */
  fullPage?: boolean;
  /** En rad om vad bilden visar, för galleriet och analysen. */
  note?: string;
}

export type Shot = (name: string, options?: ShotOptions) => Promise<void>;

/** Det som skrivs bredvid varje skärmdump. */
export interface ShotRecord {
  project: string;
  test: string;
  file: string;
  step: number;
  at: string;
  name: string;
  note?: string;
  url: string;
  title: string;
  viewport: { width: number; height: number };
  image: string;
  fullImage?: string;
  /** Sant när spärren stoppat ett skrivande anrop innan bilden togs: då kan bilden visa ett
   *  fel som testet orsakat, inte något en läsare skulle se. */
  artifact: boolean;
  blocked: Blocked[];
  consoleSinceLast: string[];
  httpErrorsSinceLast: Net['httpErrors'];
  metrics: Metrics;
  aria: string;
}

export const test = base.extend<{ net: Net; shot: Shot }>({
  net: [
    async ({ context, baseURL }, use, testInfo) => {
      const appHost = new URL(baseURL!).host;
      const net: Net = { blocked: [], reads: [], httpErrors: [], console: [], pageErrors: [] };

      // Allt som inte är sidan själv går genom spärren.
      await context.route(
        (url) => url.host !== appHost,
        async (route) => {
          const request = route.request();
          const url = new URL(request.url());
          const method = request.method();
          if (url.host === BACKEND_HOST && READ_METHODS.has(method)) {
            net.reads.push(`${method} ${url.pathname}`);
            return route.continue();
          }
          net.blocked.push({
            method,
            url: request.url(),
            kind: url.host === BACKEND_HOST ? 'skrivning' : 'tredjepart',
          });
          return route.abort('blockedbyclient');
        },
      );

      context.on('response', (response) => {
        if (response.status() < 400) return;
        const request = response.request();
        net.httpErrors.push({
          status: response.status(),
          method: request.method(),
          url: response.url(),
          document: request.resourceType() === 'document',
        });
      });

      const watch = (page: Page) => {
        page.on('console', (msg) => {
          if (msg.type() === 'error' || msg.type() === 'warning') {
            // Spärren mot service workern är testets egen — inte appens.
            if (/Service Worker registration blocked/.test(msg.text())) return;
            net.console.push(`${msg.type()}: ${msg.text()}`);
          }
        });
        page.on('pageerror', (error) => net.pageErrors.push(error.message));
      };
      context.pages().forEach(watch);
      context.on('page', watch);

      await use(net);

      const writes = net.blocked.filter((b) => b.kind === 'skrivning');
      for (const b of writes) {
        testInfo.annotations.push({ type: 'spärrat anrop', description: `${b.method} ${b.url}` });
      }
      await testInfo.attach('natverk.json', {
        body: JSON.stringify(net, null, 2),
        contentType: 'application/json',
      });
      expect(net.pageErrors, 'okontrollerade fel i sidan').toEqual([]);
    },
    { auto: true },
  ],

  shot: async ({ page, net }, use, testInfo) => {
    let step = 0;
    let consoleSeen = 0;
    let httpSeen = 0;
    // Bara det här testets mapp töms: körs ett enda test ligger de andras bilder kvar.
    const dir = path.join(SHOTS_DIR, testInfo.project.name, testDir(testInfo));
    await rm(dir, { recursive: true, force: true });
    await mkdir(dir, { recursive: true });

    await use(async (name, options = {}) => {
      step += 1;
      const base = `${String(step).padStart(2, '0')}-${slug(name)}`;
      await settle(page);

      const image = `${base}.png`;
      await page.screenshot({ path: path.join(dir, image), animations: 'disabled', caret: 'hide' });
      let fullImage: string | undefined;
      if (options.fullPage !== false) {
        fullImage = `${base}-hel.png`;
        await page.screenshot({
          path: path.join(dir, fullImage),
          fullPage: true,
          animations: 'disabled',
          caret: 'hide',
        });
      }

      const metrics = await page.evaluate(collectMetrics);
      const aria = await page
        .locator('body')
        .ariaSnapshot({ timeout: 5_000 })
        .catch(() => '');
      const record: ShotRecord = {
        project: testInfo.project.name,
        test: testInfo.title,
        file: path.basename(testInfo.file),
        step,
        at: new Date().toISOString(),
        name,
        note: options.note,
        url: page.url(),
        title: await page.title(),
        viewport: page.viewportSize() ?? { width: 0, height: 0 },
        image,
        fullImage,
        artifact: net.blocked.some((b) => b.kind === 'skrivning'),
        blocked: [...net.blocked],
        consoleSinceLast: net.console.slice(consoleSeen),
        httpErrorsSinceLast: net.httpErrors.slice(httpSeen),
        metrics,
        aria,
      };
      consoleSeen = net.console.length;
      httpSeen = net.httpErrors.length;
      await writeFile(path.join(dir, `${base}.json`), JSON.stringify(record, null, 2));
      await testInfo.attach(name, { path: path.join(dir, image), contentType: 'image/png' });
    });
  },
});

export { expect };

/** Väntar tills sidan har landat: nätet tyst, typsnitten laddade, animationer klara. */
export async function settle(page: Page): Promise<void> {
  await page.waitForLoadState('domcontentloaded');
  await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => undefined);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  // Bladet glider upp och kort flyger iväg på ett par hundra millisekunder.
  await page.waitForTimeout(400);
}

function testDir(info: TestInfo): string {
  const file = path.basename(info.file).replace(/\.e2e\.ts$/, '');
  return `${file}--${slug(info.title)}`;
}

/** «Läs en hel bok» → «las-en-hel-bok»: säkra filnamn på alla system. */
export function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[åä]/g, 'a')
    .replace(/ö/g, 'o')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
}
