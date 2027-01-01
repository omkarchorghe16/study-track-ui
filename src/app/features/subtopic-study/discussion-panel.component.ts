import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { Subscription } from 'rxjs';
import { Discussion, DiscussionSubject } from '../../core/models/discussion.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { DiscussionsService } from '../../core/services/discussions.service';
import { ToastService } from '../../core/services/toast.service';
import { CopyButtonComponent } from '../../shared/ui/copy-button.component';
import { ListenButtonComponent } from '../../shared/ui/listen-button.component';

const SUGGESTIONS = ['Explain it more simply', 'Give me a real example', 'Ask me about it like an interviewer'];

/** Chat with the AI about one question or one subtopic. Replies are shown as plain text. */
@Component({
  selector: 'app-discussion-panel',
  standalone: true,
  imports: [CopyButtonComponent, ListenButtonComponent],
  template: `
    <section class="card discussion" aria-label="Discuss with AI">
      <h3><span aria-hidden="true">✨</span> Discuss with AI</h3>
      <p class="text-muted note">Replies are written by AI and can be wrong.</p>
      @if (discussion(); as current) {
        <ul class="messages">
          @for (message of current.messages; track message.id) {
            <li [class.mine]="message.role === 'USER'">
              <strong>{{ message.role === 'USER' ? 'You' : 'AI' }}</strong>
              <p #reply>{{ message.content }}</p>
              @if (message.role === 'ASSISTANT') {
                <div class="actions-row">
                  <app-listen-button [source]="reply" what="this reply" />
                  <app-copy-button [source]="reply" what="this reply" />
                  @if (itemId() !== undefined) {
                    <button type="button" class="btn btn-small" [disabled]="savedIds().has(message.id)" (click)="saveToNotes(message.id)">
                      {{ savedIds().has(message.id) ? '✓ Saved to notes' : 'Save to notes' }}
                    </button>
                  }
                </div>
              }
            </li>
          }
        </ul>
      }
      @if (sending()) {
        <p class="text-muted" role="status">The AI is writing…</p>
      }
      @if (error()) {
        <p class="form-error" role="alert">{{ error() }}</p>
      }
      <div class="suggestions">
        @for (suggestion of discussion()?.suggestions?.length ? discussion()!.suggestions! : suggestions; track suggestion) {
          <button type="button" class="btn btn-small" [disabled]="!canSend()" (click)="send(suggestion)">{{ suggestion }}</button>
        }
      </div>
      <form (submit)="$event.preventDefault(); send(draft())">
        <label class="field"
          ><span>Your question</span>
          <textarea rows="2" maxlength="2000" [value]="draft()" (input)="draft.set($any($event.target).value)"></textarea>
        </label>
        <button type="submit" class="btn btn-primary btn-small" [disabled]="!canSend() || !draft().trim()">Send</button>
        @if (discussion(); as current) {
          <span class="text-muted note">{{ current.remainingToday }} messages left today</span>
        }
      </form>
    </section>
  `,
  styles: [
    `
      .discussion {
        margin-top: 16px;
        padding: 18px;
      }
      h3 {
        margin: 0;
      }
      .note {
        margin: 4px 0;
        font-size: var(--text-xs);
      }
      .messages {
        list-style: none;
        margin: 12px 0;
        padding: 0;
        display: grid;
        gap: 10px;
      }
      .messages li {
        padding: 10px 12px;
        border: 1px solid var(--border);
        border-radius: 8px;
        font-size: var(--text-md);
      }
      .messages li.mine {
        margin-left: 15%;
      }
      .messages p {
        margin: 4px 0;
        white-space: pre-wrap;
        overflow-wrap: anywhere;
      }
      .suggestions {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin: 10px 0;
      }
      textarea {
        width: 100%;
      }
      form .btn {
        margin-right: 10px;
      }
    `,
  ],
})
export class DiscussionPanelComponent {
  private readonly discussionsService = inject(DiscussionsService);
  private readonly toastService = inject(ToastService);

  readonly itemId = input<number>();
  readonly subtopicId = input<number>();
  /** Emitted after a reply was added to the question's notes. */
  readonly notesSaved = output<void>();

  protected readonly suggestions = SUGGESTIONS;
  protected readonly discussion = signal<Discussion | null>(null);
  protected readonly draft = signal('');
  protected readonly sending = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly savedIds = signal<ReadonlySet<number>>(new Set());
  protected readonly canSend = computed(() => !this.sending() && (this.discussion()?.remainingToday ?? 0) > 0);

  private readonly subject = computed<DiscussionSubject>(() => {
    const itemId = this.itemId();
    return itemId !== undefined ? { itemId } : { subtopicId: this.subtopicId()! };
  });
  private pending: Subscription | null = null;

  constructor() {
    effect((onCleanup) => {
      const subject = this.subject();
      untracked(() => this.open(subject));
      // A reply for the previous question must not appear under the next one.
      onCleanup(() => this.pending?.unsubscribe());
    });
  }

  protected send(text: string): void {
    const message = text.trim();
    if (!message || !this.canSend()) {
      return;
    }
    this.sending.set(true);
    this.error.set(null);
    this.pending = this.discussionsService.sendMessage(this.subject(), message).subscribe({
      next: (discussion) => {
        this.sending.set(false);
        this.discussion.set(discussion);
        this.draft.set('');
      },
      error: (error: unknown) => {
        this.sending.set(false);
        this.error.set(apiErrorMessage(error, 'The AI could not answer.'));
      },
    });
  }

  protected saveToNotes(messageId: number): void {
    this.discussionsService.saveReplyToNotes(messageId).subscribe({
      next: () => {
        this.savedIds.update((ids) => new Set(ids).add(messageId));
        this.notesSaved.emit();
      },
      error: (error: unknown) => this.toastService.showError(apiErrorMessage(error, 'Could not save to the notes.')),
    });
  }

  private open(subject: DiscussionSubject): void {
    this.discussion.set(null);
    this.draft.set('');
    this.sending.set(false);
    this.error.set(null);
    this.pending = this.discussionsService.readDiscussion(subject).subscribe({
      next: (discussion) => this.discussion.set(discussion),
      error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Could not load the discussion.')),
    });
  }
}
