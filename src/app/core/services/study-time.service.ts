import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { StatsService } from './stats.service';

export const REPORT_EVERY_SECONDS = 60;
/** With no key, click, scroll or pointer move for this long, the time no longer counts. */
const IDLE_AFTER_MS = 3 * 60 * 1000;
const STUDY_PAGES = /^\/(study|subtopics|items|topics|practice|interview|documents)(\/|\?|$)/;
const ACTIVITY = ['keydown', 'pointerdown', 'pointermove', 'scroll'];

/** Counts the minutes spent on study pages: the window in front, and the user doing something in it. */
@Injectable({ providedIn: 'root' })
export class StudyTimeService {
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly stats = inject(StatsService);
  private lastActive = Date.now();

  constructor() {
    const active = () => (this.lastActive = Date.now());
    // Not passive: the app's change detection shares one browser listener per event, and the search shortcut must be
    // able to stop the browser's own.
    ACTIVITY.forEach((type) => this.document.addEventListener(type, active, true));
    const timer = setInterval(() => this.report(), REPORT_EVERY_SECONDS * 1000);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(timer);
      ACTIVITY.forEach((type) => this.document.removeEventListener(type, active, true));
    });
  }

  private report(): void {
    const studying =
      STUDY_PAGES.test(this.router.url) &&
      this.document.visibilityState === 'visible' &&
      this.document.hasFocus() &&
      Date.now() - this.lastActive < IDLE_AFTER_MS;
    if (studying) {
      // A minute that cannot be sent is lost; it is not worth interrupting anyone for.
      this.stats.addStudyTime(REPORT_EVERY_SECONDS).subscribe({ error: () => undefined });
    }
  }
}
