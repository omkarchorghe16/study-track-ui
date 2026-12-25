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

/** What the reading page shows: `html` for Word, `text` for Markdown and plain text. */
export interface DocumentView {
  id: number;
  fileName: string;
  fileType: StoredDocument['fileType'];
  html: string | null;
  text: string | null;
}
