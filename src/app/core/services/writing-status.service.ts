import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { Observable, Subscription, timer } from 'rxjs';
import { RoleWriting, SubtopicWriting } from '../models/catalog.models';
import { apiErrorMessage } from './api-error';
import { CatalogService } from './catalog.service';
import { ToastService } from './toast.service';

const POLL_MS = 3000;

export function subtopicsOf(state: RoleWriting): SubtopicWriting[] {
  return state.topics.flatMap((topic) => topic.subtopics);
}

export function isWriting(state: RoleWriting): boolean {
  return state.running || state.topics.some((topic) => topic.running);
}

/**
 * What each role has saved and what the API is writing, shared by the admin page and the notifications. It follows the
 * running jobs on any page; the jobs themselves run in the API.
 */
@Injectable({ providedIn: 'root' })
export class WritingStatusService {
  private readonly catalogService = inject(CatalogService);
  private readonly toastService = inject(ToastService);
  private poll?: Subscription;
  private request?: Subscription;

  /** By role id. */
  readonly states = signal<ReadonlyMap<number, RoleWriting>>(new Map());
  /** Roles asked to stop, until the answer already asked for is saved. */
  readonly stopping = signal<ReadonlySet<number>>(new Set());
  /** Goes up when topics or questions were saved, so lists of them can reload. */
  readonly saved = signal(0);
  /** Roles being written. A job that stopped early is not reported: what it saved stays. */
  readonly noteworthy = computed(() => [...this.states().values()].filter(isWriting));
  readonly writing = computed(() => this.noteworthy().length);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stopFollowing());
  }

  refresh(): void {
    this.stopFollowing();
    this.request = this.catalogService.listWriting().subscribe({
      next: (states) => this.apply(states),
      error: (error: unknown) => this.toastService.showError(apiErrorMessage(error, 'Could not read the writing progress.')),
    });
  }

  /** Each press is its own job in the API, so several run side by side. */
  start(trackId: number, topicId?: number, topicsOnly?: boolean): void {
    const request = this.catalogService.startWriting(trackId, topicId, topicsOnly);
    if (topicsOnly) {
      // Generating topics never reports a failure on screen.
      request.subscribe({ next: () => this.refresh(), error: () => this.refresh() });
    } else {
      this.follow(request, 'Could not start writing.');
    }
  }

  stop(trackId: number, topicId?: number): void {
    this.stopping.update((ids) => new Set(ids).add(trackId));
    this.follow(this.catalogService.stopWriting(trackId, topicId), 'Could not stop the writing.');
  }

  private follow(request: Observable<void>, failure: string): void {
    request.subscribe({
      next: () => this.refresh(),
      error: (error: unknown) => this.toastService.showError(apiErrorMessage(error, failure)),
    });
  }

  private apply(states: RoleWriting[]): void {
    const before = this.states();
    this.states.set(new Map(states.map((state) => [state.trackId, state])));
    const count = (state: RoleWriting) => `${state.topics.length}:${subtopicsOf(state).filter((subtopic) => subtopic.questions).length}`;
    if (states.some((state) => before.has(state.trackId) && count(before.get(state.trackId)!) !== count(state))) {
      this.saved.update((times) => times + 1);
    }
    const running = new Set(states.filter(isWriting).map((state) => state.trackId));
    this.stopping.update((ids) => new Set([...ids].filter((id) => running.has(id))));
    if (running.size) {
      this.poll = timer(POLL_MS).subscribe(() => this.refresh());
    }
  }

  private stopFollowing(): void {
    this.poll?.unsubscribe();
    this.request?.unsubscribe();
  }
}
