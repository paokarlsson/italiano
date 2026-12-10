import type { FullConfig } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { SHOTS_DIR } from './fixtures';

/**
 * Före körningen: skriver ned vilken version av sidan som testas — namnet på `main-*.js` byts
 * vid varje bygge. Varje test tömmer sin egen mapp; `npm run rensa` tar bort allt.
 */
export default async function globalSetup(config: FullConfig): Promise<void> {
  const baseURL = config.projects[0]?.use.baseURL ?? '';
  await mkdir(SHOTS_DIR, { recursive: true });

  let build = 'okänd';
  try {
    const html = await (await fetch(baseURL)).text();
    build = html.match(/main-[\w-]+\.js/)?.[0] ?? build;
  } catch {
    /* sidan svarar inte — testerna säger det själva */
  }
  const info = {
    baseURL,
    build,
    started: new Date().toISOString(),
    projects: config.projects.map((p) => p.name),
  };
  await writeFile(path.join(SHOTS_DIR, 'korning.json'), JSON.stringify(info, null, 2));
}
