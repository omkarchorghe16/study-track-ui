import { DatePipe } from '@angular/common';
import { Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, Observable, Subscription, concatMap, expand, from, tap } from 'rxjs';
import {
  DocumentCheck,
  DocumentDuplicate,
  DocumentPreview,
  DocumentPreviewItem,
  SaveImportedResult,
} from '../../core/models/catalog.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { CatalogService } from '../../core/services/catalog.service';
import { RichContentComponent } from '../../shared/components/rich-content/rich-content.component';
import { TopicGroup, groupByTopic, toSaveRequests } from './found-questions';

const MAX_FILE_BYTES = 20 * 1024 * 1024;

/** Pictures say nothing about whether two questions are the same, and would only make the request large. */
const withoutPictures = (html: string | null) => (html ?? '').replace(/<img[^>]*>/g, '');

/** Admin only: reads a Word or PDF document with AI and shows its questions, clearly worded, by topic. */
@Component({
  selector: 'app-document-preview',
  standalone: true,
  imports: [DatePipe, RichContentComponent],
  templateUrl: './document-preview.component.html',
  styleUrl: './document-preview.component.scss',
})
export class DocumentPreviewComponent {
  private readonly catalogService = inject(CatalogService);
  private readonly destroyRef = inject(DestroyRef);
  private reading: Subscription | null = null;

  /** Shows Save and the role choice, and keeps a record of the file. While off, nothing is stored. */
  readonly allowSave = input(false);

  protected readonly file = signal<File | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly items = signal<DocumentPreviewItem[]>([]);
  protected readonly parts = signal(0);
  /** The part to read next; also how many have been read. */
  protected readonly next = signal(0);
  protected readonly finished = computed(() => this.parts() > 0 && this.next() >= this.parts());
  protected readonly topics = computed(() => groupByTopic(this.items()));
  protected readonly unplaced = computed(() => this.items().filter((item) => !item.topic));
  protected readonly questionCount = computed(() => this.items().length - this.unplaced().length);

  protected readonly checking = signal(false);
  /** Set when this very file was read before. */
  protected readonly before = signal<DocumentCheck | null>(null);
  /** Every part is read and the file is noted. */
  protected readonly done = signal(false);
  /** Questions seen before, with where. */
  protected readonly duplicates = signal<ReadonlyMap<DocumentPreviewItem, DocumentDuplicate>>(new Map());
  /** The questions that are not blocked as duplicates. */
  protected readonly toSave = computed(() =>
    this.items().filter((item) => item.topic && item.questionHtml && !this.duplicates().get(item)?.blocked),
  );
  protected readonly saving = signal(false);
  protected readonly saved = signal<SaveImportedResult | null>(null);
  /** Every role's name, for choosing where a topic goes. */
  private readonly allRoles = signal<string[]>([]);
  private readonly chosen = signal<ReadonlyMap<string, string>>(new Map());
  protected readonly canSave = computed(() => this.toSave().length > 0 && this.toSave().every((item) => this.roleFor(item)));
  private hash = '';
  private checkRequest: Subscription | null = null;

  protected onFileChosen(event: Event): void {
    const chosen = (event.target as HTMLInputElement).files?.item(0) ?? null;
    this.reading?.unsubscribe();
    this.checkRequest?.unsubscribe();
    this.busy.set(false);
    this.checking.set(false);
    this.before.set(null);
    this.done.set(false);
    this.duplicates.set(new Map());
    this.saving.set(false);
    this.saved.set(null);
    this.chosen.set(new Map());
    this.hash = '';
    this.file.set(null);
    this.error.set(null);
    this.items.set([]);
    this.parts.set(0);
    this.next.set(0);
    if (!chosen) {
      return;
    }
    if (!/\.(docx|pdf)$/i.test(chosen.name)) {
      this.error.set('Choose a .docx or .pdf file.');
    } else if (chosen.size > MAX_FILE_BYTES) {
      this.error.set('The file is larger than 20 MB. Split it into smaller files.');
    } else {
      this.file.set(chosen);
      this.check(chosen);
    }
  }

