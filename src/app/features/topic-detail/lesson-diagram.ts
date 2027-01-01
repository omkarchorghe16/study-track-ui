import { LessonArrow } from '../../core/models/lesson.models';
import { DiagramArrow, DiagramBox } from '../../shared/components/flow-diagram/flow-diagram.component';

const BOX_HEIGHT = 60;
const ROW_HEIGHT = 116;
const BOX_GAP = 40;
const MARGIN = 10;
/** A wider row goes on in the next one. */
const LONGEST_ROW = 860;
const LETTER_WIDTH = 8;
const LABEL_STEP = 20;

export interface LaidOutDiagram {
  width: number;
  height: number;
  boxes: DiagramBox[];
  arrows: DiagramArrow[];
}

/**
 * Places a diagram the AI gave as arrows only: each box under those that lead to it. An arrow to the next row is
 * straight; any other, such as one that goes back up, runs along the right side.
 */
export function layOutDiagram(given: LessonArrow[]): LaidOutDiagram {
  const rows = toRows(given);
  const rowWidth = (row: string[]) => row.reduce((sum, title) => sum + boxWidth(title) + BOX_GAP, -BOX_GAP);
  const widest = Math.max(...rows.map(rowWidth));

  const boxes = new Map<string, DiagramBox & { row: number }>();
  rows.forEach((titles, row) => {
    let x = MARGIN + (widest - rowWidth(titles)) / 2;
    for (const title of titles) {
      boxes.set(title, { x, y: MARGIN + row * ROW_HEIGHT, width: boxWidth(title), title, note: '', row });
      x += boxWidth(title) + BOX_GAP;
    }
  });

  let lane = MARGIN + widest;
  let side = 0;
  const arrows = given.map((arrow) => {
    const from = boxes.get(arrow.from)!;
    const to = boxes.get(arrow.to)!;
    const says = `${arrow.from} to ${arrow.to}${arrow.label ? `: ${arrow.label}` : ''}`;
    if (to.row === from.row + 1) {
      const [x1, y1, x2, y2] = [from.x + from.width / 2, from.y + BOX_HEIGHT, to.x + to.width / 2, to.y];
      return { path: `M${x1} ${y1}L${x2} ${y2}`, says, label: labelAt((x1 + x2) / 2, (y1 + y2) / 2 + 4, arrow.label) };
    }
    lane += 24;
    const [y1, y2] = [from.y + BOX_HEIGHT / 2, to.y + BOX_HEIGHT / 2];
    return {
      path: `M${from.x + from.width} ${y1}H${lane}V${y2}H${to.x + to.width}`,
      says,
      // Not all at one height, where labels of neighbouring lines would cover each other.
      label: labelAt(lane, (y1 + y2) / 2 + ((side++ % 3) - 1) * LABEL_STEP, arrow.label),
    };
  });

  const right = Math.max(lane, ...arrows.map((arrow) => (arrow.label ? arrow.label.x + (arrow.label.text.length * LETTER_WIDTH) / 2 : 0)));
  return { width: right + MARGIN, height: (rows.length - 1) * ROW_HEIGHT + BOX_HEIGHT + 2 * MARGIN, boxes: [...boxes.values()], arrows };
}

function boxWidth(title: string): number {
  return Math.max(120, title.length * LETTER_WIDTH + 32);
}

function labelAt(x: number, y: number, text: string): DiagramArrow['label'] {
  return text ? { x, y, text } : undefined;
}

/** The boxes by how many arrows lead to them at most, not counting arrows that close a circle. */
function toRows(arrows: LessonArrow[]): string[][] {
  const titles = [...new Set(arrows.flatMap((arrow) => [arrow.from, arrow.to]))];
  const depth = new Map(titles.map((title) => [title, 0]));
  const ordered: string[] = [];
  const state = new Map<string, 'open' | 'done'>();
  const forward: LessonArrow[] = [];
  const visit = (title: string) => {
    state.set(title, 'open');
    for (const arrow of arrows.filter((each) => each.from === title)) {
      if (state.get(arrow.to) === 'open') {
        continue;
      }
      forward.push(arrow);
      if (!state.has(arrow.to)) {
        visit(arrow.to);
      }
    }
    state.set(title, 'done');
    ordered.unshift(title);
  };
  for (const title of titles) {
    if (!state.has(title)) {
      visit(title);
    }
  }
  for (const title of ordered) {
    for (const arrow of forward.filter((each) => each.from === title)) {
      depth.set(arrow.to, Math.max(depth.get(arrow.to)!, depth.get(title)! + 1));
    }
  }

  const rows: string[][] = [];
  for (let level = 0; level <= Math.max(...depth.values()); level++) {
    let used = LONGEST_ROW;
    for (const title of titles.filter((each) => depth.get(each) === level)) {
      used += boxWidth(title) + BOX_GAP;
      if (used > LONGEST_ROW) {
        rows.push([]);
        used = boxWidth(title) + BOX_GAP;
      }
      rows.at(-1)!.push(title);
    }
  }
  return rows;
}
