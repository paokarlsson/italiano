import type { APIRequestContext, Locator, Page } from '@playwright/test';
import { BACKEND_HOST, expect, settle, type Shot } from './fixtures';

/* ----------------------------------------------------------------------------------------
 * Appens egna data, hämtad från samma sida som testerna körs mot. Den används för att svara
 * som en läsare som kan — rätt på korten och frågorna — utan att gissa.
 * ------------------------------------------------------------------------------------- */

interface Question {
  sv: string;
  options: string[];
  answer: number;
}
interface Letture {
  texts: { id: string; title: string; question: Question }[];
  lexicon: Record<string, { sv: string }>;
}
interface Story {
  id: string;
  chapters: { pages: { id: string; title: string; question: Question }[] }[];
}

const cache = new Map<string, Promise<unknown>>();
function getJson<T>(request: APIRequestContext, path: string): Promise<T> {
  if (!cache.has(path)) {
    cache.set(
      path,
      request.get(path).then(async (res) => {
        if (!res.ok()) throw new Error(`${path}: ${res.status()}`);
        return res.json();
      }),
    );
  }
  return cache.get(path) as Promise<T>;
}

export const letture = (request: APIRequestContext) =>
  getJson<Letture>(request, 'data/letture.json');

/**
 * Frågan till en text: grundkursen i `letture.json`, en boksida i `storie/<bok>.json`, och en
 * text som någon annan läsare har publicerat (`ai-…`) hos appens server.
 */
export async function questionFor(
  request: APIRequestContext,
  textId: string,
  origin: string,
): Promise<Question | null> {
  const course = (await letture(request)).texts.find((t) => t.id === textId);
  if (course) return course.question;
  if (textId.startsWith('ai-')) {
    const res = await request.get(
      `https://${BACKEND_HOST}/files/italiano/texts/${encodeURIComponent(textId)}`,
      { headers: { Origin: origin } },
    );
    return res.ok() ? (((await res.json()) as { question?: Question }).question ?? null) : null;
  }
  const book = textId.replace(/-\d+-\d+$/, '');
  if (book === textId) return null;
  const story = await getJson<Story>(request, `data/storie/${book}.json`).catch(() => null);
  const page = story?.chapters.flatMap((c) => c.pages).find((p) => p.id === textId);
  return page?.question ?? null;
}

/** Svenskan på ett kort som appen gör den: första betydelsen, utan parenteser. */
function cleanSv(sv: string): string {
  return sv
    .replace(/\s*\(.*?\)\s*/g, ' ')
    .split(/[,;]/)[0]
    .trim();
}

/* ----------------------------------------------------------------------------------------
 * Gester
 * ------------------------------------------------------------------------------------- */

/**
 * Ett svep med ett finger, inte med musen: pekhändelser via Chrome DevTools-protokollet, så
 * att webbläsaren gör det den gör på en telefon — rullar sidan om elementet släpper det
 * (`touch-action`), och skickar `pointercancel` när den tar över.
 */
export async function touchSwipe(
  page: Page,
  target: Locator,
  dx: number,
  dy: number,
): Promise<void> {
  await touchDrag(page, target, [{ dx, dy }]);
}

/**
 * Ett drag med fingret genom en eller flera punkter, räknade från elementets mitt.
 * `whileHeld` körs när fingret nått den första punkten och ligger kvar — för en bild av
 * kortet mitt i ett svep.
 */
