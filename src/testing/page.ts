import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

/** A page under test with its backend stubbed: made-up answers by path, controls by what the user reads. */
export class TestPage<T> {
  readonly http = TestBed.inject(HttpTestingController);
  readonly element: HTMLElement;

  constructor(readonly fixture: ComponentFixture<T>) {
    this.element = fixture.nativeElement as HTMLElement;
  }

  get text(): string {
    return (this.element.textContent ?? '').replace(/\s+/g, ' ');
  }

  /** Requests waiting for this method and path, whatever their query. */
  requests(method: string, path: string): TestRequest[] {
    return this.http.match((request) => request.method === method && request.url === `/api/v1${path}`);
  }

  /** Answers every request waiting for the path (at least one must be) and redraws. Returns the last of them. */
  async answer(method: string, path: string, body: unknown): Promise<TestRequest> {
    const waiting = this.requests(method, path);
    expect(waiting.length, `${method} ${path}`).toBeGreaterThan(0);
    waiting.forEach((request) => request.flush(body as object));
    await this.settle();
    return waiting.at(-1)!;
  }

  async fail(method: string, path: string, status: number, message = ''): Promise<void> {
    const waiting = this.requests(method, path);
    expect(waiting.length, `${method} ${path}`).toBeGreaterThan(0);
    waiting.forEach((request) => request.flush({ message }, { status, statusText: 'Failed' }));
    await this.settle();
  }

  /** The button or link with this accessible name (its label, or else its text). */
  control<E extends HTMLElement = HTMLButtonElement>(name: string): E {
    const found = this.find<E>(name);
    if (!found) {
      throw new Error(`No control named “${name}” in: ${this.text}`);
    }
    return found;
  }

  find<E extends HTMLElement = HTMLButtonElement>(name: string): E | undefined {
    return Array.from(this.element.querySelectorAll<E>('button, a, input, select, textarea')).find(
      (each) => (each.getAttribute('aria-label') ?? each.textContent ?? '').replace(/\s+/g, ' ').trim() === name,
    );
  }

  async click(name: string): Promise<void> {
    this.control(name).click();
    await this.settle();
  }

  async type(field: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement, value: string): Promise<void> {
    field.value = value;
    field.dispatchEvent(new Event(field instanceof HTMLSelectElement ? 'change' : 'input'));
    await this.settle();
  }

  /** Lets the page draw itself, without telling it to: a page that forgets to say it changed stays as it was. */
  async settle(): Promise<void> {
    await this.fixture.whenStable();
  }
}

export async function openPage<T>(component: Type<T>, inputs: Record<string, unknown> = {}): Promise<TestPage<T>> {
  // jsdom has no modal dialogs.
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.open = false;
  };
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
  const fixture = TestBed.createComponent(component);
  Object.entries(inputs).forEach(([name, value]) => fixture.componentRef.setInput(name, value));
  fixture.autoDetectChanges();
  const page = new TestPage(fixture);
  await page.settle();
  return page;
}
