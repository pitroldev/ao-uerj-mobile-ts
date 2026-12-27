import { bundledCampusMap } from '@root/adapters/outbound/campus-map';
import {
  CLOSEST,
  FARTHEST,
  smallCampusMarks,
  type MapMarks,
  type PlaceMark,
} from '../smallCampusMarks';

const atlas = bundledCampusMap.readSmall('sao-goncalo');
/** Do zoom mais perto ao mais longe, em metros por dp. */
const UNITS = [CLOSEST, 0.5, 0.8, 0.9, 1.1, FARTHEST];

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

/** O que é desenhado de um lugar; do portão sem nome, só o ponto. */
const drawn = ({ fits, anchor, x, y, width, height }: PlaceMark) =>
  fits ? around(x, y, width, height) : around(anchor[0], anchor[1], 11, 11);
/** Um em cima do outro; as letras dos blocos ficam em círculos. */
const covers = (a: PlaceMark, b: PlaceMark) =>
  a.kind === 'letter' && b.kind === 'letter'
    ? Math.hypot(a.x - b.x, a.y - b.y) < a.width
    : meet(drawn(a), drawn(b));
const markOf = (marks: MapMarks, id: string): PlaceMark =>
  marks.places.find(({ place }) => place.id === id)!;

describe.each(UNITS)('the labels at %s m per dp', unit => {
  const marks = smallCampusMarks(atlas, unit);

  it('never cover one another', () => {
    const covered = marks.places.flatMap((mark, index) =>
      marks.places
        .slice(index + 1)
        .filter(other => covers(mark, other))
        .map(other => `${mark.place.id} + ${other.place.id}`),
    );
    expect(covered).toEqual([]);
  });

  it('leave a touch target for each place, none over another', () => {
    const boxes = marks.targets.map(({ left, top, width, height }) => ({
      left,
      top,
      right: left + width,
      bottom: top + height,
    }));
    boxes.forEach((box, index) => {
      // o centro do desenho está sempre dentro do próprio alvo
      const { x, y } = marks.places[index];
      expect(box.left < x && x < box.right).toBe(true);
      expect(box.top < y && y < box.bottom).toBe(true);
      // os blocos são vizinhos: de longe, só cabe isto entre um e outro
      expect(box.right - box.left).toBeGreaterThanOrEqual(22);
      expect(box.bottom - box.top).toBeGreaterThanOrEqual(22);
      for (const other of boxes.slice(index + 1))
        expect(meet(box, other)).toBe(false);
    });
  });

  it('always write the name of the selected place', () => {
    for (const { id } of atlas.places) {
      const chosen = markOf(smallCampusMarks(atlas, unit, id), id);
      expect([id, chosen.fits]).toEqual([id, true]);
    }
  });
});

it('writes every name when the campus is seen from close', () => {
  const marks = smallCampusMarks(atlas, 0.5);
  expect(marks.places.every(({ fits }) => fits)).toBe(true);
  expect(marks.streets.map(({ text }) => text)).toEqual([
    'R. Dr. Francisco Portela',
    'R. Jaime Figueiredo',
  ]);
});

it('keeps the blocks and the stops on the spot at any zoom', () => {
  for (const unit of UNITS) {
    const marks = smallCampusMarks(atlas, unit);
    for (const id of ['ffp-bloco-a', 'ffp-bloco-c', 'ffp-onibus-jaime']) {
      const { place, x, y } = markOf(marks, id);
      expect(x * unit).toBeCloseTo(place.point[0]);
      expect(y * unit).toBeCloseTo(place.point[1]);
    }
  }
});
