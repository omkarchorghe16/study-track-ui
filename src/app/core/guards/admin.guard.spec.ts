import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { ToastService } from '../services/toast.service';
import { adminGuard } from './admin.guard';

@Component({ template: 'page' })
class PageComponent {}

async function open(admin: boolean): Promise<string> {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([
        { path: 'admin', component: PageComponent, canActivate: [adminGuard] },
        { path: 'dashboard', component: PageComponent },
      ]),
    ],
  });
  const harness = await RouterTestingHarness.create();
  const opened = harness.navigateByUrl('/admin');
  const http = TestBed.inject(HttpTestingController);
  await vi.waitFor(() => http.expectOne('/api/v1/users/me').flush({ id: 1, displayName: 'Tester', admin }));
  await opened;
  return TestBed.inject(Router).url;
}

describe('adminGuard', () => {
  it('lets an admin in', async () => {
    expect(await open(true)).toBe('/admin');
  });

  it('sends anyone else to the dashboard and says why', async () => {
    expect(await open(false)).toBe('/dashboard');
    expect(TestBed.inject(ToastService).toasts()[0].message).toContain('Only an admin');
  });
});
