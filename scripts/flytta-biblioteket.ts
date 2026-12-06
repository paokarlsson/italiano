/**
 * Engångsflytt: det som ligger i Drive-biblioteket (pack-*.itpk) läggs på appens server, där
 * det delade numera finns. Klippen hamnar i ljudlagret, omslagen under `covers`, texterna
 * under `texts` och böckerna under `books`.
 *
 * Allt skickas genom workern, precis som appen skulle skicka det, så att nycklarna i R2 blir
 * desamma som när appen frågar. Det som redan finns där rörs inte — workern skriver allt
 * delat bara en gång — så skriptet går att köra om.
 *
 *   npm run flytta -- --mapp /tmp/paket            hämtar och redovisar, skickar inget
 *   npm run flytta -- --mapp /tmp/paket --skicka   skickar också
 *
 * Paketen sparas i mappen och hämtas inte igen nästa gång.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePack, Pack, packNumber } from '../src/app/core/audio-pack';
import { BACKEND_URL } from '../src/app/core/backend';
import { CLOUD } from '../src/app/core/cloud.config';
import { readable, readableBook } from '../src/app/core/shared-check';
import { StoryData, UserText } from '../src/app/models/leggi.models';

/** Sidans adress: workern svarar bara den, och Drive-nyckeln är låst till den. */
const SITE = 'https://paokarlsson.github.io';
const APP = 'italiano';
/** Samma format som appen ber om (voice.service.ts) — det ingår i klippets nyckel. */
const FORMAT = 'mp3_44100_64';
/** Under workerns gräns på 300 uppladdningar i minuten. */
const PAUSE_MS = 250;

const args = process.argv.slice(2);
const dir = args[args.indexOf('--mapp') + 1];
const send = args.includes('--skicka');
if (!args.includes('--mapp') || !dir) {
  console.error('Ange en mapp för paketen: --mapp <mapp>');
  process.exit(1);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Paketen i mappen, hämtade en gång och sedan lästa från disk. */
async function packs(): Promise<{ name: string; pack: Pack }[]> {
  mkdirSync(dir, { recursive: true });
  const params = new URLSearchParams({
    q: `'${CLOUD.folderId}' in parents and trashed = false`,
    fields: 'files(id, name, size)',
    pageSize: '1000',
    key: CLOUD.apiKey,
  });
  const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params}`, {
    headers: { Referer: `${SITE}/` },
  });
  if (!res.ok) throw new Error(`Drive svarade ${res.status}: ${await res.text()}`);
  const files = ((await res.json()) as { files: { id: string; name: string }[] }).files
    .filter((f) => packNumber(f.name) !== null)
    .sort((a, b) => a.name.localeCompare(b.name));
  const out: { name: string; pack: Pack }[] = [];
  for (const f of files) {
    const path = join(dir, f.name);
    if (!existsSync(path)) {
      const file = await fetch(
        `https://www.googleapis.com/drive/v3/files/${f.id}?alt=media&key=${CLOUD.apiKey}`,
        { headers: { Referer: `${SITE}/` } },
      );
      if (!file.ok) throw new Error(`${f.name}: Drive svarade ${file.status}`);
      writeFileSync(path, new Uint8Array(await file.arrayBuffer()));
    }
    out.push({ name: f.name, pack: decodePack(new Uint8Array(readFileSync(path))) });
  }
  return out;
}

const tally = { sent: 0, kept: 0, failed: 0 };
const failures: string[] = [];

/** Ett anrop till workern. Svarar den stopp väntas en minut och försöks en gång till. */
async function put(what: string, path: string, body: BodyInit, headers: Record<string, string>) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetch(`${BACKEND_URL}${path}`, {
      method: 'PUT',
      headers: { Origin: SITE, ...headers },
      body,
    });
    await sleep(PAUSE_MS);
    if (res.status === 429 && attempt === 0) {
      console.log('  servern säger stopp — väntar en minut');
      await sleep(60_000);
      continue;
    }
    if (res.status === 201) tally.sent++;
    else if (res.status === 200) tally.kept++;
    else {
      tally.failed++;
      failures.push(`${what}: ${res.status} ${(await res.text()).slice(0, 200)}`);
    }
    return;
  }
}

const isLevel = (n: unknown) => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 7;

