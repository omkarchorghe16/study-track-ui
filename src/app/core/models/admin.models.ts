import { Difficulty } from './item.models';
import { QuestionType } from './catalog-draft.models';

/** GET /api/v1/admin/catalog/topics/{id}/content */
export interface ContentQuestion {
  id: number;
  question: string;
  answer: string;
  explanation?: string;
  codeExample?: string;
  difficulty: Difficulty;
  type: QuestionType;
  draft: boolean;
  visible: boolean;
  /** Set for questions that keep a document's formatting. */
  questionHtml?: string;
  answerHtml?: string;
  /** Empty for a question that is not multiple choice. */
  options: string[];
  /** Position of the right option, from 0. */
  correctOption?: number;
}

/** PUT /api/v1/admin/catalog/questions/{id}. Without options, the ones there stay. */
export interface QuestionChange {
  difficulty: Difficulty;
  question: string;
  answer: string;
  explanation?: string;
  codeExample?: string;
  options?: string[];
  correctOption?: number;
}

export interface ContentSubtopic {
  catalogSubtopicId: number;
  path: string;
  visible: boolean;
  /** Added by the AI and waiting for approval. */
  pending?: boolean;
  questions: ContentQuestion[];
}

/** GET /api/v1/admin/catalog/subtopics: one subtopic in the list of all of them. */
export interface SubtopicRow {
  catalogSubtopicId: number;
  role: string;
  topic: string;
  /** The names from the top one down, joined with " › ". */
  path: string;
  visible: boolean;
  pending: boolean;
  /** Only the lowest level holds questions. */
  leaf: boolean;
  questions: number;
}

/** One question found by GET /api/v1/admin/catalog/questions. */
export interface FoundQuestion {
  id: number;
  role: string;
  topic: string;
  path: string;
  question: string;
  answer: string | null;
  /** Still waiting for approval. */
  draft: boolean;
  questionHtml?: string;
  answerHtml?: string;
}

export interface FoundQuestions {
  items: FoundQuestion[];
  totalItems: number;
}

/** GET /api/v1/admin/catalog/drafts/pending: the questions of one subtopic that wait for approval. */
export interface PendingQuestions {
  catalogSubtopicId: number;
  role: string;
  topic: string;
  name: string;
  questions: ContentQuestion[];
}

export interface SyncResult {
  added: number;
  /** Their subtopic is not in the person's copy of the topic. */
  skipped: number;
}

/** GET /api/v1/admin/ai/prompts: instructions to the AI that an admin can change. */
export interface AiPrompt {
  key: string;
  name: string;
  description: string;
  content: string;
  updatedAt: string;
}

/** GET /api/v1/admin/reports */
export interface AnswerReport {
  id: number;
  itemId: number;
  title: string;
  note: string;
  createdAt: string;
}

/** A subtopic the AI added that waits for approval. */
export interface PendingSubtopic {
  catalogSubtopicId: number;
  role: string;
  topic: string;
  name: string;
  questions: number;
}
