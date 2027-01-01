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

  it('switches between dark and light and remembers it', () => {
    const theme = TestBed.inject(ThemeService);
    theme.applyStoredTheme();
    expect(theme.shown()).toBe('dark');

    theme.toggleMode();
    expect(document.documentElement.dataset['theme']).toBe('light');
    expect(localStorage.getItem('studytrack.theme')).toBe('light');

    theme.toggleMode();
    expect(document.documentElement.dataset['theme']).toBe('dark');
  });

  it('switches away from what the system shows', () => {
    const theme = TestBed.inject(ThemeService);
    theme.changeMode('system');
    const before = theme.shown();
    theme.toggleMode();
    expect(theme.shown()).not.toBe(before);
    expect(theme.mode()).not.toBe('system');
  });
});
