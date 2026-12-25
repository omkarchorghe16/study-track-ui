import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AddRolesDialogComponent } from './add-roles-dialog.component';
import { AiControlsComponent } from './ai-controls.component';
import { ToastService } from '../../core/services/toast.service';
import { CatalogContentComponent } from './catalog-content.component';
import { CatalogVisibilityComponent } from './catalog-visibility.component';

describe('admin tools', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    // The test DOM has no modal dialogs.
    HTMLDialogElement.prototype.showModal ??= function () {
      this.open = true;
    };
    HTMLDialogElement.prototype.close ??= function () {
      this.open = false;
    };
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('switches an AI feature off and reads the settings again', () => {
    const controls = {
      features: [{ feature: 'CHAT', label: 'AI chat', enabled: true }],
      dailyLimit: 300,
      usedToday: 2,
      topics: [{ topicId: 4, name: 'Core Java', aiEnabled: true }],
    };
    const fixture = TestBed.createComponent(AiControlsComponent);
    http.expectOne('/api/v1/admin/ai').flush(controls);
    fixture.detectChanges();

    const page = fixture.nativeElement as HTMLElement;
    const [feature, topic] = Array.from(page.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'));
    feature.click();
    const change = http.expectOne('/api/v1/admin/ai/features/CHAT');
    expect(change.request.body).toEqual({ enabled: false });
    change.flush(null);
    http.expectOne('/api/v1/admin/ai').flush(controls);

    topic.click();
    http.expectOne('/api/v1/admin/ai/topics/4').flush(null);
    http.expectOne('/api/v1/admin/ai').flush(controls);
  });

  it('shows nothing until a role and topic are picked, then adds questions and asks before deleting', () => {
    const fixture = TestBed.createComponent(CatalogContentComponent);
    http.expectOne('/api/v1/admin/catalog/subtopics/pending').flush([]);
    http
      .expectOne('/api/v1/admin/catalog/visibility')
      .flush([{ id: 1, name: 'Developer', visible: true, topics: [{ id: 9, name: 'Java', questionCount: 1 }] }]);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    const [role, topicSelect] = Array.from(page.querySelectorAll('select'));
    expect(role.selectedOptions[0].textContent).toBe('Select role');
    expect(page.querySelector('section')).toBeNull();
    const pick = (select: HTMLSelectElement, value: string) => {
      select.value = value;
      select.dispatchEvent(new Event('change'));
      fixture.detectChanges();
    };
    pick(role, '1');
    expect(page.querySelector('section')!.textContent).toContain('Java');
    pick(topicSelect, '9');
    http.expectOne('/api/v1/admin/catalog/topics/9/content').flush([
      {
        catalogSubtopicId: 3,
        path: 'Basics',
        visible: true,
        questions: [{ id: 7, question: 'Why?', answer: 'Because.', difficulty: 'EASY', type: 'THEORY', draft: false, visible: true }],
      },
    ]);
    fixture.detectChanges();

    expect(page.textContent).toContain('(1 question)');
    expect(page.textContent).not.toContain('Why?');
    const buttons = () => Array.from(page.querySelectorAll('button'));
    page.querySelector<HTMLButtonElement>('button[aria-label="Add questions to Basics"]')!.click();
    http.expectOne('/api/v1/admin/catalog/subtopics/3/drafts').flush([{ id: 8 }, { id: 9 }]);
    fixture.detectChanges();
    http.expectOne('/api/v1/admin/catalog/subtopics/pending').flush([]);
    expect(TestBed.inject(ToastService).toasts()[0].message).toBe('Basics: 2 new questions added.');
    http
      .expectOne('/api/v1/admin/catalog/visibility')
      .flush([{ id: 1, name: 'Developer', visible: true, topics: [{ id: 9, name: 'Java' }] }]);
    http
      .expectOne('/api/v1/admin/catalog/topics/9/content')
      .flush([{ catalogSubtopicId: 3, path: 'Basics', visible: true, questions: [] }]);
    fixture.detectChanges();
    buttons()
      .find((button) => button.textContent!.trim() === 'Delete')!
      .click();
    fixture.detectChanges();
    http.expectNone('/api/v1/admin/catalog/subtopics/3');

    buttons()
      .find((button) => button.closest('app-confirm-dialog') && button.textContent!.trim() === 'Delete')!
      .click();
    http.expectOne({ method: 'DELETE', url: '/api/v1/admin/catalog/subtopics/3' }).flush(null);
    http.expectOne('/api/v1/admin/catalog/topics/9/content').flush([]);
    http.expectOne('/api/v1/admin/catalog/subtopics/pending').flush([]);
  });

  it('expands only the roles with something left to approve', () => {
    const fixture = TestBed.createComponent(CatalogVisibilityComponent);
    http.expectOne('/api/v1/admin/catalog/writing').flush([]);
    const topic = (id: number, visible: boolean) => ({ id, name: `Topic ${id}`, visible, questionCount: 0 });
    http.expectOne('/api/v1/admin/catalog/visibility').flush([
      { id: 1, name: 'Done', visible: true, topics: [topic(1, true)] },
      { id: 2, name: 'Waiting', visible: true, topics: [topic(2, false)] },
    ]);
    fixture.detectChanges();

    const page = fixture.nativeElement as HTMLElement;
    const roles = () => Array.from(page.querySelectorAll('button[aria-expanded]'), (button) => button.getAttribute('aria-expanded'));
    expect(roles()).toEqual(['true', 'false']);
    page.querySelectorAll<HTMLButtonElement>('button[aria-expanded]')[1].click();
    fixture.detectChanges();
    expect(roles()).toEqual(['true', 'true']);
  });

  it('saves an approval only when Approve is pressed', () => {
    const fixture = TestBed.createComponent(CatalogVisibilityComponent);
    http.expectOne('/api/v1/admin/catalog/writing').flush([]);
    const tracks = (visible: boolean) => [{ id: 1, name: 'New role', visible, topics: [] }];
    http.expectOne('/api/v1/admin/catalog/visibility').flush(tracks(false));
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    const approve = () => page.querySelector<HTMLButtonElement>('button[aria-label="Approve role New role"]');

    expect(approve()).toBeNull();
    page.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click();
    fixture.detectChanges();
    http.expectNone('/api/v1/admin/catalog/tracks/1');
    approve()!.click();
    http.expectOne('/api/v1/admin/catalog/tracks/1').flush(null);
    http.expectOne('/api/v1/admin/catalog/visibility').flush(tracks(true));
    fixture.detectChanges();
    expect(approve()).toBeNull();
  });

  it('writes what a role is missing and ticks the subtopics saved', () => {
    const fixture = TestBed.createComponent(CatalogVisibilityComponent);
    const state = (running: boolean) => [
      {
        trackId: 1,
        running,
        message: null,
        topics: [
          {
            topicId: 4,
            running: false,
            subtopics: [
              { id: 7, name: 'Saved one', questions: 3, writing: false },
              { id: 8, name: 'Left one', questions: 0, writing: running },
            ],
          },
        ],
      },
    ];
    http.expectOne('/api/v1/admin/catalog/writing').flush(state(false));
    http
      .expectOne('/api/v1/admin/catalog/visibility')
      .flush([{ id: 1, name: 'Tester', visible: false, topics: [{ id: 4, name: 'Basics', visible: true, questionCount: 3 }] }]);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    const ticks = () => Array.from(page.querySelectorAll<HTMLInputElement>('details input'), (input) => input.checked);
    expect(ticks()).toEqual([true, false]);

    page.querySelector<HTMLButtonElement>('button[aria-label="Write pending questions for Tester"]')!.click();
    const start = http.expectOne({ method: 'POST', url: '/api/v1/admin/catalog/writing' });
    expect(start.request.body).toEqual({ trackId: 1 });
    start.flush(null);
    http.expectOne('/api/v1/admin/catalog/writing').flush(state(true));
    fixture.detectChanges();

    expect(page.querySelector('button[aria-label="Stop writing Tester"]')).not.toBeNull();
    fixture.destroy();
  });

  it('lists roles by department when the dialog opens and adds the picked ones', () => {
    const fixture = TestBed.createComponent(AddRolesDialogComponent);
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    fixture.detectChanges();
    http.expectNone('/api/v1/admin/catalog/roles');

    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    http.expectOne('/api/v1/admin/catalog/roles').flush([
      { name: 'Data Scientist', department: 'Data and AI' },
      { name: 'UX Designer', department: 'Product, design and delivery' },
    ]);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    expect(Array.from(page.querySelectorAll('legend'), (legend) => legend.textContent!.trim())).toEqual([
      'Data and AI',
      'Product, design and delivery',
    ]);
    page.querySelector<HTMLInputElement>('fieldset > label input')!.click();
    fixture.detectChanges();
    [...page.querySelectorAll('button')].find((button) => button.textContent!.trim() === 'Add 1 role')!.click();

    const add = http.expectOne('/api/v1/admin/catalog/roles');
    expect(add.request.body).toEqual({ roles: [{ name: 'Data Scientist', department: 'Data and AI' }] });
    add.flush([{ id: 5, name: 'Data Scientist' }]);
    expect(closed).toHaveBeenCalled();
  });

  it('selects all, including AI suggestions, and saves them in one call', () => {
    const fixture = TestBed.createComponent(AddRolesDialogComponent);
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    http.expectOne('/api/v1/admin/catalog/roles').flush([{ name: 'Data Scientist', department: 'Data and AI' }]);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;

    page.querySelector<HTMLInputElement>('#role-question')!.value = 'insurance roles';
    page.querySelector('form')!.dispatchEvent(new Event('submit'));
    const ask = http.expectOne('/api/v1/admin/catalog/roles/suggestions');
    expect(ask.request.body).toEqual({ question: 'insurance roles' });
    ask.flush([{ name: 'Claims Analyst', department: 'Insurance' }]);
    fixture.detectChanges();

    page.querySelector<HTMLInputElement>('.all input')!.click();
    fixture.detectChanges();
    const button = (text: string) => [...page.querySelectorAll('button')].find((each) => each.textContent!.trim() === text)!;
    button('Add 2 roles').click();
    const save = http.expectOne('/api/v1/admin/catalog/roles');
    expect(save.request.body.roles).toHaveLength(2);
    save.flush({ detail: 'Not saved' }, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();
    expect(button('Add 2 roles')).toBeDefined();
  });
});
