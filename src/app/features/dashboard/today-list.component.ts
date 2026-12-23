import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';
import { StudyGoal, TopicProgress, WeakArea } from '../../core/models/stats.models';
import { StatsService } from '../../core/services/stats.service';

interface Task {
  text: string;
  detail: string;
  link: (string | number)[];
}

/** What to do now, in order: due cards, new questions at the goal's pace, then the weakest subtopic. */
@Component({
  selector: 'app-today-list',
  imports: [RouterLink],
  template: `
    <article class="card today-list" aria-labelledby="next-heading">
      <h2 id="next-heading" class="eyebrow">Today</h2>
      <ol>
        @for (task of tasks(); track task.text) {
          <li>
            <span
              >{{ task.text }} <small class="text-muted">{{ task.detail }}</small></span
            >
            <a class="btn btn-small" [routerLink]="task.link" [attr.aria-label]="'Start: ' + task.text">Start</a>
          </li>
        }
      </ol>
    </article>
  `,
  styles: `
    .today-list {
      padding: 18px 20px;
      margin-bottom: 16px;
    }
    ol {
      margin: 10px 0 0;
      padding-left: 20px;
      display: grid;
      gap: 10px;
    }
    li span {
      display: inline-block;
      margin-right: 12px;
    }
  `,
})
export class TodayListComponent {
  private readonly stats = inject(StatsService);

  readonly topics = input.required<readonly TopicProgress[]>();

  private readonly goal = signal<StudyGoal | null>(null);
  private readonly weakest = signal<WeakArea | null>(null);

  protected readonly tasks = computed<Task[]>(() => {
    const tasks: Task[] = this.topics()
      .filter((topic) => topic.dueCount > 0)
      .slice(0, 2)
      .map((topic) => ({ text: `Review ${count(topic.dueCount, 'due card')}`, detail: topic.name, link: ['/study', topic.id] }));
    const fresh = this.topics().find((topic) => topic.newCount > 0);
    if (fresh) {
      const goal = this.goal();
      const wanted = Math.min(goal?.questionsPerDay || 10, fresh.newCount);
      tasks.push({
        text: `Learn ${count(wanted, 'new question')}`,
        detail: goal?.questionsPerDay ? `${fresh.name}, to stay on your goal` : fresh.name,
        link: ['/study', fresh.id],
      });
    }
    const weak = this.weakest();
    if (weak) {
      tasks.push({
        text: `Revise ${weak.subtopicName}`,
        detail: `${weak.weakness}% shaky`,
        link: ['/subtopics', weak.subtopicId, 'study'],
      });
    }
    return tasks.length ? tasks : [{ text: 'Take a practice test', detail: 'Nothing is due', link: ['/practice'] }];
  });

  constructor() {
    // Read again whenever the dashboard reloads its numbers. Either one failing only leaves its line out.
    effect(() => {
      this.topics();
      untracked(() => this.load());
    });
  }

  private load(): void {
    forkJoin([
      this.stats.getStudyGoal().pipe(catchError(() => of(null))),
      this.stats.listWeakAreas().pipe(catchError(() => of([]))),
    ]).subscribe(([goal, weak]) => {
      this.goal.set(goal);
      this.weakest.set(weak[0] ?? null);
    });
  }
}

function count(amount: number, noun: string): string {
  return `${amount} ${noun}${amount === 1 ? '' : 's'}`;
}
