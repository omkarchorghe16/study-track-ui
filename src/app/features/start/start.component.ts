import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { ShellComponent } from '../../shared/components/shell/shell.component';
import { RolePickerComponent } from './role-picker.component';

/** Changes the roles of the user and adds their topics at any time; the dashboard shows the same picker on a first visit. */
@Component({
  selector: 'app-start',
  imports: [ShellComponent, RolePickerComponent],
  template: `
    <app-shell>
      <section class="page-shell">
        <header class="page-header">
          <div>
            <h1>Add a role</h1>
            <p>Your roles are ticked. Pick or unpick any; each change is saved at once. Then add the topics you want.</p>
          </div>
        </header>
        <app-role-picker (done)="finish()" />
      </section>
    </app-shell>
  `,
})
export class StartComponent {
  private readonly router = inject(Router);

  protected finish(): void {
    void this.router.navigate(['/dashboard']);
  }
}
