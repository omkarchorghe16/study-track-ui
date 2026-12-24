import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { Subscription, timer } from 'rxjs';
import { RoleProgress } from '../models/catalog.models';
import { apiErrorMessage } from './api-error';
import { CatalogService } from './catalog.service';

const POLL_MS = 3000;

export type RoleState = 'done' | 'writing' | 'failed' | 'stopped';

/** Follows the roles whose topics the API writes in the background, on whichever page the admin is. */
@Injectable({ providedIn: 'root' })
export class RoleProgressService {
  private readonly catalogService = inject(CatalogService);
  private next?: Subscription;
  private request?: Subscription;

  /** Roles shown in the panel; one that the API no longer lists is done. */
  readonly roles = signal<{ id: number; name: string; state: RoleState; message?: string }[]>([]);
  readonly minimized = signal(false);
  readonly error = signal<string | null>(null);
  /** Goes up each time a role finishes, so lists of roles can reload. */
  readonly finished = signal(0);
  readonly done = computed(() => this.roles().filter((role) => role.state === 'done').length);
  readonly writing = computed(() => this.roles().some((role) => role.state === 'writing'));

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  /** Adds roles just saved to the panel and follows them. */
  follow(saved: RoleProgress[]): void {
    const ids = new Set(saved.map((role) => role.id));
    this.roles.update((list) => [...list.filter((role) => !ids.has(role.id)), ...saved.map(toShown)]);
    this.minimized.set(false);
    this.refresh();
  }

  /** Reads where things stand, and again shortly while something is being written. */
  refresh(): void {
    this.stop();
    this.request = this.catalogService.listRoleProgress().subscribe({
      next: (open) => this.apply(open),
      error: (error: unknown) => {
        this.error.set(apiErrorMessage(error, 'Could not read the progress of the new roles.'));
        this.schedule();
      },
    });
  }

  retry(id: number): void {
    this.catalogService.retryRoleTopics(id).subscribe({
      next: (role) => this.follow([role]),
      error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Could not try again.')),
    });
  }

  dismiss(): void {
    this.stop();
    this.roles.set([]);
    this.error.set(null);
  }

  private apply(open: RoleProgress[]): void {
    this.error.set(null);
    const byId = new Map(open.map((role) => [role.id, toShown(role)]));
    const shown = this.roles().map((role) => byId.get(role.id) ?? { id: role.id, name: role.name, state: 'done' as const });
    const known = new Set(shown.map((role) => role.id));
    const before = this.done();
    this.roles.set([...shown, ...[...byId.values()].filter((role) => !known.has(role.id))]);
    if (this.done() > before) {
      this.finished.update((count) => count + 1);
    }
    this.schedule();
  }

  private schedule(): void {
    if (this.writing()) {
      this.next = timer(POLL_MS).subscribe(() => this.refresh());
    }
  }

  private stop(): void {
    this.next?.unsubscribe();
    this.request?.unsubscribe();
  }
}

function toShown(role: RoleProgress): { id: number; name: string; state: RoleState; message?: string } {
  const state: RoleState = role.status === 'FAILED' ? 'failed' : role.active ? 'writing' : 'stopped';
  return { id: role.id, name: role.name, state, message: role.message };
}
