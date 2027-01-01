import { layOutDiagram } from './lesson-diagram';

const arrow = (from: string, to: string, label = '') => ({ from, to, label });
const rowOf = (diagram: ReturnType<typeof layOutDiagram>) => Object.fromEntries(diagram.boxes.map((box) => [box.title, box.y]));

describe('layOutDiagram', () => {
  it('puts a box under all that lead to it', () => {
    const rows = rowOf(layOutDiagram([arrow('A', 'C'), arrow('A', 'B'), arrow('B', 'C')]));

    expect(rows['A']).toBeLessThan(rows['B']);
    expect(rows['B']).toBeLessThan(rows['C']);
  });

  it('runs an arrow that goes back or past a row along the side, inside the picture', () => {
    const diagram = layOutDiagram([arrow('A', 'B'), arrow('B', 'C'), arrow('C', 'A', 'starts again')]);

    expect(diagram.arrows[0].path).toMatch(/^M[\d.]+ [\d.]+L/);
    expect(diagram.arrows[2].path).toMatch(/H[\d.]+V[\d.]+H/);
    expect(diagram.arrows[2].says).toBe('C to A: starts again');
    expect(diagram.arrows[2].label!.x).toBeLessThan(diagram.width);
  });

  it('starts a new row when one is full, without boxes on each other', () => {
    const diagram = layOutDiagram(Array.from({ length: 10 }, (_, index) => arrow('Start', `Box number ${index}`)));

    expect(diagram.width).toBeLessThan(1300);
    for (const box of diagram.boxes) {
      const next = diagram.boxes.filter((other) => other.y === box.y && other.x > box.x);
      expect(next.every((other) => other.x >= box.x + box.width)).toBe(true);
    }
  });

  it('ends for arrows in a circle only', () => {
    expect(layOutDiagram([arrow('A', 'B'), arrow('B', 'A')]).boxes).toHaveLength(2);
  });

  it('keeps the labels of neighbouring side arrows apart', () => {
    const diagram = layOutDiagram([arrow('A', 'B'), arrow('B', 'C'), arrow('C', 'A', 'first'), arrow('C', 'A', 'second')]);

    expect(diagram.arrows[2].label!.y).not.toBe(diagram.arrows[3].label!.y);
  });
});
