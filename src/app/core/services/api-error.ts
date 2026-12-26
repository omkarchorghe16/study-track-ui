import { HttpErrorResponse } from '@angular/common/http';

/** Error body of study-track-api; details maps field names to validation messages. */
interface ApiError {
  message?: string;
  details?: Record<string, string>;
}

/** User-facing text for a failed study-track-api call: the API's own message for 4xx, else the fallback. */
export function apiErrorMessage(error: unknown, fallback: string): string {
  if (!(error instanceof HttpErrorResponse)) {
    return fallback;
  }
  // 0: nothing answered. 502, 503, 504: the proxy in front of the API is running but the API is not.
  if ([0, 502, 503, 504].includes(error.status)) {
    return `${fallback} StudyTrack's server is not reachable. Try again in a moment.`;
  }
  if (error.status >= 400 && error.status < 500) {
    const body = error.error as ApiError | null;
    const detail = Object.entries(body?.details ?? {})[0];
    const message = detail ? `${detail[0]} ${detail[1]}` : body?.message;
    return message ? `${fallback} ${message.replace(/\.$/, '')}.` : fallback;
  }
  // A failure of the API itself: its request ID finds the matching log lines.
  const reference = error.headers.get('X-Request-ID');
  return reference ? `${fallback} Reference: ${reference}.` : fallback;
}
