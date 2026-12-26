import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AdminAccessService } from './admin-access.service';

describe('AdminAccessService', () => {
  let http: HttpTestingController;
  let access: AdminAccessService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    access = TestBed.inject(AdminAccessService);
  });

  it('asks once for everyone and keeps the answer', () => {
    const answers: boolean[] = [];
    access.check().subscribe((admin) => answers.push(admin));
    expect(access.isAdmin()).toBe(false);

    http.expectOne('/api/v1/users/me').flush({ id: 1, displayName: 'Tester', admin: true });
    access.check().subscribe((admin) => answers.push(admin));

    http.expectNone('/api/v1/users/me');
    expect(answers).toEqual([true, true]);
    expect(access.isAdmin()).toBe(true);
  });

  it('is not an admin when the user cannot be read, and asks again next time', () => {
    http.expectOne('/api/v1/users/me').error(new ProgressEvent('error'));
    expect(access.isAdmin()).toBe(false);

    access.check().subscribe();
    http.expectOne('/api/v1/users/me').flush({ id: 1, displayName: 'Tester', admin: true });
    expect(access.isAdmin()).toBe(true);
  });
});
