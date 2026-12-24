import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AiControlsComponent } from './ai-controls.component';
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

  it('lists subtopics with counts only and asks before deleting one', () => {
    const fixture = TestBed.createComponent(CatalogContentComponent);
    http
      .expectOne('/api/v1/admin/catalog/visibility')
      .flush([{ id: 1, name: 'Developer', visible: true, topics: [{ id: 9, name: 'Java' }] }]);
    http.expectOne('/api/v1/admin/catalog/topics/9/content').flush([
      {
        catalogSubtopicId: 3,
        path: 'Basics',
        visible: true,
        questions: [{ id: 7, question: 'Why?', answer: 'Because.', difficulty: 'EASY', type: 'THEORY', draft: false, visible: true }],
      },
    ]);
    fixture.detectChanges();

    const page = fixture.nativeElement as HTMLElement;
    expect(page.textContent).toContain('(1 question)');
    expect(page.textContent).not.toContain('Why?');
    const buttons = () => Array.from(page.querySelectorAll('button'));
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
  });

  it('expands only the roles with something left to approve', () => {
    const fixture = TestBed.createComponent(CatalogVisibilityComponent);
    const topic = (id: number, visible: boolean) => ({ id, name: `Topic ${id}`, visible, questionCount: 0 });
    http.expectOne('/api/v1/admin/catalog/visibility').flush([
      { id: 1, name: 'Done', visible: true, topics: [topic(1, true)] },
      { id: 2, name: 'Waiting', visible: true, topics: [topic(2, false)] },
    ]);
    fixture.detectChanges();

    const page = fixture.nativeElement as HTMLElement;
    const roles = () => Array.from(page.querySelectorAll('button[aria-expanded]'), (button) => button.getAttribute('aria-expanded'));
    expect(roles()).toEqual(['false', 'true']);
    page.querySelector<HTMLButtonElement>('button[aria-expanded]')!.click();
    fixture.detectChanges();
    expect(roles()).toEqual(['true', 'true']);
  });
});
