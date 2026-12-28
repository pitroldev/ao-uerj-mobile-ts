import { bundledCampusMap } from '@root/adapters/outbound/campus-map';
import { CampusMap } from '@root/modules/campus-map/application/CampusMap';
import { isInside } from '@root/modules/campus-map/domain/geometry';
import type {
  Block,
  Floor,
  Point,
  RoomLocation,
} from '@root/modules/campus-map/domain/types';
import {
  doorOnTop,
  flagPoint,
  floorDrawing,
  floorPoint,
  floorTextWidth,
  overlapping,
  roomAt,
  roomCorners,
  roomNumber,
  roomsNumbered,
  type RoomShape,
} from '../floorGeometry';

const map = new CampusMap(bundledCampusMap);
const { atlas } = map;

function room(code: string, block: Block, floor: Floor) {
  const location: RoomLocation = {
    kind: 'room',
    building: 'pjlf',
    code,
    block,
    floor,
  };
  const orientation = map.orientation(location)!;
  const shape: RoomShape = { block, ...orientation.room! };
  return { shape, route: orientation.route };
}
const ROOMS = [
  ['6019', 'B', '6'],
  ['9023', 'D', '9'],
  ['4044', 'F', '4'],
  ['6023', 'F', '6'],
  ['11033', 'E', '11'],
  ['10006', 'A', '10'],
] as const;

it('draws each floor once per atlas', () => {
  expect(floorDrawing(atlas, '6')).toBe(floorDrawing(atlas, '6'));
  expect(floorDrawing(atlas, '6')).not.toBe(floorDrawing(atlas, '7'));
});

it('has every room of the floor, with the number the door shows', () => {
  const { marks } = floorDrawing(atlas, '6');
  const planned = atlas.floorPlans
    .filter(({ floor }) => floor === '6')
    .flatMap(({ rooms }) => rooms);
  expect(marks).toHaveLength(planned.length);
  expect(new Set(marks.map(({ key }) => key)).size).toBe(marks.length);
  for (const { code } of marks) expect(code).toMatch(/^(6\d{3})?$/);
  expect(marks.find(({ code }) => code === '6002')).toMatchObject({
    block: expect.any(String),
  });
  // a biblioteca aparece pelo nome
  expect(floorDrawing(atlas, '6').names.map(({ text }) => text)).toContain(
    'Biblioteca CTC/A',
  );
});

it('only knows the rooms of the F on the ground floor, and has no ramps there', () => {
  const ground = floorDrawing(atlas, 'T');
  expect(new Set(ground.marks.map(({ block }) => block))).toEqual(
    new Set(['F']),
  );
  expect(ground.ramps).toBe('');
  expect(floorDrawing(atlas, '1').ramps).not.toBe('');
});

describe.each(ROOMS)('the room %s %s', (code, block, floor) => {
  const { shape, route } = room(code, block, floor);
  const corners = roomCorners(shape, floor);

  it('is found by a tap in the middle of it', () => {
    const middle: Point = [
      (corners[0][0] + corners[2][0]) / 2,
      (corners[0][1] + corners[2][1]) / 2,
    ];
    expect(roomAt(atlas, floor, middle)).toMatchObject({ code, block });
  });

  it('is where the route ends, at its door', () => {
    const [x, y] = floorPoint(route.at(-1)!, floor);
    const away = Math.min(
      ...corners.map(([ax, ay], i) => {
        const [bx, by] = corners[(i + 1) % corners.length];
        const share =
          ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) /
          ((bx - ax) ** 2 + (by - ay) ** 2);
        const t = Math.max(0, Math.min(1, share));
        return Math.hypot(ax + (bx - ax) * t - x, ay + (by - ay) * t - y);
      }),
    );
    expect(away).toBeLessThan(1);
  });

  it('has its flag on the wall away from the door', () => {
    const [x, y] = flagPoint(shape, floor);
    expect(isInside([x, y], corners)).toBe(true);
    const top = Math.min(...corners.map(corner => corner[1])),
      bottom = Math.max(...corners.map(corner => corner[1]));
    // a menos de 1 m da parede: a placa fica do lado de fora
    const fromWall = doorOnTop(shape) ? bottom - y : y - top;
    expect(fromWall).toBeLessThanOrEqual(1.001);
  });
});

it('hangs the flag below only for the rooms of the F that face the street', () => {
  expect(doorOnTop(room('6029', 'F', '6').shape)).toBe(true);
  expect(doorOnTop(room('5116', 'F', '5').shape)).toBe(false);
  expect(doorOnTop(room('6019', 'B', '6').shape)).toBe(false);
});

it('goes up the ramp from the arms to the F', () => {
  // as rampas ficam entre o hall do C e o F
  const [low, middle, high] = [48, 35, 20].map(
    y => floorPoint([114, y], '6')[1] - floorPoint([114, y], 'SE')[1],
  );
  expect(high).toBeLessThan(middle);
  expect(middle).toBeLessThan(low);
  expect(high - low).toBeCloseTo(-1.75 * 0.5);
});

it('finds a number in every block that has it, when the block is missing', () => {
  const blocks = (code: string, floor: Floor) =>
    roomsNumbered(atlas, code, floor)
      .map(({ block }) => block)
      .sort();
  expect(blocks('6029', '6')).toEqual(['A', 'B', 'D', 'E', 'F']);
  expect(blocks('6099', '6')).not.toContain('A');
  expect(blocks('T029', 'T')).toEqual(['F']);
});

it('tells two rooms side by side from two in the same place', () => {
  expect(overlapping([0, 0, 5, 5], [5, 0, 10, 5])).toBe(false);
  expect(overlapping([0, 0, 5, 5], [4, 1, 10, 5])).toBe(true);
});

describe('the number of a room', () => {
  // um corredor de 6 m com 60 dp, um andar inteiro e o campus
  it.each([0.1, 0.16, 0.25, 0.4, 0.7])(
    'fits between its walls, or is left out, at %s m per dp',
    unit => {
      for (const { code, bounds } of floorDrawing(atlas, '6').marks) {
        if (!code) continue;
        const fits = roomNumber(code, bounds, unit);
        if (!fits) continue;
        const width = (bounds[2] - bounds[0]) / unit,
          height = (bounds[3] - bounds[1]) / unit;
        const [along, across] = fits.turned ? [height, width] : [width, height];
        expect(fits.size).toBeGreaterThanOrEqual(8);
        expect(floorTextWidth(code, fits.size)).toBeLessThanOrEqual(
          along - 3.9,
        );
        expect(fits.size).toBeLessThanOrEqual(across - 3.9);
      }
    },
  );

  it('turns in the long rooms of the F before it has to go', () => {
    const { bounds } = room('6023', 'F', '6').shape;
    const turned = (unit: number) => roomNumber('6023', bounds, unit)?.turned;
    expect([turned(0.12), turned(0.25), turned(1)]).toEqual([
      false,
      true,
      undefined,
    ]);
  });
});
