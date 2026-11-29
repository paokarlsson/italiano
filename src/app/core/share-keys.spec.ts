import { describe, expect, it } from 'vitest';
import { readSharedKeys, shareUrl, withoutSharedKeys } from './share-keys';

describe('delade nycklar', () => {
  it('tar med båda nycklarna, rösterna och modellen efter #', () => {
    const url = shareUrl('https://exempel.se/italiano/installningar?x=1', {
      claude: 'sk-ant-abc',
      voice: { key: 'sk_def', f: 'röst-f', m: 'röst-m', modelId: 'eleven_v3' },
    });
    const parsed = new URL(url);
    expect(parsed.search).toBe('');
    expect(parsed.hash.startsWith('#nycklar=')).toBe(true);
    expect(readSharedKeys(parsed.hash)).toEqual({
      claude: 'sk-ant-abc',
      voice: { key: 'sk_def', f: 'röst-f', m: 'röst-m', modelId: 'eleven_v3' },
    });
  });

  it('kan dela bara en av nycklarna', () => {
    const url = shareUrl('https://exempel.se/', { voice: { key: 'sk_def' } });
    expect(readSharedKeys(new URL(url).hash)).toEqual({ voice: { key: 'sk_def' } });
  });

  it('ignorerar en adress utan nycklar eller med trasiga', () => {
    expect(readSharedKeys('')).toBeNull();
    expect(readSharedKeys('#avsnitt')).toBeNull();
    expect(readSharedKeys('#nycklar=inte-json')).toBeNull();
    expect(readSharedKeys('#nycklar=e30')).toBeNull(); // {}
  });

  it('tar bort nycklarna och behåller resten', () => {
    expect(withoutSharedKeys('#nycklar=abc')).toBe('');
    expect(withoutSharedKeys('#nycklar=abc&a=1')).toBe('#a=1');
    expect(withoutSharedKeys('#avsnitt')).toBe('#avsnitt');
  });
});
