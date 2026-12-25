import { ReportAnswerComponent } from '../../shared/components/report-answer/report-answer.component';
import { ChoiceListComponent } from '../../shared/components/choice-list/choice-list.component';
import { Component, DestroyRef, computed, effect, inject, input, numberAttribute, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { difficultyLabel } from '../../core/models/item.models';
import { DueItem } from '../../core/models/progress.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { ProgressService } from '../../core/services/progress.service';
import { SpeechService } from '../../core/services/speech.service';
import { TopicsService } from '../../core/services/topics.service';
import { ProgressBarComponent } from '../../shared/components/progress-bar/progress-bar.component';
import { RichContentComponent } from '../../shared/components/rich-content/rich-content.component';
import { ShellComponent } from '../../shared/components/shell/shell.component';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';
import { htmlToSpeakableText } from '../../shared/util/speech-text';
import { DiscussionPanelComponent } from '../subtopic-study/discussion-panel.component';
import { ExplanationPanelComponent } from '../topic-detail/explanation-panel.component';

const CARDS_PER_SESSION = 100;

/**
 * Flashcards for one topic: cards due today first, then new ones. Show the question and reveal the answer; Got it records
 * a successful review, so the API schedules the next one, and Previous and Next only move. Each card can be read aloud
 * and taken to the AI.
 */
@Component({
  selector: 'app-study',
  standalone: true,
  imports: [
    ReportAnswerComponent,
    ChoiceListComponent,
    EmptyStateComponent,
    ErrorBannerComponent,
    ShellComponent,
    RouterLink,
    RichContentComponent,
    ProgressBarComponent,
    ExplanationPanelComponent,
    DiscussionPanelComponent,
  ],
  templateUrl: './study.component.html',
  styleUrl: './study.component.scss',
  host: { '(document:keydown)': 'onKeydown($event)' },
})
export class StudyComponent {
  private readonly progressService = inject(ProgressService);
  private readonly topicsService = inject(TopicsService);
  protected readonly speechService = inject(SpeechService);

  /** Route parameter :topicId. */
  readonly topicId = input.required({ transform: numberAttribute });

  protected readonly difficultyLabel = difficultyLabel;

  protected readonly topicName = signal<string | null>(null);
  protected readonly cards = signal<DueItem[]>([]);
  protected readonly position = signal(0);
  protected readonly revealed = signal(false);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly hasMore = signal(false);
  /** Cards marked Got it in this session; each is recorded once. */
  protected readonly got = signal<ReadonlySet<number>>(new Set());
  protected readonly saving = signal(false);
  protected readonly saveError = signal<string | null>(null);
  /** The card whose AI help is open. */
  private readonly aiCard = signal<number | null>(null);

  protected readonly current = computed(() => this.cards()[this.position()] ?? null);
  protected readonly aiOpen = computed(() => this.current() !== null && this.aiCard() === this.current()!.id);
  protected readonly finished = computed(() => !this.loading() && this.cards().length > 0 && !this.current());
  protected readonly percent = computed(() => (this.cards().length ? Math.floor((this.position() * 100) / this.cards().length) : 0));

  constructor() {
    effect(() => {
      const topicId = this.topicId();
      untracked(() => this.load(topicId));
    });
    inject(DestroyRef).onDestroy(() => this.speechService.stop());
  }

  protected load(topicId = this.topicId()): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.position.set(0);
    this.got.set(new Set());
    this.saveError.set(null);
    this.revealed.set(false);
    this.aiCard.set(null);
    forkJoin([this.topicsService.getTopic(topicId), this.progressService.listDueItems(topicId, CARDS_PER_SESSION)]).subscribe({
      next: ([topic, due]) => {
        this.topicName.set(topic.name);
        this.cards.set(due.items);
        this.hasMore.set(due.dueCount + due.newCount > due.items.length);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.loadError.set(apiErrorMessage(error, 'Could not load your flashcards.'));
      },
    });
  }

  /**
   * Space or Enter shows the answer; the left and right arrows change card. Ignored while typing, with modifier keys,
   * inside an open dialog, or when Enter/Space would press a focused button or link.
   */
  protected onKeydown(event: KeyboardEvent): void {
    if (!this.current() || event.ctrlKey || event.metaKey || event.altKey || isTypingTarget(event.target)) {
      return;
    }
    if ((event.key === ' ' || event.key === 'Enter') && !this.revealed()) {
      if (isPressableTarget(event.target)) {
        return;
      }
      event.preventDefault();
      this.revealed.set(true);
    } else if (event.key === 'ArrowRight' || (event.key === 'ArrowLeft' && this.position() > 0)) {
      event.preventDefault();
      this.move(event.key === 'ArrowRight' ? 1 : -1);
    }
  }

  /** Records the card as known and goes on. A failed save stays on the card. */
  protected gotIt(card: DueItem): void {
    if (this.saving() || this.got().has(card.id)) {
      return;
    }
    this.saving.set(true);
    this.saveError.set(null);
    this.progressService.recordReview(card.id, 'GOOD').subscribe({
      next: () => {
        this.saving.set(false);
        this.got.update((ids) => new Set(ids).add(card.id));
        // Only when still on that card: Previous or Next may have been pressed meanwhile.
        if (this.current()?.id === card.id) {
          this.move(1);
        }
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.saveError.set(apiErrorMessage(error, 'Could not save your progress.'));
      },
    });
  }

  protected move(step: 1 | -1): void {
    this.speechService.stop();
    this.saveError.set(null);
    this.revealed.set(false);
    this.aiCard.set(null);
    this.position.update((position) => position + step);
  }

  protected toggleAi(card: DueItem): void {
    this.aiCard.set(this.aiOpen() ? null : card.id);
  }

  /** Reads the question, or the answer, aloud; pressing again stops. */
  protected listen(part: 'question' | 'answer', card: DueItem): void {
    const key = `${part}-${card.id}`;
    if (this.speechService.speakingKey() === key) {
      this.speechService.stop();
      return;
    }
    const text = part === 'question' ? `${card.title}. ${htmlToSpeakableText(card.questionHtml)}` : htmlToSpeakableText(card.answerHtml);
    this.speechService.speakText(key, text);
  }
}

function isTypingTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || !!target.closest('dialog[open]'))
  );
}

function isPressableTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && !!target.closest('button, a[href], summary');
}
