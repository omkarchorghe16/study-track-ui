import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { CatalogService } from '../../core/services/catalog.service';
import { RolePickerComponent } from './role-picker.component';

describe('RolePickerComponent', () => {
  const topic = (id: number, name: string, copiedTopicId?: number) => ({
    id,
    trackId: 1,
    name,
    subtopicCount: 1,
    questionCount: 3,
    copiedTopicId,
  });

  function setUp(enroll: (id: number) => unknown) {
    const catalog = {
      listRoles: () =>
        of([
          { id: 2, name: 'Data Analyst', topicCount: 1, ready: true },
          { id: 1, name: 'Scrum Master', topicCount: 3, ready: true },
          { id: 3, name: 'Tester', topicCount: 0, ready: false },
        ]),
      listPreferredRoles: () => of([2]),
      setPreferredRole: vi.fn(() => of(undefined)),
      listTrackTopics: () => of([topic(1, 'Events'), topic(2, 'Coaching'), topic(3, 'Scaling', 9)]),
      enrollInTopic: vi.fn(enroll),
    };
    TestBed.configureTestingModule({ providers: [{ provide: CatalogService, useValue: catalog }] });
    const fixture = TestBed.createComponent(RolePickerComponent);
    const done = vi.fn();
    fixture.componentInstance.done.subscribe(done);
    const page = fixture.nativeElement as HTMLElement;
    const click = (text: string) => {
      [...page.querySelectorAll<HTMLButtonElement>('button:not(.mine button)')]
        .find((button) => button.textContent!.includes(text))!
        .click();
      fixture.detectChanges();
    };
    fixture.detectChanges();
    click('Scrum Master');
    return { catalog, done, page, click };
  }

  it('adds every topic not added yet', () => {
    const { catalog, done, click } = setUp(() => of({}));
    click('Add 2 topics');
    expect(catalog.enrollInTopic.mock.calls).toEqual([[1], [2]]);
    expect(done).toHaveBeenCalled();
  });

  it('keeps going when one topic fails, and says which', () => {
    const { catalog, done, page, click } = setUp((id) => (id === 1 ? throwError(() => new Error('x')) : of({})));
    click('Add 2 topics');
    expect(catalog.enrollInTopic).toHaveBeenCalledTimes(2);
    expect(page.textContent).toContain('Could not add Events.');
    expect(done).not.toHaveBeenCalled();
  });

  it('keeps several roles picked, saving each click', () => {
    const { catalog, page, click } = setUp(() => of({}));
    const pressed = () => [...page.querySelectorAll('[aria-pressed="true"]')].map((button) => button.textContent!.replace('✓', '').trim());
    expect(pressed()).toEqual(['Data Analyst', 'Scrum Master']);

    const mine = () => [...page.querySelectorAll('.mine button')].map((button) => button.textContent!.trim());
    expect(mine()).toEqual(['Data Analyst', 'Scrum Master']);

    click('Data Analyst');
    expect(pressed()).toEqual(['Scrum Master']);
    expect(mine()).toEqual(['Scrum Master']);
    expect(catalog.setPreferredRole.mock.calls).toEqual([
      [1, true],
      [2, false],
    ]);
  });

  it('lists a role awaiting approval without asking for its topics', () => {
    const { catalog, page, click } = setUp(() => of({}));
    const listTopics = vi.spyOn(catalog, 'listTrackTopics');
    click('Tester');
    expect(listTopics).not.toHaveBeenCalled();
    expect(page.textContent).toContain('Tester is awaiting approval');
  });

  it('only saves the pick when topics are not shown', () => {
    const { catalog } = setUp(() => of({}));
    const listTopics = vi.spyOn(catalog, 'listTrackTopics');
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: CatalogService, useValue: catalog }] });
    const fixture = TestBed.createComponent(RolePickerComponent);
    fixture.componentRef.setInput('showTopics', false);
    fixture.detectChanges();
    const own = fixture.nativeElement as HTMLElement;
    [...own.querySelectorAll('button')].find((button) => button.textContent!.includes('Scrum Master'))!.click();
    fixture.detectChanges();

    expect(catalog.setPreferredRole).toHaveBeenLastCalledWith(1, true);
    expect(listTopics).not.toHaveBeenCalled();
    expect(own.querySelector('fieldset')).toBeNull();
    // Highlighted in the list only, not named a second time.
    expect(own.querySelector('.mine')).toBeNull();
    expect([...own.querySelectorAll('[aria-pressed="true"]')].map((button) => button.textContent!.replace('✓', '').trim())).toEqual([
      'Data Analyst',
      'Scrum Master',
    ]);
  });
});
