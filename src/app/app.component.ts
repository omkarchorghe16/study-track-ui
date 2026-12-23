import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-root',
  standalone: true,
  // Angular 22 defaults to OnPush; an OnPush root that is never marked dirty stops change detection
  // from reaching routed pages, so the root stays Eager (as in Folio Pro).
  // Project rule: the root stays Eager for pages that update plain fields in HTTP callbacks.
  // eslint-disable-next-line @angular-eslint/prefer-on-push-component-change-detection
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [RouterOutlet],
  template: `<router-outlet></router-outlet>`,
})
export class AppComponent {}
