import { Component, computed, inject, input, output } from '@angular/core';
import { ExplanationContent } from '../../core/models/explanation.models';
import { ItemSummary, StudyItem, difficultyLabel, itemStatusLabel, itemTypeLabel } from '../../core/models/item.models';
import { AdminAccessService } from '../../core/services/admin-access.service';
import { SpeechService } from '../../core/services/speech.service';
import { ChoiceListComponent } from '../../shared/components/choice-list/choice-list.component';
import { RichContentComponent } from '../../shared/components/rich-content/rich-content.component';
import { explanationToSpeakableText, htmlToSpeakableText } from '../../shared/util/speech-text';
import { YoutubeLinkComponent } from '../../shared/ui/youtube-link.component';
import { ExplanationPanelComponent } from './explanation-panel.component';
import { TopicQuestionsStore } from './topic-questions.store';

/** The question on the topic page: its tick, its answer once opened, reading aloud, the AI answer and "did you get it right". */
@Component({
  selector: 'app-topic-question',
  imports: [ChoiceListComponent, ExplanationPanelComponent, RichContentComponent, YoutubeLinkComponent],
  templateUrl: './topic-question.component.html',
  styleUrl: './topic-question.component.scss',
})
export class TopicQuestionComponent {
  protected readonly store = inject(TopicQuestionsStore);
  protected readonly access = inject(AdminAccessService);
  protected readonly speechService = inject(SpeechService);

  readonly item = input.required<ItemSummary>();
  readonly deleteAsked = output<void>();

  protected readonly itemStatusLabel = itemStatusLabel;
  protected readonly difficultyLabel = difficultyLabel;
  protected readonly itemTypeLabel = itemTypeLabel;

  protected readonly open = computed(() => this.store.expandedItemId() === this.item().id);
  protected readonly aiOpen = computed(() => this.store.aiItemId() === this.item().id);
  protected readonly detail = computed(() => this.store.itemDetails().get(this.item().id));
  protected readonly saving = computed(() => this.store.saving().has(this.item().id));
  protected readonly answered = computed(() => typeof this.item().lastAnswerCorrect === 'boolean');
  protected readonly readingQuestion = computed(() => this.speechService.speakingKey() === `question-${this.item().id}`);
  protected readonly readingAnswer = computed(() => this.speechService.speakingKey() === `answer-${this.item().id}`);
  /** The explanation shown under the answer, so listening reads it too. */
  private explanation: ExplanationContent | null = null;

  protected onExplanationLoaded(content: ExplanationContent | null): void {
    this.explanation = content;
  }

  protected toggleReadQuestion(): void {
    if (this.readingQuestion()) {
      this.speechService.stop();
    } else {
      this.speechService.speakText(`question-${this.item().id}`, this.item().title);
    }
  }

  /** Starts reading the answer and then its detailed explanation aloud, or stops when this answer is being read. */
  protected toggleListen(detail: StudyItem): void {
    if (this.readingAnswer()) {
      this.speechService.stop();
      return;
    }
    const parts = [htmlToSpeakableText(detail.answerHtml), htmlToSpeakableText(detail.explanationHtml)];
    if (this.explanation) {
      parts.push('Detailed explanation.', explanationToSpeakableText(this.explanation));
    }
    this.speechService.speakText(`answer-${detail.id}`, parts.filter((part) => part.length > 0).join(' '));
  }
}
