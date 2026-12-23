/** One node of GET /api/v1/topics/{id}/subtopics. */
export interface SubtopicNode {
  id: number;
  parentId?: number;
  name: string;
  descriptionHtml?: string;
  sortOrder: number;
  /** Items directly in this subtopic. */
  itemCount: number;
  /** Items in this subtopic and all its subtopics. */
  totalItemCount: number;
  /** DONE items directly in this subtopic. */
  doneCount: number;
  /** DONE items in this subtopic and all its subtopics. */
  totalDoneCount: number;
  /** From the totals, rounded down. */
  percentDone: number;
  /** The user marked the subtopic complete. */
  completed: boolean;
  /** Hint: the subtopic has items and all of them (subtopics included) are DONE. */
  allItemsDone: boolean;
  /** Questions of each difficulty and how many are done, subtopics included. */
  difficultyCounts: DifficultyCounts;
  children: SubtopicNode[];
}

export interface Subtopic {
  id: number;
  topicId: number;
  parentId?: number;
  name: string;
  descriptionHtml?: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateSubtopicRequest {
  topicId: number;
  parentId: number | null;
  name: string;
  descriptionHtml?: string | null;
}

export interface ReplaceSubtopicRequest {
  name: string;
  descriptionHtml?: string | null;
  sortOrder?: number | null;
}

export interface MoveSubtopicRequest {
  parentId: number | null;
  sortOrder: number;
}

/** A subtopic flattened out of the tree, with its depth, for pickers. */
export interface SubtopicOption {
  id: number;
  name: string;
  depth: number;
  /** "Parent › Child" path, for labels. */
  path: string;
}

/** Flattens a subtopic tree depth-first, keeping sibling order. */
export function flattenSubtopics(nodes: readonly SubtopicNode[], depth = 0, parentPath = ''): SubtopicOption[] {
  return nodes.flatMap((node) => {
    const path = parentPath ? `${parentPath} › ${node.name}` : node.name;
    return [{ id: node.id, name: node.name, depth, path }, ...flattenSubtopics(node.children, depth + 1, path)];
  });
}

/** Ids of a node and all its descendants. */
export function subtreeIds(node: SubtopicNode): number[] {
  return [node.id, ...node.children.flatMap(subtreeIds)];
}

/** Finds a node anywhere in the tree. */
export function findSubtopicNode(nodes: readonly SubtopicNode[], subtopicId: number): SubtopicNode | null {
  for (const node of nodes) {
    if (node.id === subtopicId) {
      return node;
    }
    const found = findSubtopicNode(node.children, subtopicId);
    if (found) {
      return found;
    }
  }
  return null;
}

export interface DifficultyCounts {
  easy: number;
  easyDone: number;
  medium: number;
  mediumDone: number;
  hard: number;
  hardDone: number;
}