export async function touchDrag(
  page: Page,
  target: Locator,
  points: { dx: number; dy: number }[],
  options: { steps?: number; whileHeld?: () => Promise<void> } = {},
): Promise<void> {
  const { steps = 12, whileHeld } = options;
  const box = await target.boundingBox();
  if (!box) throw new Error('Elementet syns inte — kan inte svepa');
  const x0 = box.x + box.width / 2;
  const y0 = box.y + box.height / 2;
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove', x: number, y: number) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: [{ x: Math.round(x), y: Math.round(y), id: 1 }],
    });

  await touch('touchStart', x0, y0);
  let from = { dx: 0, dy: 0 };
  for (const [n, to] of points.entries()) {
    for (let i = 1; i <= steps; i++) {
      await touch(
        'touchMove',
        x0 + from.dx + ((to.dx - from.dx) * i) / steps,
        y0 + from.dy + ((to.dy - from.dy) * i) / steps,
      );
      await page.waitForTimeout(16);
    }
    if (n === 0 && whileHeld) await whileHeld();
    from = to;
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

/* ----------------------------------------------------------------------------------------
 * Första mötet: korten
 * ------------------------------------------------------------------------------------- */

export type Persona = 'nyborjare' | 'kunnig';

const card = (page: Page) => page.locator('.sw-card');

/**
 * Svarar på korten tills «Piacere!» kommer. Nybörjaren svarar «Vet inte» på allt; den
 * kunniga svarar rätt på ord-korten efter appens egen ordlista och «Sant» på personkorten.
 * Returnerar korten som de visades, i ordning.
 */
/** Förbi välkomstsidan till korten, om den visas. */
export async function passWelcome(page: Page): Promise<void> {
  const go = page.getByRole('button', { name: /Kom igång/ });
  // Vänta tills sidan har ritat antingen välkomsten eller det första kortet.
  await expect(go.or(card(page))).toBeVisible();
  if (await go.isVisible()) await go.click();
  await expect(card(page)).toBeVisible();
}

/** Från början: välkomstsidan, sedan det första kortet. */
export async function toCards(page: Page): Promise<void> {
  await page.goto('./');
  await expect(page).toHaveURL(/\/ciao$/);
  await passWelcome(page);
}

export async function answerCards(page: Page, persona: Persona, shot?: Shot): Promise<string[]> {
  await passWelcome(page);
  const lexicon = persona === 'kunnig' ? (await letture(page.request)).lexicon : {};
  const seen: string[] = [];
  const done = page.getByRole('heading', { name: 'Piacere!' });
  for (let i = 0; i < 40 && !(await done.isVisible()); i++) {
    const label = (await card(page).getAttribute('aria-label')) ?? '';
    seen.push(label);
    let button = 'Vet inte';
    if (persona === 'kunnig') {
      const word = label.match(/^(.+?) = (.+)$/);
      if (word) {
        const entry = lexicon[word[1].toLowerCase()];
        button = entry && cleanSv(entry.sv) === word[2] ? 'Sant' : 'Falskt';
      } else {
        button = 'Sant';
      }
    }
    if (shot && i === 6) await shot('ett kort mitt i högen', { fullPage: false });
    await page.getByRole('button', { name: button, exact: true }).click();
    // Kortet flyger iväg i 230 ms innan nästa kommer.
    await expect
      .poll(async () => (await done.isVisible()) || (await card(page).getAttribute('aria-label')))
      .not.toBe(label);
  }
  await expect(done).toBeVisible();
  return seen;
}

/** Öppnar appen som en ny besökare och tar sig förbi korten, så som personen gör. */
export async function startAsNewReader(page: Page, persona: Persona = 'nyborjare'): Promise<void> {
  await page.goto('./');
  await expect(page).toHaveURL(/\/ciao$/);
  await answerCards(page, persona);
}

/** Startar och hoppar över korten med krysset, utan att svara på dem. */
export async function startAndSkipCards(page: Page): Promise<void> {
  await page.goto('./');
  await expect(page).toHaveURL(/\/ciao$/);
  await passWelcome(page);
  // Krysset kommer efter det första kortet, som säger «Jag vill lära mig italienska».
  await page.getByRole('button', { name: 'Sant', exact: true }).click();
  await page.getByRole('button', { name: 'Stäng' }).click();
  await expect(page).toHaveURL(/\/italiano\/$/);
}

/* ----------------------------------------------------------------------------------------
 * Läsa en text
 * ------------------------------------------------------------------------------------- */

export interface ReadOptions {
  /** Hur många ord som slås upp. */
  lookups?: number;
  /** Svara rätt eller fel på frågan om innehållet. */
  answer?: 'ratt' | 'fel';
  shot?: Shot;
  /** Prefix till bildernas namn, när samma test läser flera texter. */
  label?: string;
}

/** Läser texten som är öppen: slår upp ord, trycker «Jag har läst texten» och svarar på frågan. */
export async function readOpenText(page: Page, options: ReadOptions = {}): Promise<void> {
  const { lookups = 2, answer = 'ratt', shot, label = '' } = options;
  // Adressen först: annars kan id:t läsas medan sidan fortfarande byts.
  await expect(page).toHaveURL(/\/leggi\/[^/]+$/);
  const words = page.locator('.lt-w');
  await expect(words.first()).toBeVisible();
  const textId = decodeURIComponent(page.url().split('/leggi/')[1]?.split(/[?#]/)[0] ?? '');

  const count = await words.count();
  const n = Math.min(lookups, count);
  for (let i = 0; i < n; i++) {
    // Sprid uppslagen över texten.
    const word = words.nth(Math.floor((i * count) / n));
    await word.scrollIntoViewIfNeeded();
    // Ligger ordet under bladet gör läsaren som här: stänger bladet först.
    if (await underSheet(page, word)) {
      await page.locator('.lt-sheet').getByRole('button', { name: 'Stäng' }).click();
    }
    await word.click();
    await expect(page.locator('.lt-sheet .lt-g-main')).toBeVisible();
  }
  if (shot && lookups > 0) await shot(`${label}ett ord uppslaget`, { fullPage: false });

  // Början av knappens namn: den hette «Jag har läst» innan den blev «Jag har läst texten».
  await page.getByRole('button', { name: /^Jag har läst/ }).click();
  const choices = page.locator('#lt-q .opt');
  await expect(choices.first()).toBeVisible();
  if (shot) await shot(`${label}frågan om innehållet`, { fullPage: false });

  const question = await questionFor(page.request, textId, new URL(page.url()).origin);
  if (!question) throw new Error(`Hittar ingen fråga till «${textId}» i appens data`);
  const right = question.options[question.answer];
  const labels = (await choices.allInnerTexts()).map((s) => s.trim());
  const pick =
    answer === 'ratt'
      ? (labels.find((l) => l === right) ?? labels[0])
      : (labels.find((l) => l !== right) ?? labels[0]);
  await choices.filter({ hasText: pick }).first().click();
  await expect(page.locator('.lt-result')).toBeVisible();
  await settle(page);
}

/** Sant när elementet, så långt sidan går att rulla, ligger under uppslagsbladet. */
export async function underSheet(page: Page, target: Locator): Promise<boolean> {
  const sheet = page.locator('.lt-sheet');
  if (!(await sheet.isVisible())) return false;
  const [box, sheetBox] = await Promise.all([target.boundingBox(), sheet.boundingBox()]);
  return !!box && !!sheetBox && box.y + box.height > sheetBox.y;
}

/* ----------------------------------------------------------------------------------------
 * Navigering
 * ------------------------------------------------------------------------------------- */

/** Fliken längst ner: Läs, Öva eller Jag. */
export async function tab(page: Page, name: 'Läs' | 'Öva' | 'Jag'): Promise<void> {
  await page
    .getByRole('navigation', { name: 'Huvudmeny' })
    .getByRole('link', { name, exact: true })
    .click();
  await settle(page);
}
