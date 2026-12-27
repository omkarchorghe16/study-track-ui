/** How a section is drawn. */
export type LessonSectionKind = 'TEXT' | 'LIST' | 'STEPS' | 'TABLE' | 'CODE' | 'DIAGRAM';

/** An arrow of a diagram between two boxes, which are named by their text. */
export interface LessonArrow {
  from: string;
  to: string;
  label: string;
}

/** Plain text only (never HTML). What the kind does not use is empty; `text` may stand with any kind. */
export interface LessonSection {
  title: string;
  kind: LessonSectionKind;
  text: string;
  items: string[];
  headers: string[];
  rows: string[][];
  language: string;
  code: string;
  arrows: LessonArrow[];
}

export interface LessonContent {
  sections: LessonSection[];
}

/** Without `subtopicId` it is about the topic as a whole. */
export interface Lesson {
  topicId: number;
  subtopicId?: number | null;
  content: LessonContent;
  provider: string;
  model: string;
  updatedAt: string;
}

/** NONE: not written yet. FAILED: the last try failed. */
export type LessonState = 'NONE' | 'WRITING' | 'READY' | 'FAILED';

/** GET and POST /api/v1/topics/{id}/lesson. A saved lesson is there in every state, also while it is written again. */
export interface LessonStatus {
  state: LessonState;
  lesson?: Lesson | null;
  /** Why it FAILED. */
  problem?: string | null;
}
