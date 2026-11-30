import { Clip, Cover } from './audio-pack';
import { ZipEntry } from './zip';

/**
 * Exporten med allt: datan som JSON, ljudklippen och omslagen, i en zip-fil. Ljudet ligger
 * i en mapp per röst, och en förteckning säger vilken text varje klipp läser upp.
 */

/** Ett klipp med rösten det är inläst med. */
export interface VoicedClip extends Clip {
  voice: string;
}

const EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

/** Så långa blir filnamnen av en text, utan numret framför. */
const SLUG_MAX = 40;

/** Ett filnamn ur en text: «Ciao, bella!» → «ciao-bella». */
export function slug(text: string, max = SLUG_MAX): string {
  return (
    text
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, max)
      .replace(/-+$/, '') || 'x'
  );
}

/** Rösten som mappnamn: «f:abc123/eleven_v3» → «f-abc123-eleven_v3». */
const folderOf = (voice: string) => voice.replace(/[^A-Za-z0-9_-]+/g, '-');

export function backupEntries(
  data: Record<string, unknown>,
  clips: readonly VoicedClip[],
  covers: readonly Cover[],
): ZipEntry[] {
  const enc = new TextEncoder();
  const entries: ZipEntry[] = [
    { name: 'data.json', bytes: enc.encode(JSON.stringify(data, null, 2)) },
  ];

  const index: { file: string; voice: string; text: string }[] = [];
  const counts = new Map<string, number>();
  for (const clip of clips) {
    const folder = folderOf(clip.voice);
    const n = (counts.get(folder) ?? 0) + 1;
    counts.set(folder, n);
    const file = `ljud/${folder}/${String(n).padStart(4, '0')}-${slug(clip.text)}.mp3`;
    entries.push({ name: file, bytes: clip.bytes });
    index.push({ file, voice: clip.voice, text: clip.text });
  }
  if (index.length) {
    entries.push({ name: 'ljud/klipp.json', bytes: enc.encode(JSON.stringify(index, null, 2)) });
  }

  for (const cover of covers) {
    const ext = EXT[cover.mime] ?? 'bin';
    entries.push({ name: `omslag/${slug(cover.book, 80)}.${ext}`, bytes: cover.bytes });
  }
  return entries;
}

/** Filnamnet: «italiano-export-2026-11-30.zip». */
export const backupFileName = (now = new Date()) =>
  `italiano-export-${now.toISOString().slice(0, 10)}.zip`;
