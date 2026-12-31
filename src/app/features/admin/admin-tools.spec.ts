import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AddRolesDialogComponent } from './add-roles-dialog.component';
import { ToastService } from '../../core/services/toast.service';
import { CatalogQuestionsComponent } from './catalog-questions.component';
import { CatalogRolesComponent } from './catalog-roles.component';
import { CatalogSubtopicsComponent } from './catalog-subtopics.component';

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

  const visibility = '/api/v1/admin/catalog/visibility';
  const question = {
    id: 7,
    question: 'Why?',
    answer: 'Because.',
    difficulty: 'EASY',
    type: 'THEORY',
    draft: true,
    visible: true,
    options: [],
  };
  const button = (page: HTMLElement, label: string) => page.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;

  it('lists every subtopic, finds one by any of its names and asks before deleting', () => {
    const fixture = TestBed.createComponent(CatalogSubtopicsComponent);
    http.expectOne('/api/v1/admin/catalog/subtopics/pending').flush([]);
    const row = (catalogSubtopicId: number, role: string, path: string) => ({
      catalogSubtopicId,
      role,
      topic: 'Java',
      path,
      visible: true,
      pending: false,
      leaf: true,
      questions: 0,
    });
    const all = '/api/v1/admin/catalog/subtopics';
    http.expectOne(all).flush([row(3, 'Developer', 'Basics'), row(4, 'Tester', 'Streams')]);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    expect(page.querySelectorAll('li').length).toBe(2);

    const search = page.querySelector<HTMLInputElement>('input[type="search"]')!;
    search.value = 'tester stream';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(Array.from(page.querySelectorAll('h3'), (each) => each.textContent)).toEqual(['Tester › Java']);

    button(page, 'Delete subtopic Streams in Tester › Java').click();
    fixture.detectChanges();
    http.expectNone(`${all}/4`);
    Array.from(page.querySelectorAll('button'))
      .find((each) => each.closest('app-confirm-dialog') && each.textContent!.trim() === 'Delete')!
      .click();
    http.expectOne({ method: 'DELETE', url: `${all}/4` }).flush(null);
    http.expectOne(all).flush([]);
    http.expectOne('/api/v1/admin/catalog/subtopics/pending').flush([]);
  });

  it('approves the waiting questions of the ticked subtopics only', () => {
    const fixture = TestBed.createComponent(CatalogQuestionsComponent);
    const group = (id: number, name: string) => ({
      catalogSubtopicId: id,
      role: 'Developer',
      topic: 'Java',
      name,
      questions: [{ ...question, id: id * 10 }],
    });
    http.expectOne('/api/v1/admin/catalog/drafts/pending').flush([group(1, 'Records'), group(2, 'Streams')]);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;

    page.querySelector<HTMLInputElement>('input[aria-label="Select Streams in Java"]')!.click();
    fixture.detectChanges();
    Array.from(page.querySelectorAll('button'))
      .find((each) => each.textContent!.trim() === 'Approve selected (1)')!
      .click();
    const approval = http.expectOne('/api/v1/admin/catalog/drafts/approve');
    expect(approval.request.body).toEqual({ ids: [20] });
    approval.flush({ approved: 1, added: 0 });
    http.expectOne('/api/v1/admin/catalog/drafts/pending').flush([]);
    expect(TestBed.inject(ToastService).toasts()[0].message).toBe('Question approved.');
  });

  it('approves the waiting questions of the picked role only', () => {
    const fixture = TestBed.createComponent(CatalogQuestionsComponent);
    const group = (id: number, role: string) => ({
      catalogSubtopicId: id,
      role,
      topic: 'Java',
      name: `Part ${id}`,
      questions: [{ ...question, id: id * 10 }],
    });
    const pending = '/api/v1/admin/catalog/drafts/pending';
    http.expectOne(pending).flush([group(1, 'Tester'), group(2, 'Developer'), group(3, 'Tester')]);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    const labelled = (text: string) => [...page.querySelectorAll('button')].find((each) => each.textContent!.trim() === text);
    const options = () => Array.from(page.querySelectorAll('option'), (each) => each.textContent!.trim());
    expect(options()).toEqual(['All roles (3)', 'Developer (1)', 'Tester (2)']);
    expect(labelled('Approve all')).toBeDefined();

    // A tick on a role that is then hidden must not be approved with the picked one.
    page.querySelector<HTMLInputElement>('input[aria-label="Select Part 2 in Java"]')!.click();
    const select = page.querySelector('select')!;
    select.value = 'Tester';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(page.querySelectorAll('section').length).toBe(2);
    expect(labelled('Approve selected (0)')!.disabled).toBe(true);
    expect(labelled('Approve all')).toBeUndefined();

    labelled('Approve this role')!.click();
    const approval = http.expectOne('/api/v1/admin/catalog/drafts/approve');
    expect(approval.request.body).toEqual({ ids: [10, 30] });
    approval.flush({ approved: 2, added: 0 });
    http.expectOne(pending).flush([group(2, 'Developer')]);
    fixture.detectChanges();

    // Nothing of the role waits any more, so the list goes back to all roles.
    expect(options()).toEqual(['All roles (1)', 'Developer (1)']);
    expect(labelled('Approve all')).toBeDefined();
    expect(page.querySelectorAll('section').length).toBe(1);
  });

  it('lists approved roles without topics first, then waiting ones, and approves all of those', () => {
    const fixture = TestBed.createComponent(CatalogRolesComponent);
    http.expectOne('/api/v1/admin/catalog/writing').flush([]);
    const role = (id: number, visible: boolean) => ({ id, name: `Role ${id}`, visible, topics: [] });
    const full = { ...role(4, true), topics: [{ id: 9, name: 'Java', visible: true, questionCount: 1 }] };
    http.expectOne(visibility).flush([full, role(1, false), role(2, true), role(3, false)]);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;

    expect(Array.from(page.querySelectorAll('section strong'), (each) => each.textContent)).toEqual([
      'Role 2',
      'Role 3',
      'Role 1',
      'Role 4',
    ]);
    Array.from(page.querySelectorAll('button'))
      .find((each) => each.textContent!.trim() === 'Approve all')!
      .click();
    const approval = http.expectOne('/api/v1/admin/catalog/tracks/approve');
    expect(approval.request.body).toEqual({ ids: [3, 1] });
    approval.flush(null);
    http.expectOne(visibility).flush([role(1, true)]);
  });

  it('writes what a role is missing and can stop it', () => {
    const fixture = TestBed.createComponent(CatalogRolesComponent);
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
    page.querySelector<HTMLButtonElement>('button[aria-label="Write 1 pending for Tester"]')!.click();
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
