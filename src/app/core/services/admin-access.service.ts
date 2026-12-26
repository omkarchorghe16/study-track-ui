import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, ReplaySubject, catchError, defer, map, of, share, tap } from 'rxjs';
import { UsersService } from './users.service';

/** Whether the current user may edit and delete content. False until known; the API enforces the same rule. */
@Injectable({ providedIn: 'root' })
export class AdminAccessService {
  private readonly usersService = inject(UsersService);
  private readonly admin = signal(false);
  readonly isAdmin = computed(() => this.admin());

  /** One request for everyone who asks. A failed one is not kept, so the next page asks again. */
  private readonly answer = defer(() => this.usersService.getCurrentUser()).pipe(
    map((user) => user.admin),
    tap((admin) => this.admin.set(admin)),
    share({ connector: () => new ReplaySubject<boolean>(1), resetOnComplete: false, resetOnRefCountZero: false }),
  );

  constructor() {
    this.check().subscribe();
  }

  /** Emits once the answer is known; false when the user cannot be read. */
  check(): Observable<boolean> {
    return this.answer.pipe(catchError(() => of(false)));
  }
}
