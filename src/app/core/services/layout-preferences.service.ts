import { Injectable, signal } from '@angular/core';

/** Which side menus the user has minimised, remembered in this browser. */
@Injectable({ providedIn: 'root' })
export class LayoutPreferencesService {
  readonly navMinimised = signal(read('study-track.nav-minimised'));
  readonly subtopicsMinimised = signal(read('study-track.subtopics-minimised'));

  toggleNav(): void {
    this.navMinimised.update((value) => !value);
    save('study-track.nav-minimised', this.navMinimised());
  }

  toggleSubtopics(): void {
    this.subtopicsMinimised.update((value) => !value);
    save('study-track.subtopics-minimised', this.subtopicsMinimised());
  }
}

// Storage can be switched off in the browser; the menus then just start open.
function read(key: string): boolean {
  try {
    return localStorage.getItem(key) === 'true';
  } catch {
    return false;
  }
}

function save(key: string, value: boolean): void {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // Not remembered, which is all that is lost.
  }
}
