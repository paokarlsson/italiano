import { withoutSharedKeys } from './share-keys';

describe('nycklar i en gammal delad länk', () => {
  it('tas bort, och resten behålls', () => {
    expect(withoutSharedKeys('#nycklar=abc')).toBe('');
    expect(withoutSharedKeys('#nycklar=abc&a=1')).toBe('#a=1');
    expect(withoutSharedKeys('#avsnitt')).toBe('#avsnitt');
  });
});
