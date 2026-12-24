import { Injectable, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, map, of } from 'rxjs';
import { UsersService } from './users.service';

/** Whether the current user may edit and delete content. False until known; the API enforces the same rule. */
@Injectable({ providedIn: 'root' })
export class AdminAccessService {
  readonly isAdmin = toSignal(
    inject(UsersService)
      .getCurrentUser()
      .pipe(
        map((user) => user.admin),
        catchError(() => of(false)),
      ),
    { initialValue: false },
  );
}
