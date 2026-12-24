import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AddTopicDialogComponent } from './add-topic-dialog.component';

describe('AddTopicDialogComponent', () => {
  it('adds the topic to the role', async () => {
    // jsdom has no modal dialogs.
    HTMLDialogElement.prototype.showModal ??= function () {
      this.open = true;
    };
    HTMLDialogElement.prototype.close ??= function () {
      this.open = false;
    };
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(AddTopicDialogComponent);
    fixture.componentRef.setInput('roleId', 4);
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    const name = page.querySelector<HTMLInputElement>('input[name="name"]')!;
    name.value = ' Kafka ';
    name.dispatchEvent(new Event('input'));

    page.querySelector('form')!.dispatchEvent(new Event('submit'));

    expect(http.expectOne('/api/v1/admin/catalog/tracks/4/topics').request.body).toEqual({ name: 'Kafka', description: null });
  });
});
