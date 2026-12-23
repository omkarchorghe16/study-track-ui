import { TestBed } from '@angular/core/testing';
import { ChoiceListComponent } from './choice-list.component';

describe('ChoiceListComponent', () => {
  it('scores one pick and then locks', () => {
    const fixture = TestBed.createComponent(ChoiceListComponent);
    fixture.componentRef.setInput('choices', ['Hours', 'Relative size']);
    fixture.componentRef.setInput('correct', 1);
    const picks: boolean[] = [];
    fixture.componentInstance.chosen.subscribe((right) => picks.push(right));
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    const buttons = () => [...page.querySelectorAll('button')];

    buttons()[0].click();
    fixture.detectChanges();

    expect(picks).toEqual([false]);
    expect(page.textContent).toContain('Not quite.');
    expect(buttons()[1].textContent).toContain('right');
    expect(buttons().every((button) => button.disabled)).toBe(true);
  });
});
