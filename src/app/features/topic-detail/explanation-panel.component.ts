import { Component, DestroyRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { Subscription } from 'rxjs';
import { Explanation, ExplanationContent } from '../../core/models/explanation.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { ExplanationsService } from '../../core/services/explanations.service';
import { SpeechService } from '../../core/services/speech.service';
import { UsersService } from '../../core/services/users.service';
import { ExplanationViewComponent } from '../../shared/components/explanation-view/explanation-view.component';
import { explanationToSpeakableText } from '../../shared/util/speech-text';

/**
 * Under an opened question's answer: the saved AI explanation. It is looked up when the question is opened; only
 * when none is saved yet the server asks the AI once and saves the result for all users. An admin can rewrite it.
 */
@Component({
  selector: 'app-explanation-panel',
  standalone: true,
  imports: [ExplanationViewComponent],
  template: `
    <section class="panel" aria-label="Detailed explanation">
      @if (explanation(); as current) {
        <div class="panel-head">
          <h3><span aria-hidden="true">✨</span> Detailed explanation</h3>
          @if (speechService.supported) {
            <button
              type="button"
              class="icon-btn"
              [class.playing]="listening()"
              [attr.aria-pressed]="listening()"
              [attr.aria-label]="listening() ? 'Stop listening to the detailed explanation' : 'Listen to the detailed explanation'"
              [attr.title]="listening() ? 'Stop' : 'Listen'"
              (click)="toggleListen(current.content)"
            >
              <svg
                viewBox="0 0 24 24"
                width="18"
                height="18"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
                focusable="false"
              >
                @if (listening()) {
                  <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" />
                } @else {
                  <path d="M11 5 6 9H3v6h3l5 4zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
                }
              </svg>
            </button>
          }
          <span class="text-muted by">AI · {{ current.model }}</span>
          @if (isAdmin()) {
            <button type="button" class="btn btn-small" [disabled]="busy()" (click)="rewrite()">
              {{ busy() ? 'Rewriting…' : 'Rewrite' }}
            </button>
          }
          @if (busy()) {
            <button type="button" class="btn btn-small" (click)="stop()">Stop</button>
          }
        </div>
        <app-explanation-view [content]="current.content"></app-explanation-view>
      } @else if (busy()) {
        <p class="text-muted" role="status">
          <span aria-hidden="true">✨</span>
          {{
            writing()
              ? 'Writing a detailed explanation with AI. This happens once for this question and is then saved for everyone; it can take up to a minute.'
              : 'Looking for a detailed explanation…'
          }}
        </p>
        <button type="button" class="btn btn-small" (click)="stop()">Stop</button>
      } @else if (stopped()) {
        <p class="text-muted" role="status">Stopped. If the AI had already started, its answer may still be saved.</p>
        <button type="button" class="btn btn-small" (click)="loadOrWrite()">Start again</button>
      } @else if (error()) {
        <p class="form-error" role="alert">{{ error() }}</p>
        <button type="button" class="btn btn-small" (click)="loadOrWrite()">Try again</button>
      }
    </section>
  `,
  styles: [
    `
      .panel {
        margin-top: 14px;
        padding-top: 12px;
        border-top: 1px dashed var(--border);
      }
      .panel p {
        margin: 0 0 8px;
        font-size: var(--text-sm);
      }
      .panel-head {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px 12px;
        margin-bottom: 10px;
      }
      .panel-head h3 {
        margin: 0;
      }
      .icon-btn.playing {
        color: var(--accent);
        background: var(--overlay-1);
      }
      .by {
        font-size: var(--text-xs);
      }
      .panel-head .btn {
        margin-left: auto;
      }
    `,
  ],
})
export class ExplanationPanelComponent {
  private readonly explanationsService = inject(ExplanationsService);
  private readonly usersService = inject(UsersService);
  protected readonly speechService = inject(SpeechService);

  readonly itemId = input.required<number>();
  /** Emitted when the explanation is known (or null when it could not be loaded), for reading it aloud. */
  readonly loaded = output<ExplanationContent | null>();

  protected readonly explanation = signal<Explanation | null>(null);
  protected readonly busy = signal(true);
  /** True while the AI is writing, as opposed to only looking for a saved explanation. */
  protected readonly writing = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly isAdmin = signal(false);
  protected readonly stopped = signal(false);
  protected readonly listening = computed(() => this.speechService.speakingKey() === `explanation-${this.itemId()}`);
  /** The call being waited for. */
  private request?: Subscription;

  constructor() {
    this.usersService.getCurrentUser().subscribe({ next: (user) => this.isAdmin.set(user.admin), error: () => this.isAdmin.set(false) });
    // Closing the panel or moving on also ends the reading.
    inject(DestroyRef).onDestroy(() => this.stopListening());
    effect(() => {
      this.itemId();
      untracked(() => this.loadOrWrite());
    });
  }

  /** Reads the saved explanation; when there is none, asks the server to write it (the one AI call). */
  protected loadOrWrite(): void {
    const itemId = this.itemId();
    this.busy.set(true);
    this.writing.set(false);
    this.error.set(null);
    this.stopped.set(false);
    this.request?.unsubscribe();
    this.request = this.explanationsService.getExplanation(itemId).subscribe({
      next: (saved) => {
        if (saved) {
          this.show(saved);
        } else {
          this.write(itemId);
        }
      },
      error: (error: unknown) => this.fail(error, 'Could not load the detailed explanation.'),
    });
  }

  protected toggleListen(content: ExplanationContent): void {
    if (this.listening()) {
      this.speechService.stop();
    } else {
      this.speechService.speakText(`explanation-${this.itemId()}`, explanationToSpeakableText(content));
    }
  }

  private stopListening(): void {
    if (this.listening()) {
      this.speechService.stop();
    }
  }

  protected rewrite(): void {
    this.stopListening();
    const itemId = this.itemId();
    this.busy.set(true);
    this.error.set(null);
    this.stopped.set(false);
    this.request = this.explanationsService.deleteExplanation(itemId).subscribe({
      next: () => this.write(itemId),
      error: (error: unknown) => this.fail(error, 'Could not remove the old explanation.'),
    });
  }

  /** Stops waiting. An answer already on screen stays there. */
  protected stop(): void {
    this.request?.unsubscribe();
    this.busy.set(false);
    this.writing.set(false);
    this.stopped.set(true);
  }

  private write(itemId: number): void {
    this.writing.set(true);
    this.request = this.explanationsService.findOrCreateExplanation(itemId).subscribe({
      next: (explanation) => this.show(explanation),
      error: (error: unknown) => this.fail(error, 'Could not write the explanation.'),
    });
  }

  private show(explanation: Explanation): void {
    this.explanation.set(explanation);
    this.busy.set(false);
    this.writing.set(false);
    this.loaded.emit(explanation.content);
  }

  private fail(error: unknown, fallback: string): void {
    this.busy.set(false);
    this.writing.set(false);
    this.error.set(apiErrorMessage(error, fallback));
    this.loaded.emit(this.explanation()?.content ?? null);
  }
}
