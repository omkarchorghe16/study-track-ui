import { Difficulty } from './item.models';

export type QuestionType = 'THEORY' | 'MULTIPLE_CHOICE' | 'CODE_OUTPUT' | 'CODING' | 'SCENARIO';

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  THEORY: 'Theory',
  MULTIPLE_CHOICE: 'Multiple choice',
  CODE_OUTPUT: 'Code output',
  CODING: 'Coding',
  SCENARIO: 'Scenario',
};

/** A lowest-level catalog subtopic and how many questions it has. */
export interface SubtopicCoverage {
  catalogSubtopicId: number;
  path: string;
  published: number;
  drafts: number;
}

/** An AI-drafted question waiting for approval. */
export interface QuestionDraft {
  id: number;
  catalogSubtopicId: number;
  path: string;
  type: QuestionType;
  difficulty: Difficulty;
  question: string;
  answer: string;
  explanation?: string;
  codeExample?: string;
  options: string[];
  correctOption?: number;
  aiModel?: string;
}

/** Result of POST /api/v1/admin/catalog/questions/import. */
export interface BankImportResult {
  received: number;
  added: number;
  duplicates: number;
  rejected: string[];
}

/** One entry of an import. It comes from a file or an AI, so any field may be missing until the API has checked it. */
export interface BankQuestion {
  track?: string;
  topic?: string;
  subtopic?: string;
  type?: string;
  difficulty?: string;
  question?: string;
  options?: string[];
  correctOption?: number | null;
  answer?: string;
  explanation?: string;
  code?: string;
}

/** What an import would do with one entry. */
export interface PreviewRow {
  status: 'NEW' | 'DUPLICATE' | 'INVALID';
  reason?: string | null;
}

/** The questions read from one part of a document. */
export interface ExtractResult {
  questions: BankQuestion[];
  parts: number;
}