  private check(file: File): void {
    this.checking.set(true);
    this.checkRequest = this.catalogService.checkDocument(file).subscribe({
      next: (check) => {
        this.checking.set(false);
        this.hash = check.hash;
        this.before.set(check.previewedAs ? check : null);
      },
      error: (error: unknown) => {
        this.checking.set(false);
        this.file.set(null);
        this.error.set(apiErrorMessage(error, 'Could not check the file.'));
      },
    });
  }

  /** Marks the questions that are known already. */
  private record(file: File): void {
    const questions = this.topics().flatMap((topic) => topic.subtopics.flatMap((subtopic) => subtopic.items));
    this.busy.set(true);
    this.reading = this.catalogService
      .recordPreview(
        file.name,
        this.hash,
        questions.map((item) => withoutPictures(item.originalQuestionHtml ?? item.questionHtml)),
        questions.map((item) => withoutPictures(item.questionHtml)),
        this.allowSave(),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ duplicates }) => {
          this.duplicates.set(new Map(duplicates.map((each) => [questions[each.index], each])));
          if (this.allowSave()) {
            this.loadRoles();
          }
          this.busy.set(false);
          this.done.set(true);
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.error.set(apiErrorMessage(error, 'Read, but could not check for duplicates.'));
        },
      });
  }

  protected rolesFor(topic: TopicGroup): string[] {
    // The roles that have the topic come first; any role can take it.
    return [...topic.roles, ...this.allRoles().filter((role) => !topic.roles.includes(role))];
  }

  protected roleOf(topic: TopicGroup): string {
    return this.roleFor(topic.subtopics[0].items[0]);
  }

  protected chooseRole(topic: string, role: string): void {
    this.chosen.update((chosen) => new Map(chosen).set(topic.toLowerCase(), role));
  }

  /** Request after request; saving again after a failure is safe, as saved questions count as duplicates. */
  protected save(): void {
    const questions = this.toSave().map((item) => ({
      role: this.roleFor(item),
      topic: item.topic!,
      subtopic: item.subtopic ?? null,
      questionHtml: item.questionHtml!,
      originalQuestionHtml: withoutPictures(item.originalQuestionHtml ?? null) || null,
      answerHtml: item.answerHtml,
    }));
    const total: SaveImportedResult = { saved: 0, duplicates: 0, rejected: [] };
    this.saving.set(true);
    this.error.set(null);
    this.reading = from(toSaveRequests(questions))
      .pipe(
        concatMap((batch) => this.catalogService.saveImportedQuestions(batch)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (result) => {
          total.saved += result.saved;
          total.duplicates += result.duplicates;
          total.rejected.push(...result.rejected);
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.error.set(apiErrorMessage(error, `Saved ${total.saved} questions, then saving failed. Press Save again.`));
        },
        complete: () => {
          this.saving.set(false);
          this.saved.set(total);
        },
      });
  }

  private roleFor(item: DocumentPreviewItem): string {
    return this.chosen().get(item.topic?.toLowerCase() ?? '') ?? item.suggestedRole ?? '';
  }

  private loadRoles(): void {
    this.catalogService.listCatalogVisibility().subscribe({
      next: (tracks) => this.allRoles.set(tracks.map((track) => track.name).sort((a, b) => a.localeCompare(b))),
      error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Could not load the roles.')),
    });
  }

  /** Reads part after part; after a failure it carries on from the part that failed. */
  protected read(): void {
    const file = this.file();
    if (!file) {
      return;
    }
    this.error.set(null);
    // Everything is read already and only the duplicate check failed: ask for that again.
    if (this.finished()) {
      this.record(file);
      return;
    }
    this.busy.set(true);
    this.reading = this.readPart(file)
      .pipe(
        expand(() => (this.finished() ? EMPTY : this.readPart(file))),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        error: (error: unknown) => {
          this.busy.set(false);
          this.error.set(apiErrorMessage(error, 'Could not read the document.'));
        },
        complete: () => this.record(file),
      });
  }

  /** Reads the next part and records what it found. */
  private readPart(file: File): Observable<DocumentPreview> {
    return this.catalogService.previewDocument(file, this.next()).pipe(
      tap((preview) => {
        this.parts.set(preview.parts);
        this.items.update((items) => [...items, ...preview.items]);
        this.next.update((part) => part + 1);
      }),
    );
  }
}
