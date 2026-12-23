import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { apiErrorMessage } from './api-error';

describe('apiErrorMessage', () => {
  it('shows what the API said for a 4xx, without doubling the full stop', () => {
    const error = new HttpErrorResponse({ status: 429, error: { message: 'Too many requests. Try again in 5 seconds.' } });
    expect(apiErrorMessage(error, 'Could not save.')).toBe('Could not save. Too many requests. Try again in 5 seconds.');
  });

  it('names the request for a failure of the API itself', () => {
    const error = new HttpErrorResponse({ status: 500, headers: new HttpHeaders({ 'X-Request-ID': 'abc123' }) });
    expect(apiErrorMessage(error, 'Could not save.')).toBe('Could not save. Reference: abc123.');
  });
});
