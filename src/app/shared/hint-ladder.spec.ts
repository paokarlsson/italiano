import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { HintLadder } from './hint-ladder';

const HINTS = ['Mio **padre** lavora in banca.', 'Min ___ lärde mig att cykla.'];

function ladder() {
  const fixture = TestBed.createComponent(HintLadder);
  fixture.componentRef.setInput('hints', HINTS);
  fixture.componentRef.setInput('answer', 'far');
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  return {
    fixture,
    lines: () => [...el.querySelectorAll('.hl-line')].map((p) => p.textContent?.trim()),
    open: () => {
      el.querySelector<HTMLButtonElement>('.hl-btn')!.click();
      fixture.detectChanges();
    },
    answer: () => {
      fixture.componentRef.setInput('answered', true);
      fixture.detectChanges();
    },
  };
}

describe('ledtrådarna', () => {
  it('förblir stängda efter svaret om ingen öppnades, men går att öppna efteråt', () => {
    const l = ladder();
    l.answer();
    expect(l.lines()).toEqual([]);
    l.open();
    expect(l.lines()).toEqual(['Mio padre lavora in banca.']);
  });

  it('visar efter svaret bara de som öppnades, med luckan ifylld', () => {
    const l = ladder();
    l.open();
    l.open();
    l.answer();
    expect(l.lines()).toEqual(['Mio padre lavora in banca.', 'Min far lärde mig att cykla.']);
  });
});
