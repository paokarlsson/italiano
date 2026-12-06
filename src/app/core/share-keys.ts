/**
 * Nycklar i en delad länk («#nycklar=…»). Förr gick det att dela appen med egna nycklar till
 * Anthropic och ElevenLabs på det sättet. Nu håller appens server nycklarna, och en nyckel i
 * länken används inte. Den tas ändå bort ur adressfältet så fort appen startar, så att en
 * gammal länk inte lämnar den kvar i historiken eller ett bokmärke.
 */

/** Namnet på parametern efter #. */
export const SHARE_PARAM = 'nycklar';

/** Delen efter # utan nycklarna — tom sträng om inget annat fanns där. */
export function withoutSharedKeys(hash: string): string {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  if (!params.has(SHARE_PARAM)) return hash;
  params.delete(SHARE_PARAM);
  const rest = params.toString();
  return rest ? `#${rest}` : '';
}
