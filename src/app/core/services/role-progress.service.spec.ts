import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { RoleProgressService } from './role-progress.service';

describe('RoleProgressService', () => {
  const url = '/api/v1/admin/catalog/roles/progress';

  it('counts a role as done once the API no longer lists it, and keeps a failed one', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const http = TestBed.inject(HttpTestingController);
    const service = TestBed.inject(RoleProgressService);

    service.follow([
      { id: 1, name: 'A', status: 'PENDING', active: true },
      { id: 2, name: 'B', status: 'PENDING', active: true },
    ]);
    http.expectOne(url).flush([{ id: 2, name: 'B', status: 'FAILED', message: 'Limit used up', active: false }]);

    expect(service.done()).toBe(1);
    expect(service.finished()).toBe(1);
    expect(service.writing()).toBe(false);
    expect(service.roles()[1]).toMatchObject({ state: 'failed', message: 'Limit used up' });
    http.verify();
  });
});
