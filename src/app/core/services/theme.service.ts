import { DOCUMENT } from '@angular/common';
import { Injectable, computed, inject, signal } from '@angular/core';

/** `system` follows the operating system's light or dark setting. */
export type ThemeMode = 'dark' | 'light' | 'system';

export const THEME_MODES: readonly { value: ThemeMode; label: string }[] = [
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
  { value: 'system', label: 'Same as my system' },
];

/** Colour sets; each has a dark and a light version in `styles/_palettes.scss`. */
export type Palette = 'classic' | 'midnight' | 'mocha' | 'nord';

export const PALETTES: readonly { value: Palette; label: string; hint: string }[] = [
  { value: 'classic', label: 'Classic', hint: 'Neutral grey and blue' },
  { value: 'midnight', label: 'Midnight', hint: 'Near black with indigo' },
  { value: 'mocha', label: 'Mocha', hint: 'Soft pastels, inspired by Catppuccin' },
  { value: 'nord', label: 'Nord', hint: 'Cool blue grey, calm' },
];

export type TextSize = 'normal' | 'large' | 'larger';
export type ReadingWidth = 'normal' | 'wide';

const TEXT_KEY = 'studytrack.text';
const WIDTH_KEY = 'studytrack.width';
const STORAGE_KEY = 'studytrack.theme';
const PALETTE_KEY = 'studytrack.palette';
const DARK_QUERY = '(prefers-color-scheme: dark)';

/**
 * Light or dark colours. The choice is kept in this browser's localStorage (there are no accounts yet)
 * and applied as `data-theme` on <html>; `styles.scss` holds both palettes. Dark is the default.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly darkQuery = this.document.defaultView?.matchMedia?.(DARK_QUERY) ?? null;

  private readonly systemIsLight = signal(this.darkQuery?.matches === false);

  readonly mode = signal<ThemeMode>('dark');

  /** The theme on screen: the chosen one, or the system's when the choice is to follow it. */
  readonly shown = computed<'dark' | 'light'>(() => {
    const mode = this.mode();
    return mode === 'system' ? (this.systemIsLight() ? 'light' : 'dark') : mode;
  });

  readonly palette = signal<Palette>('midnight');

  readonly textSize = signal<TextSize>('normal');
  readonly readingWidth = signal<ReadingWidth>('normal');

  constructor() {
    this.darkQuery?.addEventListener('change', (event) => {
      this.systemIsLight.set(!event.matches);
      this.applyTheme();
    });
  }

  /** Applies the saved choice; called once at startup. */
  applyStoredTheme(): void {
    this.mode.set(readStoredMode(this.document));
    this.palette.set(readStoredPalette(this.document));
    this.textSize.set(readStored(this.document, TEXT_KEY, ['normal', 'large', 'larger']));
    this.readingWidth.set(readStored(this.document, WIDTH_KEY, ['normal', 'wide']));
    this.applyTheme();
  }

  changeMode(mode: ThemeMode): void {
    this.mode.set(mode);
    try {
      this.document.defaultView?.localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      // Storage can be blocked (private mode); the choice then lasts until the page is reloaded.
    }
    this.applyTheme();
  }

  /** The menu's sun and moon button: from the theme on screen to the other one. */
  toggleMode(): void {
    this.changeMode(this.shown() === 'dark' ? 'light' : 'dark');
  }

  changePalette(palette: Palette): void {
    this.palette.set(palette);
    try {
      this.document.defaultView?.localStorage.setItem(PALETTE_KEY, palette);
    } catch {
      // Same as changeMode: without storage the choice lasts until the page is reloaded.
    }
    this.applyTheme();
  }

  changeTextSize(size: TextSize): void {
    this.textSize.set(size);
    this.remember(TEXT_KEY, size);
  }

  changeReadingWidth(width: ReadingWidth): void {
    this.readingWidth.set(width);
    this.remember(WIDTH_KEY, width);
  }

  private remember(key: string, value: string): void {
    try {
      this.document.defaultView?.localStorage.setItem(key, value);
    } catch {
      // Without storage the choice lasts until the page is reloaded.
    }
    this.applyTheme();
  }

  private applyTheme(): void {
    this.document.documentElement.dataset['theme'] = this.shown();
    this.document.documentElement.dataset['palette'] = this.palette();
    this.document.documentElement.dataset['text'] = this.textSize();
    this.document.documentElement.dataset['width'] = this.readingWidth();
  }
}

/** The stored value if it is one of those allowed, otherwise the first. */
function readStored<T extends string>(document: Document, key: string, allowed: readonly T[]): T {
  try {
    const stored = document.defaultView?.localStorage.getItem(key);
    return allowed.find((each) => each === stored) ?? allowed[0];
  } catch {
    return allowed[0];
  }
}

function readStoredPalette(document: Document): Palette {
  try {
    const stored = document.defaultView?.localStorage.getItem(PALETTE_KEY);
    return PALETTES.find((each) => each.value === stored)?.value ?? 'midnight';
  } catch {
    return 'midnight';
  }
}

function readStoredMode(document: Document): ThemeMode {
  try {
    const stored = document.defaultView?.localStorage.getItem(STORAGE_KEY);
    return stored === 'light' || stored === 'system' || stored === 'dark' ? stored : 'dark';
  } catch {
    return 'dark';
  }
}
