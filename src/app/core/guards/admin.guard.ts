import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { AdminAccessService } from '../services/admin-access.service';
import { ToastService } from '../services/toast.service';

/** Sends everyone but an admin to the dashboard, saying why. The API checks the admin right on every call too. */
export const adminGuard: CanActivateFn = () => {
  const router = inject(Router);
  const toastService = inject(ToastService);
  return inject(AdminAccessService)
    .check()
    .pipe(
      map((admin) => {
        if (admin) {
          return true;
        }
        toastService.showError('Only an admin can use that page.');
        return router.createUrlTree(['/dashboard']);
      }),
    );
};
