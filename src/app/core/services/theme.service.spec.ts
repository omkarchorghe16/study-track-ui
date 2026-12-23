import { TestBed } from '@angular/core/testing';
import { ThemeService } from './theme.service';

describe('ThemeService', () => {
  afterEach(() => localStorage.clear());

  it('applies a chosen palette and restores it at startup', () => {
    TestBed.inject(ThemeService).changePalette('mocha');
    expect(document.documentElement.dataset['palette']).toBe('mocha');

    TestBed.resetTestingModule();
    const restored = TestBed.inject(ThemeService);
    restored.applyStoredTheme();
    expect(restored.palette()).toBe('mocha');
  });
});
