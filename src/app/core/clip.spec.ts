import { describe, expect, it } from 'vitest';
import { clipText, voiceOf, voiceTag } from './clip';

describe('klippen', () => {
  it('jämnar ut texten ett klipp slås upp på', () => {
    expect(clipText('  l’amico \n è  qui ')).toBe("l'amico è qui");
    // Samma bokstav skriven på två sätt ska ge samma klipp.
    expect(clipText('città')).toBe(clipText('città'));
  });

  it('märker röstens etikett med vilken sorts röst det är', () => {
    expect(voiceTag('m', 'daniele', 'flash')).toBe('m:daniele/flash');
    expect(voiceOf('m:daniele/flash')).toBe('m');
    expect(voiceOf('f:samanta/flash')).toBe('f');
    expect(voiceOf('daniele/flash')).toBeNull();
  });
});
