import type { Point } from '@root/modules/campus-map/domain/types';
import {
  FLAG_HEIGHT,
  FLAG_TAIL,
  labelWidth,
  placeMarks,
  type MapMark,
} from '../placeMarks';

const pin = (
  id: string,
  point: Point,
  rest: Partial<MapMark> = {},
): MapMark => ({
  id,
  kind: 'pin',
  point,
  label: id,
  name: id,
  icon: 'door_front',
  ...rest,
});
const stop = (id: string, point: Point): MapMark => ({
  ...pin(id, point),
  kind: 'stop',
});
const idsOf = (marks: { mark: MapMark }[]) => marks.map(({ mark }) => mark.id);
const labelOf = ({ marks }: ReturnType<typeof placeMarks>, id: string) =>
  marks.find(({ mark }) => mark.id === id)?.label;

it('writes a name to the right, or where the neighbour leaves room', () => {
  const gate = pin('Portão 1', [100, 100]);
  expect(labelOf(placeMarks([gate], [], 1), 'Portão 1')!.x).toBeGreaterThan(0);
  const crowded = placeMarks([gate, pin('Metrô', [140, 100])], [], 1);
  expect(labelOf(crowded, 'Portão 1')!.x).toBeLessThan(0);
  // na beira do campus, o nome começa pela esquerda
  const edge = placeMarks([{ ...gate, leftward: true }], [], 1);
  expect(labelOf(edge, 'Portão 1')!.x).toBeLessThan(0);
});

it('drops what does not fit from far, but never the choice nor a notice', () => {
  const marks = [
    pin('a', [0, 0]),
    pin('b', [10, 0]),
    pin('c', [20, 0], { badge: { icon: 'bolt', good: false } }),
    pin('d', [30, 0], { selected: true }),
  ];
  expect(idsOf(placeMarks(marks, [], 0.2).marks).sort()).toEqual([
    'a',
    'b',
    'c',
    'd',
  ]);
  const far = placeMarks(marks, [], 2);
  expect(idsOf(far.marks)).toEqual(['d', 'c']);
  // e o nome do escolhido é sempre escrito
  expect(labelOf(far, 'd')).toBeDefined();
});

it('gives the street its name before the bus stops, which it avoids', () => {
  const street = { text: 'Av. Rei Pelé', point: [0, 0] as Point, angle: 0 };
  const alone = placeMarks([], [street], 1).streets[0];
  expect(alone).toMatchObject({ x: 0, y: 0 });
  const { streets, marks } = placeMarks([stop('UERJ', [0, 0])], [street], 1);
  expect(Math.abs(streets[0].x)).toBeGreaterThan(30);
  expect(idsOf(marks)).toEqual(['UERJ']);
  // sem lugar para os dois, o ponto some, e o escolhido fica
  const stops = Array.from({ length: 41 }, (_, i) =>
    stop(`${i}`, [i * 6 - 120, 0]),
  );
  const full = placeMarks(stops, [street], 1);
  expect(full.streets).toHaveLength(1);
  expect(full.marks.length).toBeLessThan(stops.length);
  const chosen = placeMarks(
    stops.map(mark => ({ ...mark, selected: mark.id === '20' })),
    [street],
    1,
  );
  expect(idsOf(chosen.marks)).toContain('20');
});

it('hangs the flag of a room below it when the door is on top', () => {
  const flag: MapMark = {
    id: 'sala',
    kind: 'flag',
    point: [50, 50],
    label: '6029',
    name: 'Sala 6029 F',
    selected: true,
  };
  const middle = FLAG_TAIL + FLAG_HEIGHT / 2;
  expect(labelOf(placeMarks([flag], [], 1), 'sala')!.y).toBe(-middle);
  expect(
    labelOf(placeMarks([{ ...flag, below: true }], [], 1), 'sala')!.y,
  ).toBe(middle);
});

it('stacks the name of a building inside the roof, away from the others', () => {
  const chapel: MapMark = {
    id: 'capela',
    kind: 'building',
    point: [0, 0],
    label: 'Capela',
    name: 'Capela Ecumênica',
    icon: 'church',
  };
  expect(labelOf(placeMarks([chapel], [], 1), 'capela')).toMatchObject({
    x: 0,
    y: 0,
    width: labelWidth('Capela'),
  });
  const moved = placeMarks(
    [chapel, pin('RU', [0, 12], { selected: true })],
    [],
    1,
  );
  expect(labelOf(moved, 'capela')!.y).toBeLessThan(0);

  // apertado entre dois avisos, o ícone sai e o nome fica
  const badge = { icon: 'bolt', good: false } as const;
  const tight = placeMarks(
    [chapel, pin('a', [0, -22], { badge }), pin('b', [0, 22], { badge })],
    [],
    1,
  ).marks.find(({ mark }) => mark.id === 'capela')!;
  expect(tight.mark).toMatchObject({ label: 'Capela', icon: undefined });
  expect(tight.label!.y).toBe(0);
});

it('shares the touch area halfway between two neighbours', () => {
  const { marks } = placeMarks([pin('a', [0, 0]), pin('b', [30, 0])], [], 1);
  const [a, b] = marks.map(({ target }) => target);
  expect(a.left + a.width).toBe(15);
  expect(30 + b.left).toBe(15);
  expect(a.height).toBe(48);
});
