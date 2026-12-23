import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { ShellComponent } from '../../shared/components/shell/shell.component';
import { RolePickerComponent } from './role-picker.component';

/** Sets up topics for a role at any time; the dashboard shows the same picker on a first visit. */
@Component({
  selector: 'app-start',
  imports: [ShellComponent, RolePickerComponent],
  template: `
    <app-shell>
      <section class="page-shell">
        <header class="page-header">
          <div>
            <h1>Set up for a role</h1>
            <p>Pick a role and the topics you want. You can add or remove topics later.</p>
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
