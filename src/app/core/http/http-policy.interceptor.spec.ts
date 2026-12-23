import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { clearHttpCache, httpPolicyInterceptor } from './http-policy.interceptor';

describe('httpPolicyInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([httpPolicyInterceptor])), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    clearHttpCache();
  });

  afterEach(() => {
    backend.verify();
    vi.useRealTimers();
  });

  it('sends the same read once and keeps a stable one until a write', () => {
    const answers: unknown[] = [];
    const ask = () => http.get('/api/v1/catalog/tracks').subscribe((body) => answers.push(body));
    ask();
    ask();
    backend.expectOne('/api/v1/catalog/tracks').flush([1]);
    ask();
    expect(answers).toEqual([[1], [1], [1]]);

    http.post('/api/v1/topics', {}).subscribe();
    backend.expectOne('/api/v1/topics').flush({});
    ask();
    backend.expectOne('/api/v1/catalog/tracks').flush([2]);
    expect(answers.at(-1)).toEqual([2]);
  });

  it('tries a read again when the API is not reachable, but never a write', () => {
    vi.useFakeTimers();
    let body: unknown;
    http.get('/api/v1/topics').subscribe((answer) => (body = answer));
    backend.expectOne('/api/v1/topics').flush('', { status: 502, statusText: 'Bad Gateway' });
    vi.advanceTimersByTime(300);
    backend.expectOne('/api/v1/topics').flush(['ok']);
    expect(body).toEqual(['ok']);

    let failed = false;
    http.post('/api/v1/topics', {}).subscribe({ error: () => (failed = true) });
    backend.expectOne('/api/v1/topics').flush('', { status: 502, statusText: 'Bad Gateway' });
    vi.advanceTimersByTime(5000);
    expect(failed).toBe(true);
  });
});
