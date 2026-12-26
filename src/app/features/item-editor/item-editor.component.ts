import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { QuillEditorComponent } from 'ngx-quill';
import type Quill from 'quill';
import { Observable, concatMap, finalize, from, map, switchMap } from 'rxjs';
import { DIFFICULTIES, Difficulty, DuplicateItem, ITEM_TYPES, ItemRequest, ItemType, StudyItem } from '../../core/models/item.models';
import { SubtopicOption, flattenSubtopics } from '../../core/models/subtopic.models';
import { IMAGE_TYPES, MAX_IMAGE_BYTES } from '../../core/models/media.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { ItemsService } from '../../core/services/items.service';
import { MediaService } from '../../core/services/media.service';
import { ToastService } from '../../core/services/toast.service';
import { SubtopicsService } from '../../core/services/subtopics.service';
import { ShellComponent } from '../../shared/components/shell/shell.component';
import { altTextFor, labelEditor, parseTags, readEditorHtml, toStoredHtml } from '../../shared/editor/editor-html';
import { mediaEditorModules } from '../../shared/editor/quill-media';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';

const TOOLBAR = [
  ['bold', 'italic', 'underline', 'strike'],
  [{ header: 2 }, { header: 3 }],
  [{ list: 'ordered' }, { list: 'bullet' }],
  ['blockquote', 'code-block', 'link', 'image'],
  ['clean'],
];

/** Creates an item (`/items/new?subtopicId=`) or edits one (`/items/:id/edit`) with Quill rich text editors. */
@Component({
  selector: 'app-item-editor',
  standalone: true,
  imports: [ErrorBannerComponent, ShellComponent, RouterLink, FormsModule, QuillEditorComponent],
  templateUrl: './item-editor.component.html',
  styleUrl: './item-editor.component.scss',
})
export class ItemEditorComponent {
  private readonly itemsService = inject(ItemsService);
  private readonly subtopicsService = inject(SubtopicsService);
  private readonly mediaService = inject(MediaService);
  private readonly router = inject(Router);
  private readonly toastService = inject(ToastService);

  /** Route parameter :id when editing. */
  readonly id = input<number | undefined, unknown>(undefined, { transform: optionalNumber });
  /** Query parameter ?subtopicId= when creating. */
  readonly subtopicId = input<number | undefined, unknown>(undefined, { transform: optionalNumber });

  protected readonly itemTypes = ITEM_TYPES;
  protected readonly difficulties = DIFFICULTIES;
  protected readonly modules = mediaEditorModules(TOOLBAR, (quill, index, files) => this.uploadImages(quill, index, files));
  protected readonly readEditorHtml = readEditorHtml;
  protected readonly labelEditor = labelEditor;

  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly saveError = signal<string | null>(null);
  protected readonly saving = signal(false);
  /** Items with the same question, shown before saving; empty when there are none. */
  protected readonly duplicates = signal<DuplicateItem[]>([]);
  /** subtopicId|title|question of the item as loaded (edits that keep it skip the duplicate check). */
  private loadedQuestionKey: string | null = null;
  private pendingQuestionKey: string | null = null;
  private confirmedQuestionKey: string | null = null;
  protected readonly uploadsInProgress = signal(0);
  protected readonly uploadError = signal<string | null>(null);
  protected readonly uploadStatus = computed(() => {
    const count = this.uploadsInProgress();
    return count === 0 ? '' : `Uploading ${count} image${count === 1 ? '' : 's'}…`;
  });
  protected readonly topicId = signal<number | null>(null);
  protected readonly subtopicOptions = signal<SubtopicOption[]>([]);

  protected readonly selectedSubtopicId = signal<number | null>(null);
  protected readonly itemType = signal<ItemType>('QUESTION');
  protected readonly difficulty = signal<Difficulty>('MEDIUM');
  protected readonly title = signal('');
  protected readonly questionHtml = signal<string | null>(null);
  protected readonly answerHtml = signal<string | null>(null);
  protected readonly notesHtml = signal<string | null>(null);
  protected readonly tagsText = signal('');
  /** One option per line; empty when the question is not multiple choice. */
  protected readonly optionsText = signal('');
  protected readonly correctNumber = signal(1);
  private hadOptions = false;

  constructor() {
    effect(() => {
      const itemId = this.id();
      const subtopicId = this.subtopicId();
      untracked(() => this.load(itemId, subtopicId));
    });
  }

  protected isEditing(): boolean {
    return this.id() !== undefined;
  }

  /**
   * Saves the item. A new item, or an edit that changes the title or question, is first checked for
   * items with the same question in the topic; if there are any, the user sees them and can save
   * anyway. A failed check does not block saving.
   */
  protected save(): void {
    const title = this.title().trim();
    const subtopicId = this.selectedSubtopicId();
    if (!title || subtopicId === null || this.saving() || this.uploadsInProgress() > 0) {
      this.saveError.set(!title ? 'Enter a title.' : this.saveError());
      return;
    }
    const request: ItemRequest = {
      subtopicId,
      itemType: this.itemType(),
      title,
      questionHtml: toStoredHtml(this.questionHtml()),
      answerHtml: toStoredHtml(this.answerHtml()),
      notesHtml: toStoredHtml(this.notesHtml()),
      difficulty: this.difficulty(),
      tags: parseTags(this.tagsText()),
    };
    const choices = this.optionLines();
    if (
      choices.length === 1 ||
      choices.length > 6 ||
      (choices.length && !(this.correctNumber() >= 1 && this.correctNumber() <= choices.length))
    ) {
      this.saveError.set('Give 2 to 6 options and the number of the right one, or leave the options empty.');
      return;
    }
    if (choices.length || this.hadOptions) {
      request.choices = choices;
      request.correctOption = choices.length ? this.correctNumber() - 1 : undefined;
    }
    const questionKey = `${request.subtopicId}|${title}|${request.questionHtml ?? ''}`;
    this.saving.set(true);
    this.saveError.set(null);
    if (questionKey === this.loadedQuestionKey || questionKey === this.confirmedQuestionKey) {
      this.submitItem(request);
      return;
    }
    const itemId = this.id() ?? null;
    this.itemsService.findDuplicateItems({ subtopicId: request.subtopicId, title, questionHtml: request.questionHtml, itemId }).subscribe({
      next: (duplicates) => {
        if (duplicates.length === 0) {
          this.submitItem(request);
          return;
        }
        this.saving.set(false);
        this.duplicates.set(duplicates);
        this.pendingQuestionKey = questionKey;
      },
      error: () => this.submitItem(request),
    });
  }

