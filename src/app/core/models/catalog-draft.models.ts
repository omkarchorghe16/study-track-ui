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

export interface DraftUpdate {
  difficulty: Difficulty;
  question: string;
  answer: string;
  explanation?: string;
  codeExample?: string;
}

/** Result of POST /api/v1/admin/catalog/questions/import. */
export interface BankImportResult {
  received: number;
  added: number;
  duplicates: number;
  rejected: string[];
}
