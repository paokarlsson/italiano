import { describe, expect, it } from 'vitest';
import { backupEntries, backupFileName, slug } from './backup';
import { crc32, zip } from './zip';

const enc = new TextEncoder();
const dec = new TextDecoder();

/** Läser tillbaka namnen och innehållet ur ett okomprimerat arkiv. */
function unzip(bytes: Uint8Array): Record<string, string> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out: Record<string, string> = {};
  let at = 0;
  while (view.getUint32(at, true) === 0x04034b50) {
    const size = view.getUint32(at + 18, true);
    const nameLen = view.getUint16(at + 26, true);
    const name = dec.decode(bytes.subarray(at + 30, at + 30 + nameLen));
    const start = at + 30 + nameLen;
    const body = bytes.subarray(start, start + size);
    expect(view.getUint32(at + 14, true)).toBe(crc32(body));
    out[name] = dec.decode(body);
    at = start + size;
  }
  const endAt = bytes.length - 22;
  expect(view.getUint32(endAt, true)).toBe(0x06054b50);
  expect(view.getUint16(endAt + 10, true)).toBe(Object.keys(out).length);
  return out;
}

describe('zip', () => {
  it('räknar CRC-32 som alla andra', () => {
    expect(crc32(enc.encode('123456789'))).toBe(0xcbf43926);
  });

  it('packar filer så att de går att läsa tillbaka, med å, ä och ö i namnen', () => {
    const bytes = zip([
      { name: 'data.json', bytes: enc.encode('{"a":1}') },
      { name: 'omslag/blå.png', bytes: enc.encode('bild') },
    ]);
    expect(unzip(bytes)).toEqual({ 'data.json': '{"a":1}', 'omslag/blå.png': 'bild' });
  });
});

describe('exporten', () => {
  it('lägger datan, ljudet per röst med en förteckning, och omslagen i var sin mapp', () => {
    const entries = backupEntries(
      { app: 'italiano' },
      [
        { voice: 'f:abc/eleven_v3', text: 'Ciao, bella!', bytes: enc.encode('1') },
        { voice: 'f:abc/eleven_v3', text: 'Città', bytes: enc.encode('2') },
      ],
      [{ book: 'mia-storia', mime: 'image/png', bytes: enc.encode('3') }],
    );
    expect(entries.map((e) => e.name)).toEqual([
      'data.json',
      'ljud/f-abc-eleven_v3/0001-ciao-bella.mp3',
      'ljud/f-abc-eleven_v3/0002-citta.mp3',
      'ljud/klipp.json',
      'omslag/mia-storia.png',
    ]);
    const index = JSON.parse(dec.decode(entries[3].bytes));
    expect(index[0]).toEqual({
      file: 'ljud/f-abc-eleven_v3/0001-ciao-bella.mp3',
      voice: 'f:abc/eleven_v3',
      text: 'Ciao, bella!',
    });
  });

  it('gör korta filnamn utan konstiga tecken', () => {
    expect(slug('«Perché no?»')).toBe('perche-no');
    expect(slug('!!!')).toBe('x');
    expect(backupFileName(new Date('2026-11-30T10:00:00Z'))).toBe('italiano-export-2026-11-30.zip');
  });
});
