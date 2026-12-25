/** A topic a document is about, with the catalog roles that have it. */
export interface DocumentTopic {
  name: string;
  roles: string[];
}

export interface StoredDocument {
  id: number;
  fileName: string;
  fileType: 'DOCX' | 'PDF' | 'MD' | 'TXT';
  sizeBytes: number;
  storedBytes: number;
  uploadedAt: string;
  topics: DocumentTopic[];
}

/** What the reading page shows. Only Markdown and plain text come with their `text`; the API leaves it out otherwise. */
export interface DocumentView {
  id: number;
  fileName: string;
  fileType: StoredDocument['fileType'];
  text?: string;
}
