/** One topic in GET /api/v1/stats/overview. */
export interface TopicProgress {
  id: number;
  name: string;
  icon?: string;
  archived: boolean;
  subtopicCount: number;
  completedSubtopicCount: number;
  itemCount: number;
  doneItemCount: number;
  learningItemCount: number;
  percentDone: number;
  /** Flashcards due today. */
  dueCount: number;
  /** Items never reviewed. */
  newCount: number;
}

export interface DailyReviewCount {
  /** yyyy-MM-dd in the API's time zone. */
  date: string;
  reviewCount: number;
}

/** Response of GET /api/v1/stats/overview. */
export interface StatsOverview {
  totalItems: number;
  doneItems: number;
  learningItems: number;
  notStartedItems: number;
  percentDone: number;
  totalSubtopics: number;
  completedSubtopics: number;
  dueToday: number;
  newItems: number;
  reviewsToday: number;
  currentStreakDays: number;
  longestStreakDays: number;
  topics: TopicProgress[];
  /** The last 30 days, oldest first. */
  reviewsPerDay: DailyReviewCount[];
}
