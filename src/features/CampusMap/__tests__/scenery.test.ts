import type { Point } from '@root/modules/campus-map/domain/types';
import {
  lift,
  paintLayers,
  pathOf,
  shadowOf,
  silhouette,
  visibleWalls,
  wallWindows,
} from '../relief';
import { buildingAt, buildingRoof, reliefOf, solidOf } from '../scenery';

const box = (x: number, y: number, width: number, height: number): Point[] => [
  [x, y],
  [x + width, y],
  [x + width, y + height],
  [x, y + height],
];
const solid = (id: string, ring: Point[], height: number) =>
  solidOf(id, [ring], height, [0]);
/** Quantas formas há num traçado. */
const shapes = (d: string) => (d.match(/M/g) ?? []).length;

describe('the relief of a building', () => {
  it('shows the walls that face the street, whatever way the outline turns', () => {
    const ring = box(0, 0, 12, 6);
    for (const outline of [ring, [...ring].reverse()]) {
      const walls = visibleWalls(outline);
      // a de baixo, de frente, e a da esquerda, de lado
      expect(walls).toHaveLength(2);
      const front = walls.find(wall => wall.front)!;
      expect([front.p[1], front.q[1]]).toEqual([6, 6]);
      const side = walls.find(wall => !wall.front)!;
      expect([side.p[0], side.q[0]]).toEqual([0, 0]);
    }
  });

  it('goes up the screen and never changes the size of the plan', () => {
    const ring = box(10, 10, 20, 8);
    const roof = ring.map(point => lift(point, 30));
    const width = (points: Point[]) => points[1][0] - points[0][0];
    expect(width(roof)).toBeCloseTo(width(ring));
    expect(roof[0][1]).toBeLessThan(ring[0][1]);
    expect(silhouette(ring, 30)).toEqual({
      left: 10,
      top: roof[0][1],
      right: roof[1][0],
      bottom: 18,
    });
  });

  it('has a row of windows for each floor that fits under the roof', () => {
    const [wall] = visibleWalls(box(0, 0, 18, 6)).filter(({ front }) => front);
    expect(shapes(wallWindows(wall, [0, 3.5, 7], 7))).toBe(6);
    // uma parede de um metro não tem lugar para janela
    const [narrow] = visibleWalls(box(0, 0, 1, 6)).filter(w => w.front);
    expect(wallWindows(narrow, [0], 7)).toBe('');
  });

  it('writes centimetres, without the noise of floating point', () => {
    expect(
      pathOf(
        [
          [0.1 + 0.2, 1 / 3],
          [2, 5],
        ],
        true,
      ),
    ).toBe('M0.3 0.33L2 5Z');
    expect(shadowOf(box(0, 0, 10, 10), 11)).not.toMatch(/\.\d{3}/);
  });
});

describe('painting from back to front', () => {
  const back = solid('back', box(0, 0, 20, 10), 10);
  const front = solid('front', box(5, 12, 20, 10), 30);
  const apart = solid('apart', box(200, 0, 20, 10), 10);

  it('puts in front whoever covers the other, and joins the rest', () => {
    expect(
      paintLayers([front, back, apart]).map(layer => layer.map(({ id }) => id)),
    ).toEqual([['back', 'apart'], ['front']]);
    const layers = reliefOf('campus', [front, back, apart]);
    expect(layers.map(({ ids }) => ids)).toEqual([
      ['back', 'apart'],
      ['front'],
    ]);
    expect(shapes(layers[0].roof)).toBe(2);
    // cortado num andar, o telhado dá lugar à planta
    expect(reliefOf('cut', [front], () => 5, false)[0].roof).toBe('');
  });

  it('finds the building under the finger, by its roof or its walls', () => {
    const flats = [{ id: 'flat', rings: [box(300, 0, 20, 20)] }];
    const at = (point: Point) =>
      buildingAt({ solids: [back, front, apart], flats }, point);
    // o telhado de um prédio de 30 m aparece 15 m acima do chão dele
    expect(at(lift([15, 17], 30))).toBe('front');
    expect(at([15, 21])).toBe('front');
    expect(at(lift([10, 5], 10))).toBe('front');
    expect(at(lift([1, 5], 10))).toBe('back');
    expect(at([310, 10])).toBe('flat');
    expect(at([150, 100])).toBeUndefined();
  });

  it('draws the roof of the chosen building, or its outline on the ground', () => {
    const flats = [{ id: 'flat', rings: [box(300, 0, 20, 20)] }];
    const scenery = { solids: [back], flats } as Parameters<
      typeof buildingRoof
    >[0];
    expect(buildingRoof(scenery, 'back')).toBe(
      pathOf(
        back.ring.map(point => lift(point, 10)),
        true,
      ),
    );
    expect(buildingRoof(scenery, 'flat')).toBe('M300 0L320 0L320 20L300 20Z');
    expect(buildingRoof(scenery, 'nowhere')).toBeUndefined();
  });
});