async function main(): Promise<void> {
  const all = await packs();

  // Klippen, per röst och modell.
  const clips: { tag: string; text: string; bytes: Uint8Array }[] = [];
  const byTag = new Map<string, number>();
  for (const { pack } of all) {
    for (const c of pack.clips) clips.push({ tag: pack.voice, ...c });
    if (pack.clips.length) byTag.set(pack.voice, (byTag.get(pack.voice) ?? 0) + pack.clips.length);
  }

  // Omslagen: det senast publicerade gäller, som i det gamla biblioteket. Servern behåller
  // det första den får, så de skickas från det senaste paketet och bakåt.
  const covers = new Map<string, { mime: string; bytes: Uint8Array }>();
  for (const { pack } of [...all].reverse()) {
    for (const c of pack.covers ?? []) if (!covers.has(c.book)) covers.set(c.book, c);
  }

  // Texterna och böckerna: en per id, bara det som appen kan läsa och som har en nivå.
  const texts = new Map<string, UserText>();
  const books = new Map<string, StoryData>();
  const skipped: string[] = [];
  for (const { pack } of all) {
    for (const t of pack.texts) {
      if (texts.has(t.id)) continue;
      if (readable(t) && isLevel(t.level)) texts.set(t.id, t);
      else skipped.push(`text ${t.id} (${readable(t) ? 'ingen nivå' : 'går inte att läsa'})`);
    }
    for (const b of pack.books ?? []) {
      if (books.has(b.id)) continue;
      if (readableBook(b) && isLevel(b.own?.level)) {
        const { shared: _, ...own } = b.own!;
        books.set(b.id, { ...b, own });
      } else skipped.push(`bok ${b.id}`);
    }
  }

  console.log(`${all.length} paket i ${dir}`);
  for (const { name, pack } of all) {
    console.log(
      `  ${name}: ${pack.clips.length} klipp (${pack.voice || '–'}), ${pack.texts.length} texter, ` +
        `${pack.covers?.length ?? 0} omslag, ${pack.books?.length ?? 0} böcker`,
    );
  }
  console.log(`Klipp per röst och modell:`);
  for (const [tag, n] of byTag) console.log(`  ${tag}: ${n}`);
  console.log(
    `Att skicka: ${clips.length} klipp, ${covers.size} omslag (${[...covers.keys()].join(', ')}), ` +
      `${texts.size} texter, ${books.size} böcker`,
  );
  const levels = new Map<number, number>();
  for (const t of texts.values()) levels.set(t.level!, (levels.get(t.level!) ?? 0) + 1);
  console.log(
    `Texter per nivå: ${[...levels]
      .sort((a, b) => a[0] - b[0])
      .map(([l, n]) => `${l}: ${n}`)
      .join(', ')}`,
  );
  if (skipped.length) console.log(`Hoppas över: ${skipped.join(', ')}`);

  if (!send) {
    console.log('\nInget skickat. Kör med --skicka för att lägga det på servern.');
    return;
  }

  console.log('\nSkickar…');
  const bad = new Set<string>();
  for (const [i, c] of clips.entries()) {
    const m = /^[fm]:([A-Za-z0-9]+)\/([a-z0-9_.-]+)$/.exec(c.tag);
    if (!m) {
      bad.add(c.tag);
      continue;
    }
    await put(
      `klipp «${c.text.slice(0, 40)}»`,
      `/tts/${APP}/v1/clips/${m[1]}?model_id=${encodeURIComponent(m[2])}&output_format=${FORMAT}`,
      c.bytes.slice().buffer,
      { 'Content-Type': 'audio/mpeg', 'X-Clip-Text': encodeURIComponent(c.text) },
    );
    if ((i + 1) % 100 === 0) console.log(`  ${i + 1} av ${clips.length} klipp`);
  }
  if (bad.size) console.log(`  klipp utan röst som servern känner igen: ${[...bad].join(', ')}`);
  for (const [book, c] of covers) {
    await put(
      `omslag ${book}`,
      `/files/${APP}/covers/${encodeURIComponent(book)}`,
      c.bytes.slice().buffer,
      {
        'Content-Type': c.mime,
      },
    );
  }
  for (const [id, t] of texts) {
    await put(`text ${id}`, `/files/${APP}/texts/${encodeURIComponent(id)}`, JSON.stringify(t), {
      'Content-Type': 'application/json',
    });
  }
  for (const [id, b] of books) {
    await put(`bok ${id}`, `/files/${APP}/books/${encodeURIComponent(id)}`, JSON.stringify(b), {
      'Content-Type': 'application/json',
    });
  }

  console.log(
    `\nKlart: ${tally.sent} nya på servern, ${tally.kept} fanns redan, ${tally.failed} gick fel.`,
  );
  for (const f of failures) console.log(`  ${f}`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
