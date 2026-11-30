/**
 * Användningsdata som en JSON-fil: statistiken, uppslagen, texterna och böckerna, och vad
 * Claude, ElevenLabs och Gemini har använts till. Nycklarna följer aldrig med.
 */

/** Det som exporteras, med namnet det får i filen. */
const PARTS: Record<string, string> = {
  stats: 'it_companion_stats_v1',
  hints: 'it_companion_hint_v1',
  leggi: 'it_companion_leggi_v1',
  texts: 'it_companion_texts_v1',
  story: 'it_companion_story_v1',
  books: 'it_companion_books_v1',
  extraQuestions: 'it_companion_extra_v1',
  claude: 'it_companion_ai_v1',
  elevenlabs: 'it_companion_voice_v1',
  gemini: 'it_companion_gemini_v1',
  placement: 'it_companion_placement_v1',
};

/** Nycklarna — de lämnar aldrig webbläsaren, var i datan de än står. */
const SECRET = /^api_?key$/i;

/** Formatet på filen — höjs om innehållet ändras på ett sätt som inte går att läsa som förut. */
export const EXPORT_VERSION = 1;

function withoutSecrets(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutSecrets);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([k]) => !SECRET.test(k))
        .map(([k, v]) => [k, withoutSecrets(v)]),
    );
  }
  return value;
}

/** Samlar ihop allt som går att läsa. Det som saknas eller är trasigt hoppas över. */
export async function buildUsageExport(
  get: (key: string) => Promise<string | null>,
  now = new Date(),
): Promise<Record<string, unknown>> {
  const out: Record<string, unknown> = {
    app: 'italiano-companion',
    version: EXPORT_VERSION,
    exportedAt: now.toISOString(),
  };
  for (const [name, key] of Object.entries(PARTS)) {
    const raw = await get(key);
    if (!raw) continue;
    try {
      out[name] = withoutSecrets(JSON.parse(raw));
    } catch {
      /* trasig data hoppas över */
    }
  }
  return out;
}

/** Filnamnet: «italiano-anvandning-2026-11-29.json». */
export const exportFileName = (now = new Date()) =>
  `italiano-anvandning-${now.toISOString().slice(0, 10)}.json`;
