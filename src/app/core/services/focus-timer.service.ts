import { Injectable, computed, inject, signal } from '@angular/core';
import { ToastService } from './toast.service';

const WORK_SECONDS = 25 * 60;
const BREAK_SECONDS = 5 * 60;

/** A 25 minute study, 5 minute break timer that keeps running while you move between pages. */
@Injectable({ providedIn: 'root' })
export class FocusTimerService {
  private readonly toastService = inject(ToastService);
  private handle: ReturnType<typeof setInterval> | null = null;
  /** When the current period ends; counting from the clock stays right in a background tab. */
  private endsAt = 0;

  readonly onBreak = signal(false);
  readonly running = signal(false);
  readonly secondsLeft = signal(WORK_SECONDS);
  readonly label = computed(() => {
    const seconds = this.secondsLeft();
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  });

  toggle(): void {
    if (this.running()) {
      this.stop();
      return;
    }
    this.endsAt = Date.now() + this.secondsLeft() * 1000;
    this.running.set(true);
    this.handle = setInterval(() => this.tick(), 500);
  }

  reset(): void {
    this.stop();
    this.onBreak.set(false);
    this.secondsLeft.set(WORK_SECONDS);
  }

  private tick(): void {
    this.secondsLeft.set(Math.max(0, Math.ceil((this.endsAt - Date.now()) / 1000)));
    if (this.secondsLeft() > 0) {
      return;
    }
    this.stop();
    this.onBreak.update((value) => !value);
    this.secondsLeft.set(this.onBreak() ? BREAK_SECONDS : WORK_SECONDS);
    this.toastService.showSuccess(this.onBreak() ? 'Time for a 5 minute break.' : 'Break over. Ready for the next 25 minutes?');
  }

  private stop(): void {
    if (this.handle !== null) {
      clearInterval(this.handle);
      this.handle = null;
    }
    this.running.set(false);
  }
}
