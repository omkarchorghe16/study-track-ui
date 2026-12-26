import { StoredDocument } from '../../core/models/document.models';

/** Files shown together under one heading. */
export interface DocumentGroup {
  title: string;
  documents: StoredDocument[];
}

const OTHER = 'Other documents';
const NEW = 'Not grouped yet';
/** The reason given for a file whose content is in the user's documents already. */
export const ALREADY_KEPT = 'already kept';

export interface RefusedFile {
  name: string;
  reason: string;
}

/** One line per reason, naming every file it applies to. */
export function problemLines(left: readonly RefusedFile[]): string[] {
  const byReason = new Map<string, string[]>();
  for (const each of left) {
    byReason.set(each.reason, [...(byReason.get(each.reason) ?? []), each.name]);
  }
  return [...byReason].map(([reason, names]) => {
    const list = names.join(', ');
    return reason === ALREADY_KEPT ? `${list} ${names.length === 1 ? 'is' : 'are'} already in your documents.` : `${list}: ${reason}`;
  });
}

/** Groups of the user's own roles, then other roles, then what fitted nothing, then what was added since. */
export function groupDocuments(documents: readonly StoredDocument[]): DocumentGroup[] {
  if (!documents.some((document) => document.arranged)) {
    return documents.length ? [{ title: '', documents: [...documents] }] : [];
  }
  const groups = new Map<string, StoredDocument[]>();
  for (const document of documents) {
    const title = !document.arranged ? NEW : document.groupTopic ? `${document.groupRole} › ${document.groupTopic}` : OTHER;
    groups.set(title, [...(groups.get(title) ?? []), document]);
  }
  const rank = ({ title, documents }: DocumentGroup) => (title === NEW ? 3 : title === OTHER ? 2 : documents[0].myRole ? 0 : 1);
  return (
    [...groups]
      .map(([title, list]) => ({ title, documents: list }))
      // The fuller groups first, so that the small ones end up side by side and fill their rows.
      .sort((a, b) => rank(a) - rank(b) || b.documents.length - a.documents.length || a.title.localeCompare(b.title))
  );
}
