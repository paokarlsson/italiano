import { describe, expect, it } from 'vitest';
import { WordState } from '../models/leggi.models';
import {
  answered,
  DAY,
  lookedUp,
  lookupFade,
  phase,
  RETRY,
  urgency,
  WAIT,
  whenLabel,
  WINDOW,
} from './repeat';

const T = new Date(2026, 11, 10, 9, 0).getTime();
const fresh = (): WordState => lookedUp({ seen: 1, looked: 1, open: false }, T);

describe('repetition med mellanrum', () => {
  it('ett uppslaget ord är dags direkt, och troligen glömt efter några dagar', () => {
    const w = fresh();
    expect(w).toMatchObject({ open: true, box: 0, due: T });
    expect(phase(w, T)).toBe('due');
    expect(phase(w, T + WINDOW[0] - 1)).toBe('due');
    expect(phase(w, T + WINDOW[0])).toBe('faded');
  });

  it('flyttar ordet en ruta upp vid rätt svar, med längre vila för varje ruta', () => {
    let w = fresh();
    let now = T;
    for (let box = 1; box < WAIT.length; box++) {
      w = answered(w, true, now);
      expect(w).toMatchObject({ open: true, box, due: now + WAIT[box] });
      expect(phase(w, now)).toBe('waiting');
      now = w.due!;
      expect(phase(w, now)).toBe('due');
    }
    // Rätt svar i sista rutan: ordet sitter.
    w = answered(w, true, now);
    expect(w.open).toBe(false);
    expect(phase(w, now)).toBeNull();
  });

  it('lägger ordet i ruta 0 vid fel svar, och tar det tillbaka om en stund', () => {
    let w = answered(fresh(), true, T);
    w = answered(w, false, T + 2 * DAY);
    expect(w).toMatchObject({ open: true, box: 0, due: T + 2 * DAY + RETRY });
    expect(phase(w, T + 2 * DAY)).toBe('waiting');
    expect(phase(w, T + 2 * DAY + RETRY)).toBe('due');
  });

  it('håller ett ord som suttit flera gånger längre innan det räknas som glömt', () => {
    let w = fresh();
    for (let i = 0; i < 3; i++) w = answered(w, true, w.due!);
    expect(w.box).toBe(3);
    expect(phase(w, w.due! + WINDOW[0])).toBe('due');
    expect(phase(w, w.due! + WINDOW[3])).toBe('faded');
  });

  it('räknar ett öppet ord utan tid som glömt', () => {
    expect(phase({ seen: 3, looked: 2, open: true }, T)).toBe('faded');
    expect(phase({ seen: 3, looked: 2, open: false }, T)).toBeNull();
  });

  it('säger hur nära ordet är att glömmas', () => {
    const w = fresh();
    expect(urgency(w, T)).toBe(0);
    expect(urgency(w, T + WINDOW[0] / 2)).toBe(0.5);
  });

  it('säger när något är dags i ord', () => {
    expect(whenLabel(T + RETRY, T)).toBe('om en stund');
    expect(whenLabel(T + 5 * 60 * 60_000, T)).toBe('senare i dag');
    expect(whenLabel(T + DAY, T)).toBe('i morgon');
    expect(whenLabel(T + 3 * DAY, T)).toBe('om 3 dagar');
  });
});

describe('lookupFade', () => {
  const now = 100 * DAY;
  it('väger ett nytt uppslag fullt och ett två veckor gammalt till hälften', () => {
    expect(lookupFade(now, now)).toBe(1);
    expect(lookupFade(now - 14 * DAY, now)).toBeCloseTo(0.5);
  });

  it('räknar ett uppslag utan tid som en månad gammalt', () => {
    expect(lookupFade(undefined, now)).toBeCloseTo(0.25);
  });

  it('sparar när ordet slogs upp', () => {
    expect(lookedUp({ seen: 1, looked: 1, open: false }, now).lookedAt).toBe(now);
  });
});
