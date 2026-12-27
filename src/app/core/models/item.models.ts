export type ItemType = 'QUESTION' | 'NOTE' | 'EXAMPLE' | 'DIAGRAM';
export type Difficulty = 'EASY' | 'MEDIUM' | 'HARD';
/** The current user's study status for an item; items never touched are NOT_STARTED. */
export type ItemStatus = 'NOT_STARTED' | 'LEARNING' | 'DONE';

export const ITEM_STATUSES: readonly { value: ItemStatus; label: string }[] = [
  { value: 'NOT_STARTED', label: 'Not started' },
  { value: 'LEARNING', label: 'Learning' },
  { value: 'DONE', label: 'Done' },
];

/** The current user's progress on one item (also the response of PATCH /items/{id}/progress). */
export interface ItemProgress {
  status: ItemStatus;
  /** 1 to 5, absent when not set. */
  confidence?: number;
  bookmarked: boolean;
  reviewCount: number;
  lastReviewedAt?: string;
  /** Absent until the first flashcard review. */
  nextReviewAt?: string;
}

export const ITEM_TYPES: readonly { value: ItemType; label: string }[] = [
  { value: 'QUESTION', label: 'Question' },
  { value: 'NOTE', label: 'Note' },
  { value: 'EXAMPLE', label: 'Example' },
  { value: 'DIAGRAM', label: 'Diagram' },
];

export const DIFFICULTIES: readonly { value: Difficulty; label: string }[] = [
  { value: 'EASY', label: 'Easy' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'HARD', label: 'Hard' },
];

/** Response of GET/POST/PUT /api/v1/items. */
export interface StudyItem {
  id: number;
  subtopicId: number;
  topicId: number;
  itemType: ItemType;
  title: string;
  questionHtml?: string;
  answerHtml?: string;
  /** Multiple choice options; empty for other questions. */
  choices?: string[];
  correctOption?: number;
  /** The longer answer, shown when the learner asks for it. */
  explanationHtml?: string;
  notesHtml?: string;
  difficulty: Difficulty;
  source: 'MANUAL' | 'IMPORT' | 'CATALOG';
  tags: string[];
  sortOrder: number;
  previousItemId?: number;
  nextItemId?: number;
  progress: ItemProgress;
  createdAt: string;
  updatedAt: string;
}

export interface ItemSummary {
  id: number;
  subtopicId: number;
  itemType: ItemType;
  title: string;
  difficulty: Difficulty;
  tags: string[];
  sortOrder: number;
  hasAnswer: boolean;
  status: ItemStatus;
  bookmarked: boolean;
  updatedAt: string;
  /** Whether the latest submitted answer was right; null or missing when never answered. */
  lastAnswerCorrect?: boolean | null;
}

export interface ItemPage {
  items: ItemSummary[];
  /** Starts at 0. */
  page: number;
  size: number;
  totalItems: number;
  totalPages: number;
}

export interface ItemFilters {
  status?: ItemStatus | null;
  difficulty?: Difficulty | null;
  /** Every word must be in the question or the names of its subtopics, in any order. */
  search?: string | null;
  /** true: only multiple choice questions; false: only the others. */
  multipleChoice?: boolean;
  page?: number;
  size?: number;
}

/** Body of POST /items and PUT /items/{id}. */
export interface ItemRequest {
  subtopicId: number;
  itemType: ItemType;
  title: string;
  questionHtml: string | null;
  answerHtml: string | null;
  notesHtml: string | null;
  difficulty: Difficulty;
  tags: string[];
  /** Left out keeps the options and explanation; an empty list removes the options. */
  choices?: string[];
  correctOption?: number;
  explanationHtml?: string;
}

/** The kind of question, told by its tags. */
export const QUESTION_KINDS = [
  { value: 'THEORY', label: 'Theory' },
  { value: 'MULTIPLE_CHOICE', label: 'Multiple choice' },
  { value: 'CODE_OUTPUT', label: 'Code output' },
  { value: 'CODING', label: 'Coding' },
  { value: 'SCENARIO', label: 'Scenario' },
] as const;

export interface QuestionFilter {
  difficulty?: Difficulty;
  kind?: (typeof QUESTION_KINDS)[number]['value'];
}

/** Body of POST /items/duplicate-check; `itemId` is the item being edited, never reported. */
export interface DuplicateCheckRequest {
  subtopicId: number;
  title: string;
  questionHtml: string | null;
  itemId: number | null;
}

/** An item of the same topic with the same question text. */
export interface DuplicateItem {
  id: number;
  title: string;
  subtopicId: number;
  subtopicName: string;
}

export function itemTypeLabel(type: ItemType): string {
  return ITEM_TYPES.find((entry) => entry.value === type)?.label ?? type;
}

export function difficultyLabel(difficulty: Difficulty): string {
  return DIFFICULTIES.find((entry) => entry.value === difficulty)?.label ?? difficulty;
}

export function itemStatusLabel(status: ItemStatus): string {
  return ITEM_STATUSES.find((entry) => entry.value === status)?.label ?? status;
}

/** One row of GET /api/v1/items/saved. */
export interface SavedItem {
  id: number;
  title: string;
  difficulty: Difficulty;
  bookmarked: boolean;
  notesHtml?: string;
  topicId: number;
  topicName: string;
  subtopicId: number;
  subtopicName: string;
}

export interface SavedPage {
  items: SavedItem[];
  /** Starts at 0. */
  page: number;
  size: number;
  totalItems: number;
  totalPages: number;
}

export interface SubmittedAnswer {
  correct: boolean;
  status: ItemStatus;
}

/** Where to carry on: the first question not answered or done. */
export interface NextItem {
  itemId: number | null;
  position: number | null;
}
