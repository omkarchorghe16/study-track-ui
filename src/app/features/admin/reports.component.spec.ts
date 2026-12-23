import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ReportsComponent } from './reports.component';

describe('ReportsComponent', () => {
  it('closes a report and reads the list again', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(ReportsComponent);
    http.expectOne('/api/v1/admin/reports').flush([{ id: 5, itemId: 2, title: 'Why?', note: 'Wrong.', createdAt: '2026-01-01T00:00:00Z' }]);
    fixture.detectChanges();

    (fixture.nativeElement as HTMLElement).querySelector('button')!.click();
    http.expectOne({ method: 'POST', url: '/api/v1/admin/reports/5/resolve' }).flush(null);
    http.expectOne('/api/v1/admin/reports').flush([]);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('No open reports.');
    http.verify();
  });
});
