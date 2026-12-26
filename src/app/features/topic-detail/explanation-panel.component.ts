import { Component, DestroyRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { Subscription } from 'rxjs';
import { Explanation, ExplanationContent } from '../../core/models/explanation.models';
import { AdminAccessService } from '../../core/services/admin-access.service';
import { apiErrorMessage } from '../../core/services/api-error';
import { ExplanationsService } from '../../core/services/explanations.service';
import { SpeechService } from '../../core/services/speech.service';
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
  templateUrl: './explanation-panel.component.html',
  styleUrl: './explanation-panel.component.scss',
})
export class ExplanationPanelComponent {
  private readonly explanationsService = inject(ExplanationsService);
  protected readonly speechService = inject(SpeechService);

  readonly itemId = input.required<number>();
  /** Emitted when the explanation is known (or null when it could not be loaded), for reading it aloud. */
  readonly loaded = output<ExplanationContent | null>();

  protected readonly explanation = signal<Explanation | null>(null);
  protected readonly busy = signal(true);
  /** True while the AI is writing, as opposed to only looking for a saved explanation. */
  protected readonly writing = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly isAdmin = inject(AdminAccessService).isAdmin;
  protected readonly stopped = signal(false);
  protected readonly listening = computed(() => this.speechService.speakingKey() === `explanation-${this.itemId()}`);
  /** The call being waited for. */
  private request?: Subscription;

  constructor() {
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
