import { HttpErrorResponse, HttpEvent, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { Observable, finalize, of, retry, share, tap, throwError, timeout, timer } from 'rxjs';

/** A read slower than this is given up. Writes are never timed out: an AI answer takes minutes. */
export const READ_TIMEOUT_MS = 45_000;
/** Pauses before a read is tried again when the API cannot be reached (so at most three tries). */
export const RETRY_DELAYS_MS = [300, 900];
/** How long an answer of a rarely changing read is reused. */
export const STABLE_READ_TTL_MS = 60_000;

/** The shared catalog's tracks and subtopic trees. Its topic lists say what the person added, so they are not kept. */
const STABLE_READS = [/\/api\/v1\/catalog\/tracks$/, /\/api\/v1\/catalog\/topics\/\d+\/subtopics$/];

const kept = new Map<string, { expires: number; response: HttpResponse<unknown> }>();
const inFlight = new Map<string, Observable<HttpEvent<unknown>>>();

/** Forgets every kept answer. */
export function clearHttpCache(): void {
  kept.clear();
  inFlight.clear();
}

/** No answer at all, or a gateway with no API behind it. A timeout is not tried again. */
function isTemporary(error: unknown): boolean {
  return error instanceof HttpErrorResponse && error.statusText !== 'Timeout' && [0, 502, 503, 504].includes(error.status);
}

/**
 * How every call behaves: a read is retried, timed out, sent once when asked twice at the same moment and, if it
 * rarely changes, kept for a minute. Any write empties what was kept. Writes are never retried: a repeated POST
 * could act twice.
 */
export const httpPolicyInterceptor: HttpInterceptorFn = (request, next) => {
  if (request.method !== 'GET') {
    clearHttpCache();
    return next(request).pipe(finalize(() => clearHttpCache()));
  }
  const key = `${request.responseType} ${request.urlWithParams}`;
  const saved = kept.get(key);
  if (saved && saved.expires > Date.now()) {
    // A copy, so a page that changes what it was given cannot change what the next page is given.
    return of(saved.response.clone({ body: structuredClone(saved.response.body) }));
  }
  const running = inFlight.get(key);
  if (running) {
    return running;
  }
  const stable = STABLE_READS.some((pattern) => pattern.test(request.urlWithParams));
  const read: Observable<HttpEvent<unknown>> = next(request).pipe(
    timeout({
      each: READ_TIMEOUT_MS,
      with: () => throwError(() => new HttpErrorResponse({ status: 0, statusText: 'Timeout', url: request.url })),
    }),
    retry({
      count: RETRY_DELAYS_MS.length,
      delay: (error, attempt) => (isTemporary(error) ? timer(RETRY_DELAYS_MS[attempt - 1]) : throwError(() => error)),
    }),
    tap((event) => {
      // Not kept if a write happened while it was on the way: it may be the old answer.
      if (stable && event instanceof HttpResponse && inFlight.get(key) === read) {
        kept.set(key, { expires: Date.now() + STABLE_READ_TTL_MS, response: event.clone({ body: structuredClone(event.body) }) });
      }
    }),
    finalize(() => {
      if (inFlight.get(key) === read) {
        inFlight.delete(key);
      }
    }),
    share(),
  );
  inFlight.set(key, read);
  return read;
};
