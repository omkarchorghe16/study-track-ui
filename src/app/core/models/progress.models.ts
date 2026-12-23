import { Difficulty, ItemProgress, ItemStatus, ItemType } from './item.models';

/** Body of PATCH /api/v1/items/{id}/progress; missing fields stay unchanged, confidence 0 clears it. */
export interface ItemProgressUpdate {
  status?: ItemStatus;
  confidence?: number;
  bookmarked?: boolean;
}

export interface SubtopicCompletion {
  subtopicId: number;
  completed: boolean;
  completedAt?: string;
}

export type ReviewResult = 'AGAIN' | 'HARD' | 'GOOD' | 'EASY';

export const REVIEW_RESULTS: readonly { value: ReviewResult; label: string }[] = [
  { value: 'AGAIN', label: 'Again' },
  { value: 'HARD', label: 'Hard' },
  { value: 'GOOD', label: 'Good' },
  { value: 'EASY', label: 'Easy' },
];

/** Response of POST /api/v1/reviews. */
export interface ReviewOutcome {
  itemId: number;
  result: ReviewResult;
  reviewedAt: string;
  intervalDays: number;
  progress: ItemProgress;
}

/** One flashcard of GET /api/v1/reviews/due. */
export interface DueItem {
  id: number;
  subtopicId: number;
  subtopicName: string;
  itemType: ItemType;
  title: string;
  questionHtml?: string;
  answerHtml?: string;
  choices?: string[];
  correctOption?: number;
  explanationHtml?: string;
  /** Days until the next review for each rating. */
  nextIntervals?: Record<'AGAIN' | 'HARD' | 'GOOD' | 'EASY', number>;
  notesHtml?: string;
  difficulty: Difficulty;
  status: ItemStatus;
  reviewCount: number;
  nextReviewAt?: string;
}

export interface DueItems {
  topicId: number;
  /** Scheduled reviews due today or earlier. */
  dueCount: number;
  /** Items never reviewed (not DONE). */
  newCount: number;
  items: DueItem[];
}

/** Response of GET /api/v1/sessions/resume and PUT /api/v1/sessions. */
export interface ResumePoint {
  topicId: number;
  topicName: string;
  topicIcon?: string;
  subtopicId?: number;
  subtopicName?: string;
  itemId?: number;
  itemTitle?: string;
  updatedAt: string;
}
