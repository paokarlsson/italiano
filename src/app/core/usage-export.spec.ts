import { describe, expect, it } from 'vitest';
import { buildUsageExport, exportFileName, RestoreError, restoreEntries } from './usage-export';

describe('export av användningsdata', () => {
  const store: Record<string, string> = {
    it_companion_stats_v1: JSON.stringify({ rounds: 3 }),
    it_companion_ai_v1: JSON.stringify({ apiKey: 'sk-ant-hemlig', model: 'x', spent: 1.5 }),
    it_companion_voice_v1: JSON.stringify({ apiKey: 'sk_hemlig', f: 'F', characters: 900 }),
    it_companion_leggi_v1: 'inte json',
  };
  const get = async (k: string) => store[k] ?? null;
  const now = new Date('2026-11-29T10:00:00Z');

  it('tar med användningen men aldrig nycklarna', async () => {
    const out = await buildUsageExport(get, now);
    expect(out).toEqual({
      app: 'italiano-companion',
      version: 1,
      exportedAt: '2026-11-29T10:00:00.000Z',
      stats: { rounds: 3 },
      claude: { model: 'x', spent: 1.5 },
      elevenlabs: { f: 'F', characters: 900 },
    });
    expect(JSON.stringify(out)).not.toContain('hemlig');
  });

  it('namnger filen efter dagen', () => {
    expect(exportFileName(now)).toBe('italiano-anvandning-2026-11-29.json');
  });

  it('läser tillbaka en export till samma nycklar', async () => {
    const out = await buildUsageExport(get, now);
    const entries = restoreEntries(JSON.stringify(out));
    expect(Object.fromEntries(entries.map((e) => [e.key, JSON.parse(e.value)]))).toEqual({
      it_companion_stats_v1: { rounds: 3 },
      it_companion_ai_v1: { model: 'x', spent: 1.5 },
      it_companion_voice_v1: { f: 'F', characters: 900 },
    });
  });

  it('tar inte emot filer som inte är från appen eller är från en nyare version', () => {
    expect(() => restoreEntries('inte json')).toThrow(RestoreError);
    expect(() => restoreEntries(JSON.stringify({ app: 'annan', version: 1 }))).toThrow(
      RestoreError,
    );
    expect(() =>
      restoreEntries(JSON.stringify({ app: 'italiano-companion', version: 99 })),
    ).toThrow(RestoreError);
  });
});
