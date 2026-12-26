import { DocumentPreviewItem, ImportedQuestion } from '../../core/models/catalog.models';

export interface SubtopicGroup {
  name: string;
  isNew: boolean;
  items: DocumentPreviewItem[];
}

export interface TopicGroup {
  name: string;
  isNew: boolean;
  roles: string[];
  subtopics: SubtopicGroup[];
}

/** Questions grouped by topic, then subtopic, in document order. Items without a topic are left out. */
export function groupByTopic(items: readonly DocumentPreviewItem[]): TopicGroup[] {
  const topics = new Map<string, TopicGroup>();
  for (const item of items) {
    if (!item.topic) {
      continue;
    }
    const key = item.topic.toLowerCase();
    let topic = topics.get(key);
    if (!topic) {
      topic = { name: item.topic, isNew: item.newTopic, roles: item.roles, subtopics: [] };
      topics.set(key, topic);
    }
    const name = item.subtopic ?? 'General';
    let subtopic = topic.subtopics.find((each) => each.name.toLowerCase() === name.toLowerCase());
    if (!subtopic) {
      subtopic = { name, isNew: item.newSubtopic, items: [] };
      topic.subtopics.push(subtopic);
    }
    subtopic.items.push(item);
  }
  return [...topics.values()];
}

/** Questions per save request, and the size that ends a request early, so that pictures do not make it too large. */
const SAVE_COUNT = 20;
const SAVE_CHARACTERS = 5_000_000;

/** The questions in requests of a safe size, in order. */
export function toSaveRequests(questions: readonly ImportedQuestion[]): ImportedQuestion[][] {
  const result: ImportedQuestion[][] = [];
  let size = 0;
  for (const question of questions) {
    const own = question.questionHtml.length + (question.answerHtml?.length ?? 0);
    const last = result.at(-1);
    if (!last || last.length >= SAVE_COUNT || size + own > SAVE_CHARACTERS) {
      result.push([question]);
      size = own;
    } else {
      last.push(question);
      size += own;
    }
  }
  return result;
}
