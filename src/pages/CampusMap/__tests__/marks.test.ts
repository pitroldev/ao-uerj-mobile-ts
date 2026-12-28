import { bundledCampusMap } from '@root/adapters/outbound/campus-map';
import {
  labelWidth,
  LETTER_SIZE,
  PIN_SIZE,
  placeMarks,
  STOP_SIZE,
  type PlacedMark,
} from '@features/CampusMap/placeMarks';
import { campusMarks, campusStreets } from '../campusMarks';
import { smallCampusMarks } from '../smallCampusGeometry';

const maracana = bundledCampusMap.read();
const saoGoncalo = bundledCampusMap.readSmall('sao-goncalo');
const CAMPUSES = [
  {
    campus: 'Maracanã',
    // do Pavilhão de perto ao campus inteiro, em metros por dp
    units: [0.3, 0.5, 0.7, 0.9, 1.1, 1.3],
    streets: campusStreets(maracana),
    marks: (selected?: string) =>
      campusMarks(maracana, {
        selected: maracana.places.find(({ id }) => id === selected),
      }),
  },
  {
    campus: 'São Gonçalo',
    units: [0.15, 0.3, 0.5, 0.7],
    streets: saoGoncalo.streetLabels,
    marks: (selected?: string) => smallCampusMarks(saoGoncalo, selected),
  },
];

type Box = { left: number; top: number; right: number; bottom: number };
const around = (x: number, y: number, width: number, height: number): Box => ({
  left: x - width / 2,
  top: y - height / 2,
  right: x + width / 2,
  bottom: y + height / 2,
});
/** Encostar não conta, nem o que o ponto flutuante arredonda. */
const meet = (a: Box, b: Box) =>
  Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.01 &&
  Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.01;
const SIDES = { letter: LETTER_SIZE, pin: PIN_SIZE, stop: STOP_SIZE };

/** O que se vê de um marcador: o ícone e o nome. */
function drawn({ mark, label }: PlacedMark, unit: number): Box[] {
  const [x, y] = [mark.point[0] / unit, mark.point[1] / unit];
  const side = SIDES[mark.kind as keyof typeof SIDES] ?? 0;
  return [
    ...(side ? [around(x, y, side, side)] : []),
    ...(label
      ? [around(x + label.x, y + label.y, label.width, label.height)]
      : []),
  ];
}

describe.each(CAMPUSES)('$campus', ({ units, streets, marks }) => {
  it.each(units)('covers no mark with another at %s m per dp', unit => {
    const placed = placeMarks(marks(), streets, unit).marks;
    const covered = placed.flatMap((mark, index) =>
      placed
        .slice(index + 1)
        .filter(other =>
          drawn(mark, unit).some(a => drawn(other, unit).some(b => meet(a, b))),
        )
        .map(other => `${mark.mark.id} + ${other.mark.id}`),
    );
    expect(covered).toEqual([]);
  });

  it.each(units)('leaves a touch area for each mark at %s m per dp', unit => {
    const boxes = placeMarks(marks(), streets, unit).marks.map(
      ({ mark, target }) => {
        const left = mark.point[0] / unit + target.left,
          top = mark.point[1] / unit + target.top;
        return {
          left,
          top,
          right: left + target.width,
          bottom: top + target.height,
        };
      },
    );
    boxes.forEach((box, index) => {
      expect(box.right - box.left).toBeGreaterThanOrEqual(20);
      expect(box.bottom - box.top).toBeGreaterThanOrEqual(20);
      for (const other of boxes.slice(index + 1))
        expect(meet(box, other)).toBe(false);
    });
  });

  it.each(units)('always shows the selected place at %s m per dp', unit => {
    for (const { id } of marks()) {
      const chosen = placeMarks(marks(id), streets, unit).marks.find(
        ({ mark }) => mark.id === id,
      )!;
      expect([id, chosen?.mark.selected]).toEqual([id, true]);
      // com o nome inteiro; a letra do bloco já é o nome
      expect(chosen.label?.width).toBe(
        chosen.mark.kind === 'letter'
          ? undefined
          : labelWidth(chosen.mark.label),
      );
    }
  });
});

it('has everything a newcomer looks for when the whole campus is in view', () => {
  const { marks, streets } = placeMarks(
    CAMPUSES[0].marks(),
    CAMPUSES[0].streets,
    1.1,
  );
  const names = marks.flatMap(({ mark, label }) =>
    label || mark.kind === 'letter' ? [mark.label] : [],
  );
  expect(names).toEqual(
    expect.arrayContaining([
      'A',
      'B',
      'C',
      'D',
      'E',
      'F',
      ...[1, 3, 4, 5, 6, 7].map(number => `Portão ${number}`),
      'Metrô',
      'Trem',
      'Bandejão',
      'Haroldinho',
      'Teatro',
    ]),
  );
  expect(streets.map(({ text }) => text)).toContain('R. São Francisco Xavier');
});

it('shows the letters beside the floor, and a pin for a place without a mark', () => {
  const place = maracana.places.find(
    ({ building, id }) => building === 'ccot' && id !== 'ccot' && id !== 'ru',
  )!;
  const marks = campusMarks(maracana, { selected: place });
  expect(marks.find(({ selected }) => selected)).toMatchObject({
    id: place.id,
    kind: 'pin',
    label: place.name,
  });
  const roof = campusMarks(maracana, {}).find(({ id }) => id === 'bloco-b')!;
  const floor = campusMarks(maracana, { floor: '6' }).find(
    ({ id }) => id === 'bloco-b',
  )!;
  expect(floor.point).not.toEqual(roof.point);
});