  private optionLines(): string[] {
    return this.optionsText()
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
  }

  /** "Save anyway" after the duplicate warning. */
  protected saveDespiteDuplicates(): void {
    this.confirmedQuestionKey = this.pendingQuestionKey;
    this.duplicates.set([]);
    this.save();
  }

  private submitItem(request: ItemRequest): void {
    const itemId = this.id();
    const save$ = itemId === undefined ? this.itemsService.createItem(request) : this.itemsService.replaceItem(itemId, request);
    save$.subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.toastService.showSuccess(itemId === undefined ? 'Item created.' : 'Item saved.');
        this.router.navigate(['/items', saved.id]);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.saveError.set(apiErrorMessage(error, 'Could not save the item.'));
      },
    });
  }

  /**
   * Uploads images one by one and inserts each at the next position, so they keep their order.
   * Files the API would refuse (type or size) are reported without a request.
   */
  private uploadImages(quill: Quill, index: number, files: File[]): void {
    const accepted = files.filter((file) => IMAGE_TYPES.includes(file.type) && file.size <= MAX_IMAGE_BYTES);
    const refused = files.length - accepted.length;
    this.uploadError.set(
      refused === 0
        ? null
        : `${refused === 1 ? 'One file was' : `${refused} files were`} not added: use PNG, JPEG, GIF or WebP images up to 5 MB.`,
    );
    let position = index;
    this.uploadsInProgress.update((count) => count + accepted.length);
    from(accepted)
      .pipe(
        concatMap((file) =>
          this.mediaService.uploadImage(file, altTextFor(file)).pipe(finalize(() => this.uploadsInProgress.update((count) => count - 1))),
        ),
      )
      .subscribe({
        next: (media) => {
          quill.insertEmbed(position, 'image', media.url, 'user');
          if (media.altText) {
            quill.formatText(position, 1, 'alt', media.altText, 'user');
          }
          position += 1;
          quill.setSelection(position, 'silent');
        },
        error: (error: unknown) => this.uploadError.set(apiErrorMessage(error, 'Could not upload the image.')),
      });
  }

  protected cancelLink(): (string | number)[] {
    const itemId = this.id();
    if (itemId !== undefined) {
      return ['/items', itemId];
    }
    const topicId = this.topicId();
    return topicId === null ? ['/topics'] : ['/topics', topicId];
  }

  private load(itemId: number | undefined, subtopicId: number | undefined): void {
    this.loading.set(true);
    this.loadError.set(null);
    let source$: Observable<{ topicId: number; subtopicId: number; item: StudyItem | null }>;
    if (itemId !== undefined) {
      source$ = this.itemsService.getItem(itemId).pipe(map((item) => ({ topicId: item.topicId, subtopicId: item.subtopicId, item })));
    } else if (subtopicId !== undefined) {
      source$ = this.subtopicsService
        .getSubtopic(subtopicId)
        .pipe(map((subtopic) => ({ topicId: subtopic.topicId, subtopicId: subtopic.id, item: null })));
    } else {
      this.loading.set(false);
      this.loadError.set('Open the editor from a subtopic: choose a topic, pick a subtopic, then "New item".');
      return;
    }
    source$
      .pipe(switchMap((context) => this.subtopicsService.listSubtopicTree(context.topicId).pipe(map((tree) => ({ ...context, tree })))))
      .subscribe({
        next: ({ topicId, subtopicId: resolvedSubtopicId, item, tree }) => {
          this.topicId.set(topicId);
          this.subtopicOptions.set(flattenSubtopics(tree));
          this.selectedSubtopicId.set(resolvedSubtopicId);
          if (item) {
            this.fillFrom(item);
          }
          this.loading.set(false);
        },
        error: (error: unknown) => {
          this.loading.set(false);
          this.loadError.set(apiErrorMessage(error, 'Could not open the editor.'));
        },
      });
  }

  private fillFrom(item: StudyItem): void {
    this.itemType.set(item.itemType);
    this.difficulty.set(item.difficulty);
    this.title.set(item.title);
    this.questionHtml.set(item.questionHtml ?? null);
    this.answerHtml.set(item.answerHtml ?? null);
    this.notesHtml.set(item.notesHtml ?? null);
    this.tagsText.set(item.tags.join(', '));
    this.optionsText.set((item.choices ?? []).join('\n'));
    this.correctNumber.set((item.correctOption ?? 0) + 1);
    this.hadOptions = !!item.choices?.length;
    this.loadedQuestionKey = `${item.subtopicId}|${item.title}|${item.questionHtml ?? ''}`;
  }
}

function optionalNumber(value: unknown): number | undefined {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}
