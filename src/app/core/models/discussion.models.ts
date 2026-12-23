/** Responses of /api/v1/discussions. */
export interface DiscussionMessage {
  id: number;
  role: 'USER' | 'ASSISTANT';
  /** Plain text. */
  content: string;
  model?: string;
  createdAt: string;
}

export interface Discussion {
  messages: DiscussionMessage[];
  /** Messages the user may still send in the next 24 hours. */
  remainingToday: number;
  /** Follow-up questions offered with a new reply. */
  suggestions?: string[];
}

/** What is being discussed: one question or one subtopic. */
export type DiscussionSubject = { itemId: number } | { subtopicId: number };
