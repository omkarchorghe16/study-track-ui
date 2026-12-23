/** Response of the /api/v1/topics endpoints. */
export interface Topic {
  id: number;
  name: string;
  description?: string;
  icon?: string;
  sortOrder: number;
  archived: boolean;
  subtopicCount: number;
  /** Subtopics the user marked complete. */
  completedSubtopicCount: number;
  itemCount: number;
  doneItemCount: number;
  learningItemCount: number;
  /** DONE items as a whole percent, rounded down (100 only when every item is done). */
  percentDone: number;
  createdAt: string;
  updatedAt: string;
}

/** Body of POST /topics and PUT /topics/{id}. A missing sortOrder keeps (or, on create, appends) the position. */
export interface TopicRequest {
  name: string;
  description?: string | null;
  icon?: string | null;
  sortOrder?: number | null;
  archived?: boolean;
}
