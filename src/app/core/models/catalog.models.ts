/** Response of the /api/v1/catalog endpoints: shared tracks, topics and subtopics users can copy. */
export interface CatalogTrack {
  id: number;
  name: string;
  description?: string;
  topicCount: number;
}

export interface CatalogTopic {
  id: number;
  trackId: number;
  name: string;
  description?: string;
  icon?: string;
  subtopicCount: number;
  /** Starter questions with answers that are copied together with the subtopics. */
  questionCount: number;
  /** Id of the user's own topic when it was already added, else missing. */
  copiedTopicId?: number;
}

/** Response of POST /api/v1/admin/catalog/import. */
export interface CatalogImportResult {
  rowsRead: number;
  tracksAdded: number;
  topicsAdded: number;
  subtopicsAdded: number;
  questionsAdded: number;
  rejectedRowCount: number;
  /** The first rejected rows as "Line n: reason". */
  rejectedRows: string[];
}

/** GET /api/v1/catalog/topics/{id}/subtopics */
export interface CatalogSubtopic {
  id: number;
  name: string;
  children: CatalogSubtopic[];
}

export interface AdminCatalogTopic {
  id: number;
  name: string;
  visible: boolean;
  questionCount: number;
}

export interface AddedRole {
  id: number;
  name: string;
}

export interface SubtopicWriting {
  id: number;
  name: string;
  /** Published questions saved in the database. */
  questions: number;
  writing: boolean;
}

export interface TopicWriting {
  topicId: number;
  running: boolean;
  subtopics: SubtopicWriting[];
}

/** What a role has saved and what is being written for it. */
export interface RoleWriting {
  trackId: number;
  name: string;
  running: boolean;
  message: string | null;
  topics: TopicWriting[];
}

export interface AdminCatalogTrack {
  id: number;
  name: string;
  /** Missing for a role that is not in the API's list. */
  department?: string;
  /** Set while the role's topics are being written, or when that failed. */
  topicsStatus?: 'PENDING' | 'FAILED';
  visible: boolean;
  topics: AdminCatalogTopic[];
}

/** A listed role that is not in the catalog yet. */
export interface CatalogRole {
  name: string;
  department: string;
}

/** A role in the database; `ready` once approved, when its topics can be added. */
export interface CatalogRoleSummary {
  id: number;
  name: string;
  topicCount: number;
  ready: boolean;
}

/** One question found in a Word document; `topic` is null for text the AI did not recognise as a question. */
export interface DocumentPreviewItem {
  /** The role to save under unless another is chosen. */
  suggestedRole?: string;
  topic: string | null;
  subtopic: string | null;
  newTopic: boolean;
  newSubtopic: boolean;
  /** Roles that already have the topic. */
  roles: string[];
  /** The AI's clearer wording, without the document's number. */
  questionHtml: string | null;
  /** The document's own wording; missing when that was kept. */
  originalQuestionHtml?: string | null;
  answerHtml: string | null;
}

export interface DocumentPreview {
  /** How many parts the document is read in; each is one AI call. */
  parts: number;
  items: DocumentPreviewItem[];
}

export interface DocumentCheck {
  hash: string;
  previewedAs?: string;
  previewedAt?: string;
}

export interface DocumentDuplicate {
  index: number;
  source: string;
  /** In the catalog or repeated in the file, so it is not saved. */
  blocked: boolean;
}

export interface ImportedQuestion {
  role: string;
  topic: string;
  subtopic: string | null;
  questionHtml: string;
  /** The document's wording, so that the same document is recognised however the AI words it next time. */
  originalQuestionHtml: string | null;
  answerHtml: string | null;
}

export interface SaveImportedResult {
  saved: number;
  duplicates: number;
  rejected: string[];
}
