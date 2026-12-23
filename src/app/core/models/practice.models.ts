import { Difficulty } from './item.models';

export type PracticeResult = 'CORRECT' | 'PARTLY' | 'WRONG';

/** Body of POST /api/v1/practice; no subtopicIds means the whole topic, no minutes no time limit. */
export interface StartPracticeRequest {
  topicId: number;
  subtopicIds: number[];
  difficulty?: Difficulty;
  count: number;
  minutes?: number;
}

export interface PracticeQuestion {
  itemId: number;
  title: string;
  difficulty: Difficulty;
  subtopicName: string;
  result?: PracticeResult;
}

/** One practice test, as returned by /api/v1/practice. */
export interface PracticeAttempt {
  id: number;
  topicId: number;
  topicName: string;
  difficulty?: Difficulty;
  minutes?: number;
  startedAt: string;
  finishedAt?: string;
  /** Missing without a time limit. */
  secondsLeft?: number;
  scorePercent: number;
  questions: PracticeQuestion[];
}
