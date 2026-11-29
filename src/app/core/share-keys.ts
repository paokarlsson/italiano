/**
 * En länk som tar med nycklarna till en annan webbläsare. De ligger efter # i adressen —
 * den delen skickas aldrig till servern — och tas bort ur adressfältet så fort de lästs.
 *
 * Tänkt för nycklar som är tidsbegränsade och har en kostnadsgräns hos Anthropic och
 * ElevenLabs: den som har länken kan använda dem tills de går ut.
 */

/** Namnet på parametern efter #. */
export const SHARE_PARAM = 'nycklar';

export interface SharedKeys {
  /** Claude-nyckeln. */
  claude?: string;
  /** ElevenLabs-nyckeln, och rösterna och modellen den läser in med. */
  voice?: { key: string; f?: string; m?: string; modelId?: string };
}

const toBase64Url = (s: string) =>
  btoa(String.fromCodePoint(...new TextEncoder().encode(s)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

const fromBase64Url = (s: string) => {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.codePointAt(0)!));
};

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

/** Länken till appen med nycklarna efter #. `base` är appens adress, t.ex. document.baseURI. */
export function shareUrl(base: string, keys: SharedKeys): string {
  const payload: Record<string, string> = {};
  if (keys.claude) payload['c'] = keys.claude;
  if (keys.voice?.key) {
    payload['e'] = keys.voice.key;
    if (keys.voice.f) payload['f'] = keys.voice.f;
    if (keys.voice.m) payload['m'] = keys.voice.m;
    if (keys.voice.modelId) payload['v'] = keys.voice.modelId;
  }
  const url = new URL(base);
  url.search = '';
  url.hash = `${SHARE_PARAM}=${toBase64Url(JSON.stringify(payload))}`;
  return url.toString();
}

/**
 * Läser nycklarna ur delen efter # («#nycklar=…», ensam eller bland andra parametrar).
 * Null om där inte finns några, eller om de inte går att läsa.
 */
export function readSharedKeys(hash: string): SharedKeys | null {
  const raw = new URLSearchParams(hash.replace(/^#/, '')).get(SHARE_PARAM);
  if (!raw) return null;
  try {
    const p = JSON.parse(fromBase64Url(raw)) as Record<string, unknown>;
    const keys: SharedKeys = {};
    if (text(p['c'])) keys.claude = text(p['c']);
    if (text(p['e'])) {
      keys.voice = { key: text(p['e']) };
      if (text(p['f'])) keys.voice.f = text(p['f']);
      if (text(p['m'])) keys.voice.m = text(p['m']);
      if (text(p['v'])) keys.voice.modelId = text(p['v']);
    }
    return keys.claude || keys.voice ? keys : null;
  } catch {
    return null;
  }
}

/** Delen efter # utan nycklarna — tom sträng om inget annat fanns där. */
export function withoutSharedKeys(hash: string): string {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  if (!params.has(SHARE_PARAM)) return hash;
  params.delete(SHARE_PARAM);
  const rest = params.toString();
  return rest ? `#${rest}` : '';
}
