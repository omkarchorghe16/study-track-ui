import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { UsersService } from '../../core/services/users.service';
import { ShellComponent } from '../../shared/components/shell/shell.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';
import { AI_ARROWS, AI_BOXES, ENVIRONMENTS, FLOW_ARROWS, FLOW_BOXES, RULES, SYSTEM_ARROWS, SYSTEM_BOXES } from './architecture.content';
import { FlowDiagramComponent } from './flow-diagram.component';

/** Admin only: how StudyTrack is built, how content reaches a learner, and the business rules in force. */
@Component({
  selector: 'app-architecture',
  imports: [EmptyStateComponent, FlowDiagramComponent, RouterLink, ShellComponent],
  template: `
    <app-shell>
      <section class="page-shell">
        <header class="page-header">
          <div>
            <p><a class="inline-link" routerLink="/admin">← Back to Admin</a></p>
            <h1>Architecture</h1>
            <p>How StudyTrack works, and the rules you may want to change.</p>
          </div>
        </header>
        @if (isAdmin() === false) {
          <app-empty-state><p>Only an admin can use this page.</p></app-empty-state>
        } @else if (isAdmin()) {
          <section class="card" aria-labelledby="flow-heading">
            <h2 id="flow-heading">1. From catalog to learner</h2>
            <app-flow-diagram name="flow" [height]="320" [boxes]="flowBoxes" [arrows]="flowArrows" />
          </section>
          <section class="card" aria-labelledby="rules-heading">
            <h2 id="rules-heading">2. Rules in force today</h2>
            <table>
              <thead>
                <tr>
                  <th scope="col">Rule</th>
                  <th scope="col">What happens</th>
                </tr>
              </thead>
              <tbody>
                @for (each of rules; track each.rule) {
                  <tr>
                    <th scope="row">{{ each.rule }}</th>
                    <td>{{ each.today }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </section>
          <section class="card" aria-labelledby="system-heading">
            <h2 id="system-heading">3. System</h2>
            <app-flow-diagram name="system" [height]="230" [boxes]="systemBoxes" [arrows]="systemArrows" />
          </section>
          <section class="card" aria-labelledby="ai-heading">
            <h2 id="ai-heading">4. Every AI call</h2>
            <app-flow-diagram name="ai" [height]="80" [boxes]="aiBoxes" [arrows]="aiArrows" />
          </section>
          <section class="card" aria-labelledby="run-heading">
            <h2 id="run-heading">5. Where it runs</h2>
            <table>
              <thead>
                <tr>
                  <th scope="col">Where</th>
                  <th scope="col">App</th>
                  <th scope="col">API port</th>
                  <th scope="col">Data</th>
                </tr>
              </thead>
              <tbody>
                @for (each of environments; track each.name) {
                  <tr>
                    <th scope="row">{{ each.name }}</th>
                    <td>{{ each.app }}</td>
                    <td>{{ each.api }}</td>
                    <td>{{ each.data }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </section>
        } @else {
          <p class="skeleton" role="status">Loading…</p>
        }
      </section>
    </app-shell>
  `,
  styles: `
    .card {
      padding: 18px 20px;
      margin-bottom: 16px;
      overflow-x: auto;
    }
    h2 {
      margin: 0 0 12px;
      font-size: 1rem;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.84rem;
    }
    th,
    td {
      padding: 8px 12px 8px 0;
      border-bottom: 1px solid var(--border);
      text-align: left;
      vertical-align: top;
    }
  `,
})
export class ArchitectureComponent {
  protected readonly flowBoxes = FLOW_BOXES;
  protected readonly flowArrows = FLOW_ARROWS;
  protected readonly systemBoxes = SYSTEM_BOXES;
  protected readonly systemArrows = SYSTEM_ARROWS;
  protected readonly aiBoxes = AI_BOXES;
  protected readonly aiArrows = AI_ARROWS;
  protected readonly rules = RULES;
  protected readonly environments = ENVIRONMENTS;
  /** Null while the current user is being read. */
  protected readonly isAdmin = signal<boolean | null>(null);

  constructor() {
    inject(UsersService)
      .getCurrentUser()
      .subscribe({
        next: (user) => this.isAdmin.set(user.admin),
        error: () => this.isAdmin.set(false),
      });
  }
}
