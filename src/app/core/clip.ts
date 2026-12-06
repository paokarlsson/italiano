import { Voice } from '../models/leggi.models';

/** Ett inläst klipp: texten det läser upp, och ljudet. */
export interface Clip {
  text: string;
  bytes: Uint8Array;
}

/** Ett bokomslag: bilden till en följetong, med boken som nyckel. */
export interface Cover {
  book: string;
  mime: string;
  bytes: Uint8Array;
}

/**
 * Röst och modell som en enda etikett, med vilken sorts röst det är först: «f:<röst>/<modell>».
 * Klipp med olika etikett är olika inläsningar.
 */
export function voiceTag(voice: Voice, voiceId: string, modelId: string): string {
  return `${voice}:${voiceId}/${modelId}`;
}

/** Vilken sorts röst en etikett är — null för en etikett som inte säger det. */
export function voiceOf(tag: string): Voice | null {
  const v = tag.split(':')[0];
  return v === 'f' || v === 'm' ? v : null;
}

/**
 * Texten som ett klipp läser upp, i den form det slås upp på. Samma italienska ska ge samma
 * klipp oavsett varifrån den kommer, så blanksteg och apostrofer jämnas ut.
 */
export function clipText(text: string): string {
  return text.normalize('NFC').replace(/’/g, "'").replace(/\s+/g, ' ').trim();
}
